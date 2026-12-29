const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  screen,
  shell,
  utilityProcess,
} = require('electron');
const {
  createProductionPaths,
  appendLog,
  validateAndSanitizeEnv,
  buildProductionBackendEnv,
} = require('./productionConfig.cjs');
const {
  SETUP_VERSION,
  OFFICIAL_COMPONENTS,
  ALLOWED_COMPONENT_IDS,
  ALLOWED_MODEL_IDS,
  loadSetupState,
  saveSetupState,
} = require('./setupState.cjs');
const {
  createPreviewDetector,
  detectDependencies,
  startAllowedService,
  installAllowedComponentViaWinget,
} = require('./dependencyManager.cjs');
const { createModelDownloadManager } = require('./modelDownloadManager.cjs');

const MIN_ZOOM_FACTOR = 0.67;
const MAX_ZOOM_FACTOR = 2.0;

const APP_BOOT_TIME_MS = Date.now();
const APP_NAME = 'DocuMind';
const IS_PACKAGED = app.isPackaged;
const IS_SETUP_PREVIEW =
  !IS_PACKAGED &&
  (process.argv.includes('--setup-preview') ||
    process.env.DOCUMIND_SETUP_PREVIEW === 'true');
const ALLOWED_DEV_ORIGINS = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);
const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:', 'http:']);

function resolveValidatedDevUrl() {
  const candidate = process.env.DOCUMIND_DEV_URL || 'http://localhost:5173';
  try {
    const parsed = new URL(candidate);
    if (!ALLOWED_DEV_ORIGINS.has(parsed.origin)) {
      return 'http://localhost:5173';
    }
    return parsed.toString();
  } catch {
    return 'http://localhost:5173';
  }
}

const TARGET_DEV_URL = resolveValidatedDevUrl();
const STARTUP_HTML_PATH = path.join(__dirname, 'startup.html');
const STARTUP_HTML_URL = pathToFileURL(STARTUP_HTML_PATH).href;
const SETUP_HTML_PATH = path.join(__dirname, 'setup.html');
const SETUP_HTML_URL = pathToFileURL(SETUP_HTML_PATH).href;
const ICON_PATH = IS_PACKAGED
  ? path.join(process.resourcesPath, 'logo.png')
  : path.resolve(__dirname, '../logo.png');

app.setName(APP_NAME);
if (process.platform === 'win32') {
  app.setAppUserModelId('com.shoumil.documind');
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let prodPaths = null;
let backendProcess = null;
let backendUrl = null;
let activeOrigin = IS_PACKAGED ? null : new URL(TARGET_DEV_URL).origin;
let isQuitting = false;
let isStartingUp = false;
let previewDetector = null;
let modelDownloader = null;

function logMain(level, message) {
  if (prodPaths?.mainLogFile) {
    appendLog(prodPaths.mainLogFile, level, message);
  } else {
    console.log(`[DocuMind:${level}] ${message}`);
  }
}

function isStartupSender(event) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (event.sender !== mainWindow.webContents) return false;
  try {
    const senderUrl = event.senderFrame?.url || event.sender.getURL();
    return senderUrl === STARTUP_HTML_URL;
  } catch {
    return false;
  }
}

function isSetupSender(event) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (event.sender !== mainWindow.webContents) return false;
  try {
    const senderUrl = event.senderFrame?.url || event.sender.getURL();
    return senderUrl === SETUP_HTML_URL;
  } catch {
    return false;
  }
}

function isSetupOrWorkspaceSender(event) {
  return isSetupSender(event) || isTrustedSender(event);
}

function getSetupUserDataPath() {
  return prodPaths?.root || app.getPath('userData');
}

function ensureModelDownloader() {
  if (modelDownloader) return modelDownloader;
  modelDownloader = createModelDownloadManager({
    userDataPath: getSetupUserDataPath(),
    previewDetector: IS_SETUP_PREVIEW ? previewDetector : null,
    onProgress: (payload) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('documind:model-download-progress', payload);
      }
    },
  });
  return modelDownloader;
}

const SETUP_ARTWORK_PATH = path.join(__dirname, 'assets', 'auth-artwork.png');

function openSetupWizard() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  applyWindowMode(mainWindow, 'setup');
  mainWindow.loadFile(SETUP_HTML_PATH).catch((err) => {
    logMain('ERROR', `Failed to load setup wizard: ${err?.message || err}`);
  });
}

function isTrustedSender(event) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (event.sender !== mainWindow.webContents) return false;
  try {
    const senderUrl = event.senderFrame?.url || event.sender.getURL();
    if (!senderUrl) return false;
    const origin = new URL(senderUrl).origin;
    if (IS_PACKAGED) {
      return Boolean(activeOrigin) && origin === activeOrigin;
    }
    return origin === activeOrigin || ALLOWED_DEV_ORIGINS.has(origin);
  } catch {
    return false;
  }
}

function clampZoomFactor(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.min(MAX_ZOOM_FACTOR, Math.max(MIN_ZOOM_FACTOR, num));
}

function sendStartupStatus(payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const logoUrl = fs.existsSync(ICON_PATH) ? pathToFileURL(ICON_PATH).href : null;
    mainWindow.webContents.send('documind:startup-status', {
      logoUrl,
      ...payload,
    });
  } catch {
    // Ignore if window navigated away
  }
}

function registerDesktopIpcHandlers() {
  ipcMain.handle('documind:get-zoom', (event) => {
    if (!isTrustedSender(event)) return 1;
    return mainWindow.webContents.getZoomFactor();
  });

  ipcMain.handle('documind:set-zoom', (event, rawFactor) => {
    if (!isTrustedSender(event)) return 1;
    const factor = clampZoomFactor(rawFactor);
    if (factor === null) {
      return mainWindow.webContents.getZoomFactor();
    }
    mainWindow.webContents.setZoomFactor(factor);
    return mainWindow.webContents.getZoomFactor();
  });

  ipcMain.handle('documind:is-fullscreen', (event) => {
    if (!isTrustedSender(event)) return false;
    return mainWindow.isFullScreen();
  });

  ipcMain.handle('documind:toggle-fullscreen', (event) => {
    if (!isTrustedSender(event)) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  ipcMain.handle('documind:startup-retry', (event) => {
    if (!IS_PACKAGED || !isStartupSender(event)) return false;
    runProductionStartup().catch((err) => {
      logMain('ERROR', `Startup retry failed: ${err?.message || err}`);
    });
    return true;
  });

  ipcMain.handle('documind:startup-continue', (event) => {
    if (!IS_PACKAGED || !isStartupSender(event) || !backendUrl) return false;
    openWorkspaceUrl(backendUrl);
    return true;
  });

  ipcMain.handle('documind:startup-open-logs', async (event) => {
    if (!IS_PACKAGED || !isStartupSender(event) || !prodPaths?.logsDir) return false;
    await shell.openPath(prodPaths.logsDir);
    return true;
  });

  // Setup Wizard & System/AI Models IPC handlers (strictly allowlisted)
  ipcMain.handle('documind:setup-get-init', (event) => {
    if (!isSetupOrWorkspaceSender(event)) return null;
    const logoUrl = fs.existsSync(ICON_PATH) ? pathToFileURL(ICON_PATH).href : null;
    const artworkUrl = fs.existsSync(SETUP_ARTWORK_PATH)
      ? pathToFileURL(SETUP_ARTWORK_PATH).href
      : null;
    const state = loadSetupState(getSetupUserDataPath(), { preview: IS_SETUP_PREVIEW });
    return {
      preview: IS_SETUP_PREVIEW,
      appVersion: app.getVersion(),
      logoUrl,
      artworkUrl,
      state,
    };
  });

  ipcMain.handle('documind:setup-check-dependencies', async (event, includeInternet) => {
    if (!isSetupOrWorkspaceSender(event)) return null;
    if (IS_SETUP_PREVIEW && previewDetector) {
      return previewDetector.detect({ includeInternet: Boolean(includeInternet) });
    }
    return detectDependencies({
      userDataPath: getSetupUserDataPath(),
      includeInternet: Boolean(includeInternet),
    });
  });

  ipcMain.handle('documind:setup-start-component', async (event, componentId) => {
    if (!isSetupOrWorkspaceSender(event) || typeof componentId !== 'string' || !ALLOWED_COMPONENT_IDS.has(componentId)) {
      return { ok: false, message: 'Unsupported component.' };
    }
    if (IS_SETUP_PREVIEW && previewDetector) {
      return previewDetector.startComponent(componentId);
    }
    return startAllowedService(componentId);
  });

  ipcMain.handle('documind:setup-install-component', async (event, componentId) => {
    if (!isSetupOrWorkspaceSender(event) || typeof componentId !== 'string' || !ALLOWED_COMPONENT_IDS.has(componentId)) {
      return { ok: false, message: 'Unsupported component.' };
    }
    if (IS_SETUP_PREVIEW && previewDetector) {
      return previewDetector.installComponent(componentId);
    }
    return installAllowedComponentViaWinget(componentId);
  });

  ipcMain.handle('documind:setup-open-download-page', async (event, componentId) => {
    if (!isSetupOrWorkspaceSender(event) || typeof componentId !== 'string' || !ALLOWED_COMPONENT_IDS.has(componentId)) {
      return false;
    }
    const target = OFFICIAL_COMPONENTS[componentId]?.officialDownloadUrl;
    if (!target) return false;
    await shell.openExternal(target);
    return true;
  });

  ipcMain.handle('documind:setup-download-model', (event, modelId) => {
    if (!isSetupOrWorkspaceSender(event) || typeof modelId !== 'string' || !ALLOWED_MODEL_IDS.has(modelId)) {
      return { ok: false, message: 'Model is not allowed.' };
    }
    return ensureModelDownloader().enqueueDownload(modelId);
  });

  ipcMain.handle('documind:setup-cancel-model', (event, modelId) => {
    if (!isSetupOrWorkspaceSender(event) || typeof modelId !== 'string' || !ALLOWED_MODEL_IDS.has(modelId)) {
      return { ok: false, cancelled: false };
    }
    return ensureModelDownloader().cancelDownload(modelId);
  });

  ipcMain.handle('documind:setup-save-progress', (event, partial) => {
    if (!isSetupOrWorkspaceSender(event) || !partial || typeof partial !== 'object') {
      return null;
    }
    return saveSetupState(
      getSetupUserDataPath(),
      {
        currentStep: partial.currentStep,
        skippedOptionalModels: partial.skippedOptionalModels,
        pendingDownloads: partial.pendingDownloads,
        lastCheckedAt: new Date().toISOString(),
      },
      { preview: IS_SETUP_PREVIEW }
    );
  });

  ipcMain.handle('documind:setup-exit', (event) => {
    if (!isSetupSender(event)) return false;
    if (modelDownloader) {
      const activeId = modelDownloader.getActiveModelId();
      if (activeId) modelDownloader.cancelDownload(activeId);
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.close();
    }
    return true;
  });

  ipcMain.handle('documind:setup-complete', async (event, options) => {
    if (!isSetupSender(event)) return false;
    if (IS_SETUP_PREVIEW) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.close();
      }
      return true;
    }
    saveSetupState(getSetupUserDataPath(), {
      setupVersion: SETUP_VERSION,
      completed: true,
      completedAt: new Date().toISOString(),
      currentStep: 'complete',
      skippedOptionalModels: Array.isArray(options?.skippedOptionalModels)
        ? options.skippedOptionalModels
        : [],
      pendingDownloads: [],
    });
    if (mainWindow && !mainWindow.isDestroyed()) {
      applyWindowMode(mainWindow, 'app');
    }
    if (IS_PACKAGED && mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.loadFile(STARTUP_HTML_PATH);
      runProductionStartup().catch((err) => {
        logMain('ERROR', `Startup after setup failed: ${err?.message || err}`);
      });
    } else if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.loadURL(TARGET_DEV_URL).catch(() => {});
    }
    return true;
  });

  ipcMain.handle('documind:setup-open-logs', async (event) => {
    if (!isSetupOrWorkspaceSender(event)) return false;
    const logsDir = prodPaths?.logsDir || path.join(getSetupUserDataPath(), 'logs');
    fs.mkdirSync(logsDir, { recursive: true });
    await shell.openPath(logsDir);
    return true;
  });

  ipcMain.handle('documind:system-open-setup-wizard', (event) => {
    if (!isTrustedSender(event)) return false;
    openSetupWizard();
    return true;
  });
}

function isAllowedExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
      return false;
    }
    if (activeOrigin && parsed.origin === activeOrigin) {
      return false;
    }
    if (!IS_PACKAGED && ALLOWED_DEV_ORIGINS.has(parsed.origin)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildLoadErrorDataUrl(errorDescription, validatedUrl) {
  const safeMsg = escapeHtml(
    errorDescription || 'The DocuMind workspace could not be loaded.'
  );
  const safeUrl = escapeHtml(validatedUrl);
  const devHint = IS_PACKAGED
    ? 'Please restart DocuMind and check the local logs if the problem persists.'
    : `Expected development server at <code>${safeUrl}</code>. Start the workspace using <code>npm run desktop:dev</code>.`;

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';" />
    <title>DocuMind — Connection Error</title>
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #0B0B0D;
        color: #F4F4F6;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        padding: 24px;
      }
      .card {
        width: 100%;
        max-width: 480px;
        padding: 28px;
        border-radius: 14px;
        background: #16161A;
        border: 1px solid rgba(255, 255, 255, 0.12);
      }
      h1 { margin: 0 0 10px; font-size: 20px; font-weight: 600; }
      p { margin: 0 0 16px; font-size: 14px; line-height: 1.55; color: #A1A1AA; }
      code {
        display: inline-block;
        padding: 2px 7px;
        border-radius: 6px;
        background: #1C1C21;
        color: #F4F4F6;
        font-size: 13px;
      }
      .btn {
        display: inline-block;
        margin-top: 4px;
        padding: 9px 16px;
        border-radius: 8px;
        background: #8B80F9;
        color: #FFFFFF;
        text-decoration: none;
        font-size: 14px;
        font-weight: 600;
      }
      .btn:hover { background: #9E95FB; }
    </style>
  </head>
  <body>
    <main class="card">
      <h1>Unable to load DocuMind</h1>
      <p>${safeMsg}</p>
      <p>${devHint}</p>
      <a class="btn" href="${safeUrl}">Retry connection</a>
    </main>
  </body>
</html>`;

  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function getWindowDimensions() {
  const { workAreaSize } = screen.getPrimaryDisplay();
  const width = Math.min(1400, workAreaSize.width);
  const height = Math.min(900, workAreaSize.height);
  const minWidth = Math.min(1000, workAreaSize.width);
  const minHeight = Math.min(650, workAreaSize.height);

  return { width, height, minWidth, minHeight };
}

function getSetupWindowDimensions() {
  const { workAreaSize } = screen.getPrimaryDisplay();
  const width = Math.min(960, workAreaSize.width);
  const height = Math.min(640, workAreaSize.height);
  const minWidth = Math.min(800, workAreaSize.width);
  const minHeight = Math.min(560, workAreaSize.height);
  return { width, height, minWidth, minHeight };
}

function applyWindowMode(win, mode) {
  if (!win || win.isDestroyed()) return;
  if (mode === 'setup') {
    const dims = getSetupWindowDimensions();
    win.setTitle('DocuMind Setup');
    win.setMinimumSize(dims.minWidth, dims.minHeight);
    win.setSize(dims.width, dims.height);
    win.center();
  } else {
    const dims = getWindowDimensions();
    win.setTitle(APP_NAME);
    win.setMinimumSize(dims.minWidth, dims.minHeight);
    win.setSize(dims.width, dims.height);
    win.center();
  }
}

function openWorkspaceUrl(targetUrl) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  applyWindowMode(mainWindow, 'app');
  activeOrigin = new URL(targetUrl).origin;
  mainWindow.loadURL(targetUrl).catch((err) => {
    logMain('ERROR', `Failed to load workspace URL: ${err?.message || err}`);
  });
}

const BACKEND_STARTUP_TIMEOUT_MS = 25000;

async function startProductionBackend() {
  if (backendProcess && backendUrl) {
    return { url: backendUrl };
  }

  // Clean up any stale failed process before retrying
  if (backendProcess) {
    await stopOwnedBackend();
  }

  const serverEntry = path.join(
    process.resourcesPath,
    'server',
    'src',
    'server.js'
  );
  const frontendDistDir = path.join(process.resourcesPath, 'dist');

  if (!fs.existsSync(serverEntry)) {
    throw new Error('Packaged backend entry file was not found.');
  }
  if (!fs.existsSync(path.join(frontendDistDir, 'index.html'))) {
    throw new Error('Packaged frontend build was not found.');
  }

  const envStartMs = Date.now();
  const rawEnv = await buildProductionBackendEnv(prodPaths, { frontendDistDir });
  const env = validateAndSanitizeEnv(rawEnv, prodPaths.mainLogFile);
  const envBuildMs = Date.now() - envStartMs;

  const forkStartMs = Date.now();
  logMain('INFO', `Launching DocuMind backend via utilityProcess... (envBuild=${envBuildMs}ms)`);

  return new Promise((resolve, reject) => {
    let child;
    try {
      child = utilityProcess.fork(serverEntry, [], {
        cwd: path.join(process.resourcesPath, 'server'),
        env,
        stdio: 'pipe',
        serviceName: 'DocuMind Backend',
      });
    } catch (forkErr) {
      logMain(
        'ERROR',
        `utilityProcess.fork failed: ${forkErr?.name || 'Error'}: ${forkErr?.message || forkErr}`
      );
      reject(forkErr);
      return;
    }

    backendProcess = child;
    let settled = false;

    const failAndCleanup = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (backendProcess === child) {
        stopOwnedBackend().catch(() => {});
      }
      reject(err);
    };

    const timeout = setTimeout(() => {
      logMain('ERROR', `Backend startup timed out after ${BACKEND_STARTUP_TIMEOUT_MS}ms.`);
      failAndCleanup(new Error('Timed out while starting the local backend service.'));
    }, BACKEND_STARTUP_TIMEOUT_MS);

    if (child.stdout) {
      child.stdout.on('data', (chunk) => {
        appendLog(prodPaths.backendLogFile, 'INFO', chunk.toString('utf8'));
      });
    }
    if (child.stderr) {
      child.stderr.on('data', (chunk) => {
        appendLog(prodPaths.backendLogFile, 'ERROR', chunk.toString('utf8'));
      });
    }

    child.on('message', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'ready' && msg.url && !settled) {
        settled = true;
        clearTimeout(timeout);
        backendUrl = msg.url;
        activeOrigin = new URL(msg.url).origin;
        const spawnToReadyMs = Date.now() - forkStartMs;
        logMain(
          'INFO',
          `[STARTUP_TIMING] envBuild=${envBuildMs}ms spawnToReady=${spawnToReadyMs}ms dbConnected=${Boolean(msg.dbConnected)} backend=${JSON.stringify(msg.timings || {})}`
        );
        logMain(
          'INFO',
          `Backend ready at ${backendUrl} (dbConnected=${Boolean(msg.dbConnected)})`
        );
        resolve(msg);
      } else if (msg.type === 'error' && !settled) {
        failAndCleanup(new Error(msg.message || 'Backend failed to start.'));
      }
    });

    child.on('exit', (code) => {
      logMain('INFO', `Backend process exited with code ${code}`);
      if (backendProcess === child) {
        backendProcess = null;
        backendUrl = null;
      }
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(new Error(`Backend service exited unexpectedly (code ${code}).`));
      }
    });
  });
}

function stopOwnedBackend() {
  const child = backendProcess;
  if (!child) return Promise.resolve();
  backendProcess = null;
  backendUrl = null;

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(killTimer);
      resolve();
    };

    const killTimer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Already exited
      }
      finish();
    }, 2500);

    child.once('exit', finish);

    try {
      child.postMessage({ type: 'shutdown' });
    } catch {
      try {
        child.kill();
      } catch {
        // Already exited
      }
      finish();
    }
  });
}

async function fetchDependencyStatus(baseUrl) {
  const response = await fetch(`${baseUrl}/api/system/dependencies`, {
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) {
    throw new Error('Could not check local service readiness.');
  }
  return response.json();
}

async function retryDatabaseConnection(baseUrl) {
  try {
    await fetch(`${baseUrl}/api/system/retry-db`, {
      method: 'POST',
      signal: AbortSignal.timeout(6000),
    });
  } catch {
    // Handled by subsequent dependency check
  }
}

function buildDependencyItems(deps) {
  const items = [];
  items.push({
    status: deps.database?.connected ? 'ok' : 'err',
    label: 'Local Database (MongoDB)',
    detail: deps.database?.connected
      ? 'Connected and ready.'
      : 'MongoDB is not running on this computer. Start MongoDB and click Retry.',
  });

  items.push({
    status: deps.ollama?.reachable ? 'ok' : 'err',
    label: 'Local AI Service (Ollama)',
    detail: deps.ollama?.reachable
      ? 'Connected and ready.'
      : 'Ollama is not running on this computer. Open Ollama and click Retry.',
  });

  if (deps.ollama?.reachable) {
    const llm = deps.models?.llm;
    items.push({
      status: llm?.available ? 'ok' : 'err',
      label: `Text Model (${llm?.name || 'LLM'})`,
      detail: llm?.available
        ? 'Installed and ready.'
        : `Missing locally. Install it with: ollama pull ${llm?.name}`,
    });

    const emb = deps.models?.embedding;
    items.push({
      status: emb?.available ? 'ok' : 'err',
      label: `Embedding Model (${emb?.name || 'Embeddings'})`,
      detail: emb?.available
        ? 'Installed and ready.'
        : `Missing locally. Install it with: ollama pull ${emb?.name}`,
    });

    const vis = deps.models?.vision;
    items.push({
      status: vis?.available ? 'ok' : 'warn',
      label: `Vision Model (${vis?.name || 'Vision'}) — optional`,
      detail: vis?.available
        ? 'Installed and ready for image analysis.'
        : 'Not installed. General text and PDF chat still work; install it later for image analysis.',
    });
  }

  return items;
}

async function fetchFastReadiness(baseUrl) {
  const startMs = Date.now();
  const response = await fetch(`${baseUrl}/api/ready`, {
    signal: AbortSignal.timeout(3000),
  });
  const data = await response.json().catch(() => ({}));
  return {
    ready: Boolean(response.ok && data.ready),
    dbConnected: Boolean(data.database?.connected),
    dbName: data.database?.name || null,
    durationMs: Date.now() - startMs,
  };
}

async function runProductionStartup() {
  if (isStartingUp) return;
  isStartingUp = true;

  try {
    sendStartupStatus({ kind: 'loading', message: 'Starting DocuMind...' });
    let backendMsg = null;
    if (!backendUrl) {
      sendStartupStatus({ kind: 'loading', message: 'Preparing your workspace...' });
      backendMsg = await startProductionBackend();
    }

    sendStartupStatus({ kind: 'loading', message: 'Connecting to local database...' });
    let readyState = await fetchFastReadiness(backendUrl);
    logMain(
      'INFO',
      `[STARTUP_TIMING] readyCheck=${readyState.durationMs}ms dbConnected=${readyState.dbConnected} dbName=${readyState.dbName || 'none'}`
    );

    if (!readyState.dbConnected) {
      await retryDatabaseConnection(backendUrl);
      readyState = await fetchFastReadiness(backendUrl);
    }

    if (readyState.dbConnected) {
      sendStartupStatus({ kind: 'loading', message: 'Opening your workspace...' });
      const openStartMs = Date.now();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.once('did-finish-load', () => {
          const loadMs = Date.now() - openStartMs;
          const totalMs = Date.now() - APP_BOOT_TIME_MS;
          logMain(
            'INFO',
            `[STARTUP_TIMING] workspaceLoad=${loadMs}ms totalStartup=${totalMs}ms`
          );
        });
      }
      openWorkspaceUrl(backendUrl);

      // Run non-blocking dependency diagnostics in the background without delaying workspace open
      fetchDependencyStatus(backendUrl)
        .then((deps) => {
          logMain(
            'INFO',
            `Background dependency check: ollama=${Boolean(deps?.ollama?.reachable)} missingRequired=${(deps?.missingRequired || []).join(',') || 'none'} missingOptional=${(deps?.missingOptional || []).join(',') || 'none'}`
          );
        })
        .catch(() => {});
      return;
    }

    // Only block on startup screen when MongoDB itself is unavailable
    let deps = {
      database: { connected: false },
      ollama: { reachable: false },
      models: {},
    };
    try {
      deps = await fetchDependencyStatus(backendUrl);
    } catch {
      // Keep fallback dependency object
    }

    sendStartupStatus({
      kind: 'error',
      title: 'Local database required',
      message:
        'DocuMind needs MongoDB running locally to store your account, documents, and chats.',
      items: buildDependencyItems(deps),
      allowContinue: false,
    });
  } catch (err) {
    logMain('ERROR', `Production startup error: ${err?.message || err}`);
    sendStartupStatus({
      kind: 'error',
      title: 'Unable to start DocuMind',
      message: err?.message || 'An unexpected error occurred while starting local services.',
      items: [],
      allowContinue: false,
    });
  } finally {
    isStartingUp = false;
  }
}

function createMainWindow() {
  const { width, height, minWidth, minHeight } = getWindowDimensions();
  const hasIcon = fs.existsSync(ICON_PATH);

  const win = new BrowserWindow({
    title: APP_NAME,
    width,
    height,
    minWidth,
    minHeight,
    center: true,
    show: false,
    backgroundColor: '#0B0B0D',
    autoHideMenuBar: true,
    resizable: true,
    maximizable: true,
    minimizable: true,
    ...(hasIcon ? { icon: ICON_PATH } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: !IS_PACKAGED,
    },
  });

  Menu.setApplicationMenu(null);
  win.setMenuBarVisibility(false);

  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) {
      win.show();
    }
  });

  // Restrict main-frame navigation strictly to our local origin (and startup file in production)
  win.webContents.on('will-navigate', (event, navigationUrl) => {
    try {
      if (navigationUrl === SETUP_HTML_URL) {
        return;
      }
      if (IS_PACKAGED && navigationUrl === STARTUP_HTML_URL) {
        return;
      }
      const parsed = new URL(navigationUrl);
      if (activeOrigin && parsed.origin === activeOrigin) {
        return;
      }
      event.preventDefault();
      if (isAllowedExternalUrl(navigationUrl)) {
        shell.openExternal(navigationUrl).catch(() => {});
      }
    } catch {
      event.preventDefault();
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  win.webContents.on(
    'did-fail-load',
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return;
      if (String(validatedURL || '').startsWith('data:')) return;
      const retryUrl = IS_PACKAGED ? backendUrl || STARTUP_HTML_URL : TARGET_DEV_URL;
      win
        .loadURL(buildLoadErrorDataUrl(errorDescription, retryUrl))
        .then(() => {
          if (!win.isDestroyed() && !win.isVisible()) {
            win.show();
          }
        })
        .catch(() => {});
    }
  );

  win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});

  win.on('enter-full-screen', () => {
    if (!win.isDestroyed()) {
      win.webContents.send('documind:fullscreen-changed', true);
    }
  });

  win.on('leave-full-screen', () => {
    if (!win.isDestroyed()) {
      win.webContents.send('documind:fullscreen-changed', false);
    }
  });

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  mainWindow = win;

  if (IS_SETUP_PREVIEW) {
    previewDetector = createPreviewDetector();
    applyWindowMode(win, 'setup');
    win.loadFile(SETUP_HTML_PATH).catch((err) => {
      logMain('ERROR', `Failed to load setup preview: ${err?.message || err}`);
    });
  } else if (IS_PACKAGED) {
    const setupState = loadSetupState(prodPaths.root);
    if (setupState.completed && setupState.setupVersion === SETUP_VERSION) {
      // Fast-path: bypass setup wizard completely on configured installs
      win
        .loadFile(STARTUP_HTML_PATH)
        .then(() => {
          runProductionStartup();
        })
        .catch((err) => {
          logMain('ERROR', `Failed to load startup screen: ${err?.message || err}`);
        });
    } else {
      // First launch: silently bypass setup if all required local deps are already ready
      detectDependencies({ userDataPath: prodPaths.root, includeInternet: false })
        .then((deps) => {
          if (deps.allRequiredReady) {
            saveSetupState(prodPaths.root, {
              setupVersion: SETUP_VERSION,
              completed: true,
              completedAt: new Date().toISOString(),
              currentStep: 'complete',
              lastCheckedAt: deps.checkedAt,
            });
            return win.loadFile(STARTUP_HTML_PATH).then(() => runProductionStartup());
          }
          applyWindowMode(win, 'setup');
          return win.loadFile(SETUP_HTML_PATH);
        })
        .catch(() => {
          applyWindowMode(win, 'setup');
          return win.loadFile(SETUP_HTML_PATH).catch(() => {});
        });
    }
  } else {
    win.loadURL(TARGET_DEV_URL).catch(() => {});
  }

  return win;
}

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.focus();
  }
});

app.on('before-quit', (event) => {
  if (isQuitting || !backendProcess) return;
  event.preventDefault();
  isQuitting = true;
  stopOwnedBackend().finally(() => {
    app.quit();
  });
});

app.whenReady().then(() => {
  if (IS_PACKAGED) {
    prodPaths = createProductionPaths(app.getPath('userData'));
    logMain('INFO', `Starting ${APP_NAME} v${app.getVersion()} (packaged)`);
  }

  registerDesktopIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
