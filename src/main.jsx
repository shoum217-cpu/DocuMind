import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY } from './config/appConfig';
import './index.css';

// Apply saved theme & accessibility attributes before first paint to prevent flash
try {
  const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
  const saved = raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  const resolved =
    saved.theme === 'default'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : saved.theme;
  document.documentElement.setAttribute('data-theme', resolved);
  document.documentElement.setAttribute('data-font-size', saved.fontSize || 'medium');
  document.documentElement.setAttribute(
    'data-reduced-motion',
    saved.reducedMotion ? 'true' : 'false'
  );
} catch {
  document.documentElement.setAttribute('data-theme', 'dark');
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
