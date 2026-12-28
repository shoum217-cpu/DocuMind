const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, ipcMain, Menu, screen, shell } = require('electron');

const MIN_ZOOM_FACTOR = 0.67;
const MAX_ZOOM_FACTOR = 2.0;

const APP_NAME = 'DocuMind';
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
const TARGET_ORIGIN = new URL(TARGET_DEV_URL).origin;
const ICON_PATH = path.resolve(__dirname, '../logo.png');

app.setName(APP_NAME);
if (process.platform === 'win32') {
  app.setAppUserModelId('com.documind.desktop');
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;

function isTrustedSender(event) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (event.sender !== mainWindow.webContents) return false;
  try {
    const senderUrl = event.senderFrame?.url || event.sender.getURL();
    if (!senderUrl) return false;
    const origin = new URL(senderUrl).origin;
    return origin === TARGET_ORIGIN || ALLOWED_DEV_ORIGINS.has(origin);
  } catch {
    return false;
  }
}

function clampZoomFactor(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.min(MAX_ZOOM_FACTOR, Math.max(MIN_ZOOM_FACTOR, num));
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
}

function isAllowedExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return (
      ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol) &&
      !ALLOWED_DEV_ORIGINS.has(parsed.origin)
    );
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
    errorDescription || 'The DocuMind frontend server could not be reached.'
  );
  const safeUrl = escapeHtml(validatedUrl);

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
      h1 {
        margin: 0 0 10px;
        font-size: 20px;
        font-weight: 600;
      }
      p {
        margin: 0 0 16px;
        font-size: 14px;
        line-height: 1.55;
        color: #A1A1AA;
      }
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
      .btn:hover {
        background: #9E95FB;
      }
    </style>
  </head>
  <body>
    <main class="card">
      <h1>Unable to load DocuMind</h1>
      <p>${safeMsg}</p>
      <p>Expected development server at <code>${safeUrl}</code>. Start the workspace using <code>npm run desktop:dev</code>.</p>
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
      devTools: !app.isPackaged,
    },
  });

  // Remove the default application menu bar cleanly
  Menu.setApplicationMenu(null);
  win.setMenuBarVisibility(false);

  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) {
      win.show();
    }
  });

  // Restrict main-frame navigation strictly to the local DocuMind origin
  win.webContents.on('will-navigate', (event, navigationUrl) => {
    try {
      const parsed = new URL(navigationUrl);
      if (parsed.origin === TARGET_ORIGIN) {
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

  // Block unexpected popup windows; open safe http/https links in the OS browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  win.webContents.on(
    'did-fail-load',
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) {
        return;
      }
      if (String(validatedURL || '').startsWith('data:')) {
        return;
      }
      win
        .loadURL(buildLoadErrorDataUrl(errorDescription, TARGET_DEV_URL))
        .then(() => {
          if (!win.isDestroyed() && !win.isVisible()) {
            win.show();
          }
        })
        .catch(() => {});
    }
  );

  // Keep pinch visual zoom locked once; application zoom is controlled cleanly via webContents.setZoomFactor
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

  win.loadURL(TARGET_DEV_URL).catch(() => {});
  mainWindow = win;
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

app.whenReady().then(() => {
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
