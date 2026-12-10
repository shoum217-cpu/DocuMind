import { NavLink } from 'react-router-dom';
import {
  Home,
  FileText,
  Pin,
  History,
  BookOpen,
  Settings,
  Menu,
  X,
} from 'lucide-react';
import logoImg from '../../logo.png';
import {
  APP_CONFIG,
  PRIMARY_NAV_ITEMS,
  BOTTOM_NAV_ITEMS,
} from '../config/appConfig';
import './Sidebar.css';

const ICON_MAP = {
  home: Home,
  documents: FileText,
  pinned: Pin,
  history: History,
  materials: BookOpen,
  settings: Settings,
};

export default function Sidebar({
  isOpen,
  isMobile,
  onClose,
  pinnedCount,
}) {
  const isDesktopCollapsed = !isOpen && !isMobile;

  const handleNavClick = () => {
    if (isMobile) {
      onClose();
    }
  };

  return (
    <>
      {isMobile && (
        <div
          className={`sidebar-backdrop ${
            isOpen ? 'sidebar-backdrop--visible' : ''
          }`}
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`sidebar ${isOpen ? 'sidebar--open' : 'sidebar--collapsed'} ${
          isMobile ? 'sidebar--mobile' : ''
        }`}
        aria-label="Primary navigation"
      >
        <div className="sidebar__inner">
          <div className="sidebar__header">
            <NavLink
              to="/"
              className="sidebar__brand"
              onClick={handleNavClick}
              aria-label={`${APP_CONFIG.name} Home`}
              title={isDesktopCollapsed ? APP_CONFIG.name : undefined}
            >
              <img
                src={logoImg}
                alt={`${APP_CONFIG.name} logo`}
                className="sidebar__logo"
              />
              <span className="sidebar__brand-name">{APP_CONFIG.name}</span>
            </NavLink>

            <button
              type="button"
              className="sidebar__toggle-btn"
              onClick={onClose}
              aria-label="Collapse sidebar"
              aria-expanded={isOpen}
              aria-hidden={isDesktopCollapsed}
              tabIndex={isDesktopCollapsed ? -1 : 0}
              title="Collapse sidebar"
            >
              {isMobile ? (
                <X size={18} className="sidebar__toggle-icon" />
              ) : (
                <Menu size={18} className="sidebar__toggle-icon" />
              )}
            </button>
          </div>

          <nav className="sidebar__nav" aria-label="Workspace sections">
            <ul className="sidebar__list">
              {PRIMARY_NAV_ITEMS.map((item) => {
                const Icon = ICON_MAP[item.icon];
                return (
                  <li key={item.id}>
                    <NavLink
                      to={item.path}
                      end={item.path === '/'}
                      onClick={handleNavClick}
                      title={isDesktopCollapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `sidebar__link ${isActive ? 'sidebar__link--active' : ''}`
                      }
                    >
                      <Icon size={17} strokeWidth={1.8} className="sidebar__icon" />
                      <span className="sidebar__label">{item.label}</span>
                      {item.id === 'pinned' && pinnedCount > 0 && (
                        <span className="sidebar__badge">{pinnedCount}</span>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="sidebar__footer">
            <ul className="sidebar__list">
              {BOTTOM_NAV_ITEMS.map((item) => {
                const Icon = ICON_MAP[item.icon];
                return (
                  <li key={item.id}>
                    <NavLink
                      to={item.path}
                      onClick={handleNavClick}
                      title={isDesktopCollapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `sidebar__link ${isActive ? 'sidebar__link--active' : ''}`
                      }
                    >
                      <Icon size={17} strokeWidth={1.8} className="sidebar__icon" />
                      <span className="sidebar__label">{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </aside>
    </>
  );
}
