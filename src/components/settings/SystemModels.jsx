import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Download,
  RefreshCw,
  FolderOpen,
  Wrench,
  X,
} from 'lucide-react';
import { isElectronEnvironment } from '../../config/keyboardShortcuts';
import './SystemModels.css';

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(val >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export default function SystemModels() {
  const isElectron = isElectronEnvironment();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [progressMap, setProgressMap] = useState({});

  const refresh = useCallback(async () => {
    if (!isElectron || !window.documindDesktop?.setupCheckDependencies) return;
    setLoading(true);
    setError('');
    try {
      const next = await window.documindDesktop.setupCheckDependencies(false);
      setStatus(next);
    } catch (err) {
      setError(err?.message || 'Unable to inspect local system dependencies.');
    } finally {
      setLoading(false);
    }
  }, [isElectron]);

  useEffect(() => {
    if (!isElectron) return undefined;
    refresh();
    const unsubscribe = window.documindDesktop?.onModelDownloadProgress?.(
      (evt) => {
        if (!evt?.modelId) return;
        setProgressMap((prev) => ({ ...prev, [evt.modelId]: evt }));
        if (evt.state === 'completed') {
          refresh();
        }
      }
    );
    return () => unsubscribe?.();
  }, [isElectron, refresh]);

  if (!isElectron) {
    return null;
  }

  const handleDownloadModel = (modelId) => {
    setError('');
    window.documindDesktop?.setupDownloadModel?.(modelId);
  };

  const handleCancelModel = (modelId) => {
    window.documindDesktop?.setupCancelModel?.(modelId);
  };

  const handleStartService = async (componentId) => {
    setError('');
    const res = await window.documindDesktop?.setupStartComponent?.(componentId);
    if (!res?.ok) {
      setError(res?.message || `Could not start ${componentId}.`);
    }
    await refresh();
  };

  const handleOpenWizard = () => {
    window.documindDesktop?.systemOpenSetupWizard?.();
  };

  const handleOpenLogs = () => {
    window.documindDesktop?.setupOpenLogs?.();
  };

  const models = status?.models || [];
  const visionInstalled = models.some((m) => !m.required && m.installed);

  return (
    <div className="sys-models">
      <div className="settings__card-head">
        <div>
          <h2 id="cat-system-models" className="settings__card-title">
            System &amp; AI Models
          </h2>
          <p className="settings__card-desc">
            Local service health, offline AI models and setup tools for this
            desktop installation.
          </p>
        </div>
        <button
          type="button"
          className="settings__btn settings__btn--secondary"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? 'sys-spin' : ''} />
          <span>{loading ? 'Checking...' : 'Check again'}</span>
        </button>
      </div>

      {error && <div className="sys-models__error">{error}</div>}

      <div className="sys-models__grid">
        <div className="sys-models__card">
          <div className="sys-models__card-top">
            <span className="sys-models__card-title">MongoDB</span>
            <span
              className={`sys-models__badge ${
                status?.mongodb?.status === 'ready' ? 'is-ready' : 'is-warn'
              }`}
            >
              {status?.mongodb?.status === 'ready' ? (
                <>
                  <CheckCircle2 size={12} /> Ready
                </>
              ) : (
                <>
                  <AlertCircle size={12} /> {status?.mongodb?.status || 'Checking'}
                </>
              )}
            </span>
          </div>
          <p className="sys-models__desc">
            {status?.mongodb?.detail || 'Checking local MongoDB service...'}
          </p>
          {status?.mongodb?.status === 'stopped' && (
            <div className="sys-models__actions">
              <button
                type="button"
                className="settings__btn settings__btn--secondary"
                onClick={() => handleStartService('mongodb')}
              >
                Start MongoDB
              </button>
            </div>
          )}
        </div>

        <div className="sys-models__card">
          <div className="sys-models__card-top">
            <span className="sys-models__card-title">Ollama</span>
            <span
              className={`sys-models__badge ${
                status?.ollama?.status === 'ready' ? 'is-ready' : 'is-warn'
              }`}
            >
              {status?.ollama?.status === 'ready' ? (
                <>
                  <CheckCircle2 size={12} /> Ready
                </>
              ) : (
                <>
                  <AlertCircle size={12} /> {status?.ollama?.status || 'Checking'}
                </>
              )}
            </span>
          </div>
          <p className="sys-models__desc">
            {status?.ollama?.detail || 'Checking local Ollama engine...'}
          </p>
          {status?.ollama?.status === 'stopped' && (
            <div className="sys-models__actions">
              <button
                type="button"
                className="settings__btn settings__btn--secondary"
                onClick={() => handleStartService('ollama')}
              >
                Start Ollama
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="sys-models__section">
        <h3 className="sys-models__subheading">AI Capabilities</h3>
        <div className="sys-models__caps">
          <span className={`sys-models__cap ${status?.requiredReady ? 'is-on' : ''}`}>
            General Chat &amp; PDF Q&amp;A: {status?.requiredReady ? 'Available' : 'Setup required'}
          </span>
          <span className={`sys-models__cap ${visionInstalled ? 'is-on' : ''}`}>
            Image Understanding: {visionInstalled ? 'Available' : 'Optional (not installed)'}
          </span>
        </div>
      </div>

      <div className="sys-models__section">
        <h3 className="sys-models__subheading">Local AI Models</h3>
        <div className="sys-models__list">
          {models.map((m) => {
            const prog = progressMap[m.id];
            const isActive =
              prog?.state === 'downloading' ||
              prog?.state === 'starting' ||
              prog?.state === 'queued';
            const installed = m.installed || prog?.state === 'completed';

            return (
              <div key={m.id} className="sys-models__card">
                <div className="sys-models__card-top">
                  <div>
                    <span className="sys-models__card-title">
                      {m.displayName} · {m.approximateSizeLabel}
                    </span>
                    <span className="sys-models__tag">{m.id}</span>
                  </div>
                  <span
                    className={`sys-models__badge ${
                      installed
                        ? 'is-ready'
                        : m.required
                          ? 'is-err'
                          : 'is-opt'
                    }`}
                  >
                    {installed
                      ? 'Installed'
                      : isActive
                        ? 'Downloading'
                        : m.required
                          ? 'Required'
                          : 'Optional'}
                  </span>
                </div>
                <p className="sys-models__desc">{m.purpose}</p>

                {isActive && (
                  <div className="sys-models__progress">
                    <div className="sys-models__track">
                      <div
                        className="sys-models__fill"
                        style={{ width: `${prog?.percent || 0}%` }}
                      />
                    </div>
                    <div className="sys-models__progress-meta">
                      <span>{prog?.statusText || 'Downloading...'}</span>
                      <span>
                        {prog?.totalBytes > 0
                          ? `${formatBytes(prog.completedBytes)} / ${formatBytes(prog.totalBytes)}`
                          : `${prog?.percent || 0}%`}
                      </span>
                    </div>
                  </div>
                )}

                {!installed && (
                  <div className="sys-models__actions">
                    {isActive ? (
                      <button
                        type="button"
                        className="settings__btn settings__btn--secondary"
                        onClick={() => handleCancelModel(m.id)}
                      >
                        <X size={14} /> Cancel
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="settings__btn settings__btn--primary"
                        onClick={() => handleDownloadModel(m.id)}
                      >
                        <Download size={14} />{' '}
                        {prog?.state === 'error' ? 'Retry download' : 'Download'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="sys-models__footer-actions">
        <button
          type="button"
          className="settings__btn settings__btn--secondary"
          onClick={handleOpenWizard}
        >
          <Wrench size={14} />
          <span>Open setup wizard</span>
        </button>
        <button
          type="button"
          className="settings__btn settings__btn--secondary"
          onClick={handleOpenWizard}
        >
          <RefreshCw size={14} />
          <span>Repair setup</span>
        </button>
        <button
          type="button"
          className="settings__btn settings__btn--secondary"
          onClick={handleOpenLogs}
        >
          <FolderOpen size={14} />
          <span>Open diagnostic logs</span>
        </button>
      </div>
    </div>
  );
}
