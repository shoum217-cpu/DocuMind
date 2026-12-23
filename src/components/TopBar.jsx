import { Menu } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import './TopBar.css';

function getInitials(name) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getStatusDisplay(systemStatus) {
  if (!systemStatus || systemStatus.checking) {
    return {
      tone: 'neutral',
      label: 'Checking local services...',
      title: 'Checking backend, Ollama, and MongoDB status',
    };
  }

  if (!systemStatus.backend) {
    return {
      tone: 'error',
      label: 'Backend unavailable',
      title: 'Unable to reach DocuMind backend server',
    };
  }

  if (systemStatus.database !== 'connected') {
    return {
      tone: 'error',
      label: 'Database disconnected',
      title: 'Backend is running, but MongoDB is disconnected',
    };
  }

  if (systemStatus.ollama !== 'connected') {
    return {
      tone: 'error',
      label: 'Ollama is not running',
      title: 'Backend and MongoDB are ready, but Ollama is unreachable',
    };
  }

  const modelLabel = systemStatus.model || 'Local model';
  return {
    tone: 'ok',
    label: `Local · ${modelLabel} · MongoDB connected`,
    title: `Backend, Ollama (${modelLabel}), and MongoDB connected`,
  };
}

export default function TopBar({
  isSidebarOpen,
  onOpenSidebar,
  pageTitle,
  displayName,
  systemStatus,
  onRefreshStatus,
}) {
  const profileName = displayName?.trim() || APP_CONFIG.user.name;
  const initials = getInitials(profileName);
  const statusInfo = getStatusDisplay(systemStatus);

  return (
    <header className="topbar">
      <div className="topbar__left">
        <button
          type="button"
          className={`topbar__menu-btn ${
            isSidebarOpen ? 'topbar__menu-btn--hidden' : ''
          }`}
          onClick={onOpenSidebar}
          aria-label="Open navigation menu"
          aria-expanded={isSidebarOpen}
          aria-hidden={isSidebarOpen}
          tabIndex={isSidebarOpen ? -1 : 0}
          title="Expand sidebar"
        >
          <Menu size={19} className="topbar__menu-icon" />
        </button>

        {pageTitle && <span className="topbar__title">{pageTitle}</span>}
      </div>

      <div className="topbar__right">
        <button
          type="button"
          className={`topbar__status topbar__status--${statusInfo.tone}`}
          onClick={onRefreshStatus}
          title={statusInfo.title}
          aria-live="polite"
        >
          <span className="topbar__status-dot" aria-hidden="true" />
          <span className="topbar__status-text">{statusInfo.label}</span>
        </button>

        <div className="topbar__profile" aria-label="User profile">
          <div className="topbar__user-meta">
            <span className="topbar__user-name">{profileName}</span>
            <span className="topbar__user-role">{APP_CONFIG.user.plan}</span>
          </div>
          <div className="topbar__avatar" aria-hidden="true">
            {initials}
          </div>
        </div>
      </div>
    </header>
  );
}
