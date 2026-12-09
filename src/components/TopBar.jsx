import { Menu } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import './TopBar.css';

function getInitials(name) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function TopBar({
  isSidebarOpen,
  onOpenSidebar,
  pageTitle,
  displayName,
}) {
  const profileName = displayName?.trim() || APP_CONFIG.user.name;
  const initials = getInitials(profileName);

  return (
    <header className="topbar">
      <div className="topbar__left">
        {!isSidebarOpen && (
          <button
            type="button"
            className="topbar__menu-btn"
            onClick={onOpenSidebar}
            aria-label="Open navigation menu"
            title="Open navigation menu"
          >
            <Menu size={19} />
          </button>
        )}
        {pageTitle && <span className="topbar__title">{pageTitle}</span>}
      </div>

      <div className="topbar__right">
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
