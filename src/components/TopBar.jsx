import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  ChevronDown,
  LogOut,
  Menu,
  Settings,
  User,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import Avatar from './profile/Avatar';
import './TopBar.css';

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
  systemStatus,
  onRefreshStatus,
  onSignOut,
  onOpenAvatarManager,
}) {
  const { user } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuWrapRef = useRef(null);
  const menuItemsRef = useRef([]);
  const navigate = useNavigate();

  const username = user?.username || APP_CONFIG.user.name;
  const email = user?.email || '';
  const statusInfo = getStatusDisplay(systemStatus);

  useEffect(() => {
    if (!isMenuOpen) return undefined;

    const handleClickOutside = (event) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target)) {
        setIsMenuOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isMenuOpen]);

  const handleViewProfile = () => {
    setIsMenuOpen(false);
    navigate('/settings?section=profile', {
      state: { category: 'profile', focusKey: Date.now() },
    });
  };

  const handleChangePicture = () => {
    setIsMenuOpen(false);
    onOpenAvatarManager?.();
  };

  const handleOpenSettings = () => {
    setIsMenuOpen(false);
    navigate('/settings');
  };

  const handleSignOutClick = () => {
    setIsMenuOpen(false);
    onSignOut?.();
  };

  const handleMenuKeyDown = (event) => {
    const items = menuItemsRef.current.filter(Boolean);
    if (items.length === 0) return;

    const currentIndex = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const nextIndex =
        currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
      items[nextIndex]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prevIndex =
        currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
      items[prevIndex]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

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

        <div className="topbar__profile-wrap" ref={menuWrapRef}>
          <button
            type="button"
            className={`topbar__profile ${isMenuOpen ? 'is-open' : ''}`}
            onClick={() => setIsMenuOpen((prev) => !prev)}
            aria-label="Account menu"
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
          >
            <div className="topbar__user-meta">
              <span className="topbar__user-name">{username}</span>
              <span className="topbar__user-role">{APP_CONFIG.user.plan}</span>
            </div>
            <Avatar size={32} name={username} />
            <ChevronDown
              size={14}
              className="topbar__chevron"
              aria-hidden="true"
            />
          </button>

          {isMenuOpen && (
            <div
              className="topbar__dropdown"
              role="menu"
              aria-label="Account options"
              onKeyDown={handleMenuKeyDown}
            >
              <div className="topbar__dropdown-head">
                <Avatar
                  size={36}
                  name={username}
                  interactive
                  onClick={handleChangePicture}
                  ariaLabel="Change profile picture"
                  title="Change profile picture"
                />
                <div className="topbar__dropdown-user">
                  <span className="topbar__dropdown-name">{username}</span>
                  {email && (
                    <span className="topbar__dropdown-email" title={email}>
                      {email}
                    </span>
                  )}
                </div>
              </div>

              <div className="topbar__dropdown-divider" role="separator" />

              <button
                ref={(el) => {
                  menuItemsRef.current[0] = el;
                }}
                type="button"
                role="menuitem"
                className="topbar__dropdown-item"
                onClick={handleViewProfile}
              >
                <User size={15} />
                <span>View profile</span>
              </button>

              <button
                ref={(el) => {
                  menuItemsRef.current[1] = el;
                }}
                type="button"
                role="menuitem"
                className="topbar__dropdown-item"
                onClick={handleChangePicture}
              >
                <Camera size={15} />
                <span>Change profile picture</span>
              </button>

              <button
                ref={(el) => {
                  menuItemsRef.current[2] = el;
                }}
                type="button"
                role="menuitem"
                className="topbar__dropdown-item"
                onClick={handleOpenSettings}
              >
                <Settings size={15} />
                <span>Settings</span>
              </button>

              <div className="topbar__dropdown-divider" role="separator" />

              <button
                ref={(el) => {
                  menuItemsRef.current[3] = el;
                }}
                type="button"
                role="menuitem"
                className="topbar__dropdown-item topbar__dropdown-item--danger"
                onClick={handleSignOutClick}
              >
                <LogOut size={15} />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
