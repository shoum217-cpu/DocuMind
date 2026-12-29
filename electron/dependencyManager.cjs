const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');
const {
  DEFAULT_OLLAMA_URL,
  DEFAULT_MONGO_URI,
  MODEL_CATALOG,
  OFFICIAL_COMPONENTS,
  ALLOWED_COMPONENT_IDS,
  modelTagsMatch,
} = require('./setupState.cjs');

const MIN_RECOMMENDED_RAM_BYTES = 8 * 1024 * 1024 * 1024; // 8 GB
const MIN_REQUIRED_DISK_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB for required models + workspace

function execFileAsync(file, args, { timeout = 15000 } = {}) {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      { timeout, windowsHide: true, maxBuffer: 1024 * 1024 },
      (error, stdout, stderr) => {
        resolve({
          ok: !error,
          code: error?.code ?? 0,
          stdout: String(stdout || ''),
          stderr: String(stderr || ''),
          error: error ? error.message : null,
        });
      }
    );
  });
}

function checkTcpPort(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };

    const socket = new net.Socket();
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

function parseMongoHostPort(mongoUri) {
  try {
    const parsed = new URL(mongoUri || DEFAULT_MONGO_URI);
    return {
      host: parsed.hostname || '127.0.0.1',
      port: Number(parsed.port) || 27017,
      dbName: parsed.pathname.replace(/^\/+/, '') || 'DocuMind',
    };
  } catch {
    return { host: '127.0.0.1', port: 27017, dbName: 'DocuMind' };
  }
}

function getAvailableDiskBytes(targetPath) {
  try {
    const existing = fs.existsSync(targetPath) ? targetPath : path.dirname(targetPath);
    if (typeof fs.statfsSync === 'function') {
      const stats = fs.statfsSync(existing);
      return Number(stats.bavail) * Number(stats.bsize);
    }
  } catch {
    // Return null when statfs is unavailable
  }
  return null;
}

function findMongoExecutable() {
  if (process.platform !== 'win32') return null;
  const bases = [
    process.env.ProgramFiles || 'C:\\Program Files',
    process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
  ];
  for (const base of bases) {
    const serverDir = path.join(base, 'MongoDB', 'Server');
    if (!fs.existsSync(serverDir)) continue;
    try {
      const versions = fs.readdirSync(serverDir).sort().reverse();
      for (const ver of versions) {
        const candidate = path.join(serverDir, ver, 'bin', 'mongod.exe');
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      }
    } catch {
      // Ignore unreadable directories
    }
  }
  return null;
}

function findOllamaExecutable() {
  if (process.platform !== 'win32') return null;
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Ollama', 'ollama.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Ollama', 'ollama.exe'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

async function queryWindowsServiceState(serviceName) {
  if (process.platform !== 'win32') return 'unknown';
  const res = await execFileAsync('sc.exe', ['query', serviceName], { timeout: 5000 });
  if (!res.ok) {
    if (/1060/.test(res.stdout + res.stderr)) return 'not_installed';
    return 'unknown';
  }
  if (/RUNNING/i.test(res.stdout)) return 'running';
  if (/STOPPED/i.test(res.stdout)) return 'stopped';
  return 'installed';
}

async function checkInternetConnectivity(timeoutMs = 2500) {
  const endpoints = [
    'https://ollama.com',
    'https://www.mongodb.com',
  ];
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: 'HEAD',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status > 0 && res.status < 600) {
        return true;
      }
    } catch {
      // Try next endpoint
    }
  }
  return false;
}

async function checkOllamaApi(ollamaUrl) {
  const base = String(ollamaUrl || DEFAULT_OLLAMA_URL).replace(/\/+$/, '');
  try {
    const res = await fetch(`${base}/api/tags`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      return { reachable: false, models: [], error: `HTTP ${res.status}` };
    }
    const data = await res.json().catch(() => ({}));
    const models = Array.isArray(data.models)
      ? data.models
          .map((m) => ({
            name: m?.name || m?.model || '',
            size: Number(m?.size) || 0,
          }))
          .filter((m) => m.name)
      : [];
    return { reachable: true, models, error: null };
  } catch (err) {
    return { reachable: false, models: [], error: err?.message || 'unreachable' };
  }
}

function buildModelStatuses(installedModels) {
  return MODEL_CATALOG.map((spec) => {
    const matched = installedModels.find((m) => modelTagsMatch(m.name, spec.id));
    return {
      ...spec,
      installed: Boolean(matched),
      installedSizeBytes: matched?.size || 0,
      status: matched ? 'ready' : spec.required ? 'missing' : 'optional_missing',
    };
  });
}

function getSystemLabels() {
  const release = os.release();
  let osLabel = `${process.platform} ${release}`;
  if (process.platform === 'win32') {
    const parts = release.split('.').map(Number);
    const build = Number.isFinite(parts[2]) ? parts[2] : 0;
    osLabel = build >= 22000 ? 'Windows 11' : 'Windows 10';
  }
  const cpus = os.cpus();
  const cpuModel = cpus && cpus[0] && cpus[0].model ? cpus[0].model.trim() : process.arch;
  return { osLabel, cpuModel };
}

function createPreviewDetector() {
  const state = {
    mongoStatus: 'missing',
    ollamaStatus: 'stopped',
    installedModels: new Set(),
  };

  return {
    getState() {
      return state;
    },
    async detect({ includeInternet = false } = {}) {
      const models = buildModelStatuses(
        [...state.installedModels].map((name) => ({ name, size: 0 }))
      );
      const requiredReady = models
        .filter((m) => m.required)
        .every((m) => m.installed);
      const mongoReady = state.mongoStatus === 'ready';
      const ollamaReady = state.ollamaStatus === 'ready';

      const { osLabel, cpuModel } = getSystemLabels();

      return {
        preview: true,
        checkedAt: new Date().toISOString(),
        system: {
          platform: process.platform,
          arch: process.arch,
          osLabel,
          cpuModel,
          compatible: process.platform === 'win32' && process.arch === 'x64',
          totalRamBytes: os.totalmem(),
          freeRamBytes: os.freemem(),
          ramStatus: os.totalmem() >= MIN_RECOMMENDED_RAM_BYTES ? 'ready' : 'attention',
          freeDiskBytes: 42 * 1024 * 1024 * 1024,
          diskStatus: 'ready',
        },
        mongodb: {
          installed: state.mongoStatus !== 'missing',
          running: mongoReady,
          reachable: mongoReady,
          status: state.mongoStatus,
          dbName: 'DocuMind',
          detail:
            state.mongoStatus === 'ready'
              ? 'Simulated: Connected to DocuMind database.'
              : state.mongoStatus === 'stopped'
                ? 'Simulated: Installed but stopped.'
                : 'Simulated: Not installed yet.',
        },
        ollama: {
          installed: state.ollamaStatus !== 'missing',
          running: ollamaReady,
          reachable: ollamaReady,
          status: state.ollamaStatus,
          detail:
            state.ollamaStatus === 'ready'
              ? 'Simulated: AI engine running locally.'
              : state.ollamaStatus === 'stopped'
                ? 'Simulated: Installed but stopped.'
                : 'Simulated: Not installed yet.',
        },
        models,
        requiredReady,
        allRequiredReady: mongoReady && ollamaReady && requiredReady,
        internetAvailable: includeInternet ? true : null,
      };
    },
    async startComponent(componentId) {
      if (componentId === 'mongodb') state.mongoStatus = 'ready';
      if (componentId === 'ollama') state.ollamaStatus = 'ready';
      return { ok: true, simulated: true, status: 'ready' };
    },
    async installComponent(componentId) {
      if (componentId === 'mongodb') state.mongoStatus = 'ready';
      if (componentId === 'ollama') state.ollamaStatus = 'ready';
      return { ok: true, simulated: true, status: 'ready' };
    },
    markModelInstalled(modelId) {
      state.installedModels.add(modelId);
    },
  };
}

async function detectDependencies({
  userDataPath,
  ollamaUrl = DEFAULT_OLLAMA_URL,
  mongoUri = DEFAULT_MONGO_URI,
  includeInternet = false,
} = {}) {
  const mongoInfo = parseMongoHostPort(mongoUri);
  const freeDiskBytes = userDataPath ? getAvailableDiskBytes(userDataPath) : null;

  const [mongoTcpOk, mongoServiceState, ollamaApi] = await Promise.all([
    checkTcpPort(mongoInfo.host, mongoInfo.port),
    queryWindowsServiceState('MongoDB'),
    checkOllamaApi(ollamaUrl),
  ]);

  const mongoExe = findMongoExecutable();
  const mongoInstalled = Boolean(mongoExe) || mongoServiceState !== 'not_installed' || mongoTcpOk;
  let mongoStatus = 'missing';
  let mongoDetail = 'MongoDB Community Server was not detected on this computer.';

  if (mongoTcpOk) {
    mongoStatus = 'ready';
    mongoDetail = `Running locally on ${mongoInfo.host}:${mongoInfo.port} (database: ${mongoInfo.dbName}).`;
  } else if (mongoServiceState === 'stopped' || mongoInstalled) {
    mongoStatus = 'stopped';
    mongoDetail = 'MongoDB is installed but its local service is currently stopped.';
  }

  const ollamaExe = findOllamaExecutable();
  const ollamaInstalled = Boolean(ollamaExe) || ollamaApi.reachable;
  let ollamaStatus = 'missing';
  let ollamaDetail = 'Ollama was not detected on this computer.';

  if (ollamaApi.reachable) {
    ollamaStatus = 'ready';
    ollamaDetail = 'Running locally and ready to manage AI models.';
  } else if (ollamaInstalled) {
    ollamaStatus = 'stopped';
    ollamaDetail = 'Ollama is installed but is not running yet.';
  }

  const models = buildModelStatuses(ollamaApi.models);
  const requiredModelsReady = models
    .filter((m) => m.required)
    .every((m) => m.installed);

  const internetAvailable = includeInternet
    ? await checkInternetConnectivity()
    : null;

  const diskStatus =
    freeDiskBytes === null
      ? 'attention'
      : freeDiskBytes >= MIN_REQUIRED_DISK_BYTES
        ? 'ready'
        : 'attention';

  const { osLabel, cpuModel } = getSystemLabels();

  return {
    preview: false,
    checkedAt: new Date().toISOString(),
    system: {
      platform: process.platform,
      arch: process.arch,
      osLabel,
      cpuModel,
      compatible: process.platform === 'win32' && process.arch === 'x64',
      totalRamBytes: os.totalmem(),
      freeRamBytes: os.freemem(),
      ramStatus: os.totalmem() >= MIN_RECOMMENDED_RAM_BYTES ? 'ready' : 'attention',
      freeDiskBytes,
      diskStatus,
    },
    mongodb: {
      installed: mongoInstalled,
      running: mongoTcpOk || mongoServiceState === 'running',
      reachable: mongoTcpOk,
      status: mongoStatus,
      dbName: mongoInfo.dbName,
      detail: mongoDetail,
    },
    ollama: {
      installed: ollamaInstalled,
      running: ollamaApi.reachable,
      reachable: ollamaApi.reachable,
      status: ollamaStatus,
      detail: ollamaDetail,
    },
    models,
    requiredReady: requiredModelsReady,
    allRequiredReady: mongoStatus === 'ready' && ollamaStatus === 'ready' && requiredModelsReady,
    internetAvailable,
  };
}

async function startAllowedService(componentId, { ollamaUrl = DEFAULT_OLLAMA_URL } = {}) {
  if (!ALLOWED_COMPONENT_IDS.has(componentId)) {
    throw new Error('Unsupported component requested.');
  }

  if (componentId === 'mongodb') {
    if (process.platform !== 'win32') {
      return { ok: false, message: 'Automatic service start is currently supported on Windows only.' };
    }
    const direct = await execFileAsync('net.exe', ['start', 'MongoDB'], { timeout: 15000 });
    if (direct.ok) {
      return { ok: true, message: 'MongoDB service started.' };
    }
    // Request explicit Windows UAC elevation only when direct start reports access denied
    if (/access is denied|system error 5/i.test(direct.stdout + direct.stderr)) {
      const elevated = await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          'Start-Process -FilePath "net.exe" -ArgumentList "start","MongoDB" -Verb RunAs -Wait',
        ],
        { timeout: 60000 }
      );
      if (elevated.ok) {
        return { ok: true, message: 'MongoDB service start requested.' };
      }
      return {
        ok: false,
        message: 'Could not start MongoDB service (administrator permission was declined or unavailable).',
      };
    }
    return {
      ok: false,
      message: direct.stderr.trim() || direct.stdout.trim() || 'Could not start MongoDB service.',
    };
  }

  if (componentId === 'ollama') {
    const exe = findOllamaExecutable();
    if (!exe) {
      return { ok: false, message: 'Ollama executable was not found on this computer.' };
    }
    // Detached so Ollama stays alive independently and is never killed when DocuMind closes
    const child = spawn(exe, ['serve'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();

    for (let i = 0; i < 12; i += 1) {
      await new Promise((r) => setTimeout(r, 500));
      const check = await checkOllamaApi(ollamaUrl);
      if (check.reachable) {
        return { ok: true, message: 'Ollama started and is ready.' };
      }
    }
    return { ok: false, message: 'Ollama was launched but did not respond yet. Click Recheck in a moment.' };
  }

  return { ok: false, message: 'Unsupported component.' };
}

async function installAllowedComponentViaWinget(componentId) {
  if (!ALLOWED_COMPONENT_IDS.has(componentId)) {
    throw new Error('Unsupported component requested.');
  }
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Guided installation is available on Windows only.' };
  }

  const component = OFFICIAL_COMPONENTS[componentId];
  const wingetCheck = await execFileAsync('winget.exe', ['--version'], { timeout: 5000 });
  if (!wingetCheck.ok) {
    return {
      ok: false,
      needsManualDownload: true,
      message: 'Windows Package Manager (winget) is not available. Use the official download page instead.',
    };
  }

  const res = await execFileAsync(
    'winget.exe',
    [
      'install',
      '--id',
      component.wingetId,
      '--exact',
      '--source',
      'winget',
      '--accept-package-agreements',
      '--accept-source-agreements',
    ],
    { timeout: 600000 }
  );

  if (res.ok) {
    return { ok: true, message: `${component.name} installed successfully.` };
  }

  return {
    ok: false,
    needsManualDownload: true,
    message:
      'Guided installation did not complete. You can retry or download the official installer directly.',
  };
}

module.exports = {
  MIN_RECOMMENDED_RAM_BYTES,
  MIN_REQUIRED_DISK_BYTES,
  getAvailableDiskBytes,
  checkInternetConnectivity,
  checkOllamaApi,
  createPreviewDetector,
  detectDependencies,
  startAllowedService,
  installAllowedComponentViaWinget,
};
