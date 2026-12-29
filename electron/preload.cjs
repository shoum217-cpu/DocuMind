const { contextBridge, ipcRenderer } = require('electron');

// Expose only minimal, narrowly scoped desktop APIs to the renderer.
// Sensitive APIs (require, fs, child_process, process, unrestricted IPC) are never exposed.
contextBridge.exposeInMainWorld(
  'documindDesktop',
  Object.freeze({
    isElectron: true,
    platform: process.platform,
    setZoomFactor: (factor) => ipcRenderer.invoke('documind:set-zoom', factor),
    getZoomFactor: () => ipcRenderer.invoke('documind:get-zoom'),
    toggleFullscreen: () => ipcRenderer.invoke('documind:toggle-fullscreen'),
    isFullscreen: () => ipcRenderer.invoke('documind:is-fullscreen'),
    onFullscreenChange: (callback) => {
      if (typeof callback !== 'function') {
        return () => {};
      }
      const listener = (_event, isFull) => callback(Boolean(isFull));
      ipcRenderer.on('documind:fullscreen-changed', listener);
      return () => {
        ipcRenderer.removeListener('documind:fullscreen-changed', listener);
      };
    },
    // Narrowly scoped startup screen actions (validated in main process)
    retryStartup: () => ipcRenderer.invoke('documind:startup-retry'),
    continueStartup: () => ipcRenderer.invoke('documind:startup-continue'),
    openLogs: () => ipcRenderer.invoke('documind:startup-open-logs'),
    onStartupStatus: (callback) => {
      if (typeof callback !== 'function') {
        return () => {};
      }
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('documind:startup-status', listener);
      return () => {
        ipcRenderer.removeListener('documind:startup-status', listener);
      };
    },
    // Narrowly scoped Setup Wizard & System/AI Models IPC (allowlisted in main process)
    setupGetInit: () => ipcRenderer.invoke('documind:setup-get-init'),
    setupCheckDependencies: (includeInternet = false) =>
      ipcRenderer.invoke('documind:setup-check-dependencies', Boolean(includeInternet)),
    setupStartComponent: (componentId) =>
      ipcRenderer.invoke('documind:setup-start-component', componentId),
    setupInstallComponent: (componentId) =>
      ipcRenderer.invoke('documind:setup-install-component', componentId),
    setupOpenDownloadPage: (componentId) =>
      ipcRenderer.invoke('documind:setup-open-download-page', componentId),
    setupDownloadModel: (modelId) =>
      ipcRenderer.invoke('documind:setup-download-model', modelId),
    setupCancelModel: (modelId) =>
      ipcRenderer.invoke('documind:setup-cancel-model', modelId),
    setupSaveProgress: (partial) =>
      ipcRenderer.invoke('documind:setup-save-progress', partial),
    setupComplete: (options) =>
      ipcRenderer.invoke('documind:setup-complete', options),
    setupExit: () =>
      ipcRenderer.invoke('documind:setup-exit'),
    setupOpenLogs: () => ipcRenderer.invoke('documind:setup-open-logs'),
    systemOpenSetupWizard: () =>
      ipcRenderer.invoke('documind:system-open-setup-wizard'),
    onModelDownloadProgress: (callback) => {
      if (typeof callback !== 'function') {
        return () => {};
      }
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('documind:model-download-progress', listener);
      return () => {
        ipcRenderer.removeListener('documind:model-download-progress', listener);
      };
    },
  })
);
