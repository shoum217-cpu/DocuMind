const {
  DEFAULT_OLLAMA_URL,
  ALLOWED_MODEL_IDS,
  getModelById,
  modelTagsMatch,
} = require('./setupState.cjs');
const {
  checkOllamaApi,
  checkInternetConnectivity,
  getAvailableDiskBytes,
} = require('./dependencyManager.cjs');

function createModelDownloadManager({
  userDataPath,
  ollamaUrl = DEFAULT_OLLAMA_URL,
  previewDetector = null,
  onProgress = () => {},
} = {}) {
  const queue = [];
  let activeModelId = null;
  let activeController = null;
  let isProcessingQueue = false;

  const emit = (payload) => {
    try {
      onProgress({
        timestamp: Date.now(),
        ...payload,
      });
    } catch {
      // Never break downloads if renderer listener throws
    }
  };

  async function pullSimulatedModel(modelSpec, signal) {
    const total = modelSpec.approximateBytes;
    const steps = 12;
    let completed = 0;

    for (let i = 1; i <= steps; i += 1) {
      if (signal.aborted) {
        const err = new Error('Download cancelled.');
        err.name = 'AbortError';
        throw err;
      }
      await new Promise((r) => setTimeout(r, 180));
      completed = Math.round((total * i) / steps);
      const percent = Math.round((completed / total) * 100);
      emit({
        modelId: modelSpec.id,
        displayName: modelSpec.displayName,
        state: 'downloading',
        statusText: i < steps ? 'Simulated download in progress' : 'Verifying model',
        completedBytes: completed,
        totalBytes: total,
        percent,
        speedBytesPerSec: Math.round(total / 2.2),
        etaSeconds: Math.max(0, Math.round(((steps - i) * 180) / 1000)),
      });
    }

    previewDetector?.markModelInstalled(modelSpec.id);
    emit({
      modelId: modelSpec.id,
      displayName: modelSpec.displayName,
      state: 'completed',
      statusText: 'Ready (simulated)',
      completedBytes: total,
      totalBytes: total,
      percent: 100,
      speedBytesPerSec: 0,
      etaSeconds: 0,
    });
  }

  async function pullRealModel(modelSpec, signal) {
    const base = String(ollamaUrl || DEFAULT_OLLAMA_URL).replace(/\/+$/, '');

    // Check existing models so we never re-download an installed model
    const current = await checkOllamaApi(base);
    if (!current.reachable) {
      throw new Error('Ollama is not running. Start Ollama and retry.');
    }
    if (current.models.some((m) => modelTagsMatch(m.name, modelSpec.id))) {
      emit({
        modelId: modelSpec.id,
        displayName: modelSpec.displayName,
        state: 'completed',
        statusText: 'Already installed',
        completedBytes: modelSpec.approximateBytes,
        totalBytes: modelSpec.approximateBytes,
        percent: 100,
        speedBytesPerSec: 0,
        etaSeconds: 0,
      });
      return;
    }

    // Check available disk space before starting download
    if (userDataPath) {
      const freeBytes = getAvailableDiskBytes(userDataPath);
      const requiredBytes = Math.round(modelSpec.approximateBytes * 1.15);
      if (freeBytes !== null && freeBytes < requiredBytes) {
        throw new Error(
          `Insufficient disk space for ${modelSpec.displayName}. Free up space and retry.`
        );
      }
    }

    const online = await checkInternetConnectivity();
    if (!online) {
      throw new Error(
        'No internet connection detected. Connect to the internet to download this model.'
      );
    }

    const response = await fetch(`${base}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: modelSpec.id, stream: true }),
      signal,
    });

    if (!response.ok || !response.body) {
      throw new Error(`Ollama returned HTTP ${response.status} while downloading ${modelSpec.displayName}.`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    // Track multi-layer progress accurately using digest -> { completed, total }
    const layers = new Map();
    const startedAt = Date.now();
    let lastEmitAt = 0;

    const reportLayers = (statusText, force = false) => {
      const now = Date.now();
      if (!force && now - lastEmitAt < 180) return;
      lastEmitAt = now;

      let completedBytes = 0;
      let totalBytes = 0;
      for (const layer of layers.values()) {
        completedBytes += layer.completed;
        totalBytes += layer.total;
      }

      const elapsedSec = Math.max(0.2, (now - startedAt) / 1000);
      const speedBytesPerSec = completedBytes > 0 ? Math.round(completedBytes / elapsedSec) : 0;
      const percent = totalBytes > 0 ? Math.min(100, Math.round((completedBytes / totalBytes) * 100)) : 0;
      const remainingBytes = Math.max(0, totalBytes - completedBytes);
      const etaSeconds =
        speedBytesPerSec > 0 && totalBytes > 0
          ? Math.round(remainingBytes / speedBytesPerSec)
          : null;

      emit({
        modelId: modelSpec.id,
        displayName: modelSpec.displayName,
        state: 'downloading',
        statusText: statusText || 'Downloading model...',
        completedBytes,
        totalBytes,
        percent,
        speedBytesPerSec,
        etaSeconds,
      });
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          let evt;
          try {
            evt = JSON.parse(trimmed);
          } catch {
            continue;
          }

          if (evt.error) {
            throw new Error(evt.error);
          }

          if (evt.digest && Number.isFinite(evt.total) && evt.total > 0) {
            layers.set(evt.digest, {
              completed: Math.min(evt.total, Number(evt.completed) || 0),
              total: Number(evt.total),
            });
          }

          reportLayers(evt.status);
        }
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Ignore already released lock
      }
    }

    // Verify model is now present locally in Ollama
    const verify = await checkOllamaApi(base);
    if (!verify.models.some((m) => modelTagsMatch(m.name, modelSpec.id))) {
      throw new Error(`${modelSpec.displayName} download finished, but verification failed.`);
    }

    emit({
      modelId: modelSpec.id,
      displayName: modelSpec.displayName,
      state: 'completed',
      statusText: 'Installed and verified',
      completedBytes: modelSpec.approximateBytes,
      totalBytes: modelSpec.approximateBytes,
      percent: 100,
      speedBytesPerSec: 0,
      etaSeconds: 0,
    });
  }

  async function processQueue() {
    if (isProcessingQueue) return;
    isProcessingQueue = true;

    try {
      while (queue.length > 0) {
        const modelId = queue.shift();
        const modelSpec = getModelById(modelId);
        if (!modelSpec) continue;

        activeModelId = modelId;
        activeController = new AbortController();

        emit({
          modelId: modelSpec.id,
          displayName: modelSpec.displayName,
          state: 'starting',
          statusText: 'Preparing download...',
          completedBytes: 0,
          totalBytes: modelSpec.approximateBytes,
          percent: 0,
          speedBytesPerSec: 0,
          etaSeconds: null,
        });

        try {
          if (previewDetector) {
            await pullSimulatedModel(modelSpec, activeController.signal);
          } else {
            await pullRealModel(modelSpec, activeController.signal);
          }
        } catch (err) {
          const isCancelled = err?.name === 'AbortError';
          emit({
            modelId: modelSpec.id,
            displayName: modelSpec.displayName,
            state: isCancelled ? 'cancelled' : 'error',
            statusText: isCancelled
              ? 'Download cancelled'
              : err?.message || 'Download failed.',
            completedBytes: 0,
            totalBytes: modelSpec.approximateBytes,
            percent: 0,
            speedBytesPerSec: 0,
            etaSeconds: null,
          });
        } finally {
          activeModelId = null;
          activeController = null;
        }
      }
    } finally {
      isProcessingQueue = false;
    }
  }

  function enqueueDownload(modelId) {
    if (!ALLOWED_MODEL_IDS.has(modelId)) {
      throw new Error('Model is not in DocuMind allowlist.');
    }
    if (activeModelId === modelId || queue.includes(modelId)) {
      return { ok: true, queued: true, modelId };
    }
    queue.push(modelId);
    const modelSpec = getModelById(modelId);
    emit({
      modelId,
      displayName: modelSpec?.displayName || modelId,
      state: 'queued',
      statusText: 'Queued',
      completedBytes: 0,
      totalBytes: modelSpec?.approximateBytes || 0,
      percent: 0,
      speedBytesPerSec: 0,
      etaSeconds: null,
    });
    processQueue();
    return { ok: true, queued: true, modelId };
  }

  function cancelDownload(modelId) {
    const queueIndex = queue.indexOf(modelId);
    if (queueIndex !== -1) {
      queue.splice(queueIndex, 1);
      const modelSpec = getModelById(modelId);
      emit({
        modelId,
        displayName: modelSpec?.displayName || modelId,
        state: 'cancelled',
        statusText: 'Download cancelled',
        percent: 0,
      });
      return { ok: true, cancelled: true };
    }
    if (activeModelId === modelId && activeController) {
      activeController.abort();
      return { ok: true, cancelled: true };
    }
    return { ok: false, cancelled: false };
  }

  return {
    enqueueDownload,
    cancelDownload,
    getActiveModelId: () => activeModelId,
    getQueue: () => [...queue],
  };
}

module.exports = {
  createModelDownloadManager,
};
