const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_DIR = path.join(ROOT_DIR, 'server');
const SERVER_ENTRY = path.join(SERVER_DIR, 'src', 'server.js');
const MAIN_ENTRY = path.join(__dirname, 'main.cjs');

const BACKEND_PORT = 5000;
const FRONTEND_PORT = 5173;
const LOOPBACK_HOST = '127.0.0.1';
const FRONTEND_URL = `http://localhost:${FRONTEND_PORT}`;
const BACKEND_HEALTH_URL = `http://localhost:${BACKEND_PORT}/api/health`;
const STARTUP_TIMEOUT_MS = 35000;
const POLL_INTERVAL_MS = 250;

const ownedChildren = new Map();
let isShuttingDown = false;

function resolveViteCliPath() {
  try {
    const vitePkgPath = require.resolve('vite/package.json', {
      paths: [ROOT_DIR],
    });
    const vitePkg = JSON.parse(fs.readFileSync(vitePkgPath, 'utf8'));
    const viteBinRel =
      typeof vitePkg.bin === 'string' ? vitePkg.bin : vitePkg.bin?.vite;
    if (viteBinRel) {
      return path.resolve(path.dirname(vitePkgPath), viteBinRel);
    }
  } catch {
    // Fallback below
  }
  return path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
}

function resolveElectronBinary() {
  const electronPath = require('electron');
  if (!electronPath || !fs.existsSync(electronPath)) {
    throw new Error(
      'Electron binary was not found. Reinstall dependencies with "npm install".'
    );
  }
  return electronPath;
}

function canConnectTcp(host, port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, 350);

    socket.once('connect', () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(true);
    });

    socket.once('error', () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(false);
    });
  });
}

function canBindPort(host, port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => {
      resolve(false);
    });
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, host);
  });
}

async function ensurePortAvailable(port, serviceLabel) {
  const [v4Active, v6Active] = await Promise.all([
    canConnectTcp('127.0.0.1', port),
    canConnectTcp('::1', port),
  ]);

  if (v4Active || v6Active) {
    throw new Error(
      `Port ${port} (${serviceLabel}) is already in use by another process. ` +
        `Stop the process using port ${port} before launching "npm run desktop:dev".`
    );
  }

  const bindable = await canBindPort(LOOPBACK_HOST, port);
  if (!bindable) {
    throw new Error(
      `Unable to bind port ${port} on ${LOOPBACK_HOST} for ${serviceLabel}. ` +
        `Check if another service is reserving port ${port}.`
    );
  }
}

function prefixStream(stream, label) {
  if (!stream) return;
  let buffer = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.length > 0) {
        process.stdout.write(`[${label}] ${line}\n`);
      }
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      process.stdout.write(`[${label}] ${buffer}\n`);
      buffer = '';
    }
  });
}

function killOwnedChildTree(name, child) {
  if (!child || !child.pid) return;
  if (child.exitCode !== null || child.signalCode !== null) return;

  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
      });
    } catch {
      // Fallback below (e.g. if taskkill is restricted in a sandboxed token)
    }

    if (child.exitCode === null && child.signalCode === null) {
      try {
        child.kill();
      } catch {
        // Ignore already-exited errors
      }
    }
    return;
  }

  try {
    child.kill('SIGTERM');
  } catch {
    // Ignore already-exited errors
  }
}

function shutdown(exitCode = 0, reason = '') {
  if (isShuttingDown) return;
  isShuttingDown = true;

  if (reason) {
    console.log(`[desktop:dev] ${reason}`);
  }

  // Stop Electron first (if still alive), then frontend, then backend
  const stopOrder = ['electron', 'frontend', 'backend'];
  for (const key of stopOrder) {
    const child = ownedChildren.get(key);
    if (child) {
      killOwnedChildTree(key, child);
      ownedChildren.delete(key);
    }
  }

  process.exit(exitCode);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServiceReady({
  label,
  url,
  child,
  timeoutMs,
  validateResponse,
}) {
  const deadline = Date.now() + timeoutMs;
  let lastError = '';

  while (Date.now() < deadline) {
    if (isShuttingDown) {
      throw new Error('Startup cancelled.');
    }

    if (child.exitCode !== null) {
      throw new Error(
        `${label} exited unexpectedly during startup (code ${child.exitCode}).`
      );
    }

    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(1500),
      });
      if (await validateResponse(response)) {
        return;
      }
      lastError = `Unexpected HTTP ${response.status} from ${url}`;
    } catch (err) {
      lastError = err?.message || 'Service not accepting connections yet';
    }

    await delay(POLL_INTERVAL_MS);
  }

  throw new Error(
    `Timed out waiting for ${label} at ${url} (${timeoutMs / 1000}s). Last error: ${lastError}`
  );
}

async function main() {
  if (!fs.existsSync(SERVER_ENTRY)) {
    throw new Error(`Backend entry not found at ${SERVER_ENTRY}`);
  }
  if (!fs.existsSync(MAIN_ENTRY)) {
    throw new Error(`Electron main entry not found at ${MAIN_ENTRY}`);
  }

  const viteCliPath = resolveViteCliPath();
  if (!fs.existsSync(viteCliPath)) {
    throw new Error(
      `Vite CLI not found at ${viteCliPath}. Run "npm install" first.`
    );
  }

  const electronBin = resolveElectronBinary();

  console.log(
    `[desktop:dev] Verifying ports ${BACKEND_PORT} and ${FRONTEND_PORT} are available...`
  );
  await ensurePortAvailable(BACKEND_PORT, 'DocuMind Express backend');
  await ensurePortAvailable(FRONTEND_PORT, 'DocuMind Vite frontend');

  console.log(
    `[desktop:dev] Starting backend (http://${LOOPBACK_HOST}:${BACKEND_PORT}) and Vite (http://${LOOPBACK_HOST}:${FRONTEND_PORT})...`
  );

  const backendChild = spawn(process.execPath, [SERVER_ENTRY], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      HOST: LOOPBACK_HOST,
      PORT: String(BACKEND_PORT),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  ownedChildren.set('backend', backendChild);
  prefixStream(backendChild.stdout, 'backend');
  prefixStream(backendChild.stderr, 'backend');

  const frontendChild = spawn(
    process.execPath,
    [
      viteCliPath,
      '--host',
      LOOPBACK_HOST,
      '--port',
      String(FRONTEND_PORT),
      '--strictPort',
    ],
    {
      cwd: ROOT_DIR,
      env: { ...process.env },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  ownedChildren.set('frontend', frontendChild);
  prefixStream(frontendChild.stdout, 'frontend');
  prefixStream(frontendChild.stderr, 'frontend');

  backendChild.once('exit', (code, signal) => {
    if (!isShuttingDown) {
      shutdown(
        code && code !== 0 ? code : 1,
        `Backend process stopped (${signal || `code ${code}`}). Stopping workspace...`
      );
    }
  });

  frontendChild.once('exit', (code, signal) => {
    if (!isShuttingDown) {
      shutdown(
        code && code !== 0 ? code : 1,
        `Frontend Vite process stopped (${signal || `code ${code}`}). Stopping workspace...`
      );
    }
  });

  await Promise.all([
    waitForServiceReady({
      label: 'DocuMind Backend',
      url: BACKEND_HEALTH_URL,
      child: backendChild,
      timeoutMs: STARTUP_TIMEOUT_MS,
      validateResponse: async (res) => {
        if (!res.ok) return false;
        const data = await res.json().catch(() => null);
        return Boolean(data && data.backend === true);
      },
    }),
    waitForServiceReady({
      label: 'Vite Frontend',
      url: FRONTEND_URL,
      child: frontendChild,
      timeoutMs: STARTUP_TIMEOUT_MS,
      validateResponse: async (res) => res.ok,
    }),
  ]);

  if (isShuttingDown) return;

  console.log('[desktop:dev] Backend and Vite ready. Launching Electron...');

  const electronEnv = {
    ...process.env,
    DOCUMIND_DEV_URL: FRONTEND_URL,
  };
  delete electronEnv.ELECTRON_RUN_AS_NODE;

  const electronChild = spawn(electronBin, [MAIN_ENTRY], {
    cwd: ROOT_DIR,
    env: electronEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  ownedChildren.set('electron', electronChild);
  prefixStream(electronChild.stdout, 'electron');
  prefixStream(electronChild.stderr, 'electron');

  electronChild.once('exit', (code) => {
    if (!isShuttingDown) {
      shutdown(
        code ?? 0,
        'Electron window closed. Cleaning up backend and frontend servers...'
      );
    }
  });
}

process.on('SIGINT', () => {
  shutdown(0, 'Received SIGINT (Ctrl+C). Shutting down desktop dev servers...');
});

process.on('SIGTERM', () => {
  shutdown(0, 'Received SIGTERM. Shutting down desktop dev servers...');
});

process.on('SIGHUP', () => {
  shutdown(0, 'Received SIGHUP. Shutting down desktop dev servers...');
});

main().catch((error) => {
  console.error(`[desktop:dev] Startup error: ${error.message}`);
  shutdown(1);
});
