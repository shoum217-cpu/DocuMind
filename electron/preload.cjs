const { contextBridge } = require('electron');

// Expose only minimal, read-only desktop environment metadata to the renderer.
// Sensitive APIs (require, fs, child_process, process, unrestricted IPC) are never exposed.
contextBridge.exposeInMainWorld(
  'documindDesktop',
  Object.freeze({
    isElectron: true,
    platform: process.platform,
  })
);
