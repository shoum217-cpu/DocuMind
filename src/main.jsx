import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY } from './config/appConfig';
import './index.css';

// Apply saved theme & accessibility attributes before first paint to prevent flash
try {
  const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
  const saved = raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  const resolvedTheme =
    saved.theme === 'default'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : saved.theme;
  const systemReducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;
  const resolvedReducedMotion =
    typeof saved.reducedMotion === 'boolean'
      ? saved.reducedMotion
      : systemReducedMotion;

  document.documentElement.setAttribute('data-theme', resolvedTheme);
  document.documentElement.setAttribute(
    'data-font-size',
    saved.fontSize || 'medium'
  );
  document.documentElement.setAttribute(
    'data-reduced-motion',
    resolvedReducedMotion ? 'true' : 'false'
  );
} catch {
  document.documentElement.setAttribute('data-theme', 'dark');
  document.documentElement.setAttribute('data-font-size', 'medium');
  document.documentElement.setAttribute('data-reduced-motion', 'false');
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
