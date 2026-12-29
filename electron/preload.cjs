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
  })
);
