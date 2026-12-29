import { useEffect, useRef, useState } from 'react';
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
  MoreVertical,
  Trash2,
  AlertTriangle,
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

const MAX_RECENT_CHATS = 10;

function getConversationTitle(chat) {
  const firstUserMsg = chat.messages?.find(
    (msg) => msg.role === 'user' && msg.content?.trim()
  );
  return firstUserMsg ? firstUserMsg.content.trim() : chat.title;
}

export default function Sidebar({
  isOpen,
  isMobile,
  onClose,
  pinnedCount,
  chats = [],
  activeChatId,
  onSelectChat,
  onDeleteChat,
  onGoHome,
}) {
  const [openMenu, setOpenMenu] = useState(null);
  const [chatPendingDelete, setChatPendingDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const dropdownRef = useRef(null);
  const navRef = useRef(null);

  const isDesktopCollapsed = !isOpen && !isMobile;

  const recentChats = [...chats]
    .sort((a, b) => (b.lastActivityAt || 0) - (a.lastActivityAt || 0))
    .slice(0, MAX_RECENT_CHATS);

  // Close floating recent-chat dropdown on outside click, Escape, scroll, or resize
  useEffect(() => {
    if (!openMenu) return undefined;

    const handleClickOutside = (event) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target) &&
        !event.target.closest('.sidebar__recent-menu-btn')
      ) {
        setOpenMenu(null);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
      }
    };

    const handleDismiss = () => setOpenMenu(null);

    const navEl = navRef.current;
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    window.addEventListener('resize', handleDismiss);
    navEl?.addEventListener('scroll', handleDismiss);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('resize', handleDismiss);
      navEl?.removeEventListener('scroll', handleDismiss);
    };
  }, [openMenu]);

  // Close dropdown automatically if sidebar collapses
  useEffect(() => {
    if (isDesktopCollapsed) {
      setOpenMenu(null);
    }
  }, [isDesktopCollapsed]);

  // Close confirmation dialog on Escape when not deleting
  useEffect(() => {
    if (!chatPendingDelete) return undefined;

    const handleEscape = (event) => {
      if (event.key === 'Escape' && !isDeleting) {
        setChatPendingDelete(null);
        setDeleteError('');
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [chatPendingDelete, isDeleting]);

  const handleNavClick = (itemId) => {
    if (itemId === 'home') {
      onGoHome?.();
    }
    if (isMobile) {
      onClose();
    }
  };

  const handleRecentClick = (chatId) => {
    setOpenMenu(null);
    onSelectChat?.(chatId);
    if (isMobile) {
      onClose();
    }
  };

  const handleToggleRecentMenu = (event, chat) => {
    event.stopPropagation();

    if (openMenu?.chat.id === chat.id) {
      setOpenMenu(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const menuWidth = 128;
    const menuHeight = 42;
    const openUpward = rect.bottom + menuHeight + 8 > window.innerHeight;
    const top = openUpward ? rect.top - menuHeight - 4 : rect.bottom + 4;
    const left = Math.max(
      12,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)
    );

    setOpenMenu({ chat, top, left });
  };

  const handleRequestDeleteChat = (chat) => {
    setOpenMenu(null);
    setDeleteError('');
    setChatPendingDelete(chat);
  };

  const handleCancelDelete = () => {
    if (isDeleting) return;
    setChatPendingDelete(null);
    setDeleteError('');
  };

  const handleConfirmDelete = async () => {
    if (!chatPendingDelete || isDeleting) return;

    setIsDeleting(true);
    setDeleteError('');

    try {
      await onDeleteChat?.(chatPendingDelete.id);
      setChatPendingDelete(null);
    } catch (error) {
      setDeleteError(
        error.message || 'Failed to delete conversation. Please try again.'
      );
    } finally {
      setIsDeleting(false);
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
              onClick={() => handleNavClick('brand')}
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
              title="Collapse sidebar (Ctrl+B)"
            >
              {isMobile ? (
                <X size={18} className="sidebar__toggle-icon" />
              ) : (
                <Menu size={18} className="sidebar__toggle-icon" />
              )}
            </button>
          </div>

          <nav
            ref={navRef}
            className="sidebar__nav"
            aria-label="Workspace sections"
          >
            <ul className="sidebar__list">
              {PRIMARY_NAV_ITEMS.map((item) => {
                const Icon = ICON_MAP[item.icon];
                return (
                  <li key={item.id}>
                    <NavLink
                      to={item.path}
                      end={item.path === '/'}
                      onClick={() => handleNavClick(item.id)}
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

                    {item.id === 'history' && (
                      <div
                        className="sidebar__recents"
                        aria-hidden={isDesktopCollapsed}
                      >
                        <span className="sidebar__recents-label">Recents</span>
                        {recentChats.length === 0 ? (
                          <p className="sidebar__recents-empty">
                            No recent chats
                          </p>
                        ) : (
                          <ul
                            className="sidebar__recents-list"
                            aria-label="Recent conversations"
                          >
                            {recentChats.map((chat) => {
                              const label = getConversationTitle(chat);
                              const isActiveChat = chat.id === activeChatId;
                              const isMenuOpen = openMenu?.chat.id === chat.id;
                              const isTemporary = String(chat.id).startsWith(
                                'temp-chat-'
                              );
                              return (
                                <li
                                  key={chat.id}
                                  className={`sidebar__recent-row ${
                                    isActiveChat
                                      ? 'sidebar__recent-row--active'
                                      : ''
                                  } ${isMenuOpen ? 'is-menu-open' : ''}`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleRecentClick(chat.id)}
                                    tabIndex={isDesktopCollapsed ? -1 : 0}
                                    title={label}
                                    aria-current={
                                      isActiveChat ? 'true' : undefined
                                    }
                                    className="sidebar__recent-item"
                                  >
                                    <span className="sidebar__recent-title">
                                      {label}
                                    </span>
                                  </button>

                                  {!isTemporary && (
                                    <button
                                      type="button"
                                      className={`sidebar__recent-menu-btn ${
                                        isMenuOpen ? 'is-open' : ''
                                      }`}
                                      onClick={(e) =>
                                        handleToggleRecentMenu(e, chat)
                                      }
                                      tabIndex={isDesktopCollapsed ? -1 : 0}
                                      aria-label={`More actions for ${label}`}
                                      aria-expanded={isMenuOpen}
                                      aria-haspopup="menu"
                                      title="More options"
                                    >
                                      <MoreVertical size={14} />
                                    </button>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    )}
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
                      onClick={() => handleNavClick(item.id)}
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

      {openMenu && (
        <div
          ref={dropdownRef}
          className="sidebar-recent-dropdown"
          style={{ top: `${openMenu.top}px`, left: `${openMenu.left}px` }}
          role="menu"
          aria-label="Conversation actions"
        >
          <button
            type="button"
            role="menuitem"
            className="sidebar-recent-dropdown__item sidebar-recent-dropdown__item--danger"
            onClick={() => handleRequestDeleteChat(openMenu.chat)}
          >
            <Trash2 size={14} />
            <span>Delete</span>
          </button>
        </div>
      )}

      {chatPendingDelete && (
        <div
          className="sidebar-dialog__overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-chat-title"
          onClick={handleCancelDelete}
        >
          <div
            className="sidebar-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sidebar-dialog__head">
              <span className="sidebar-dialog__icon" aria-hidden="true">
                <AlertTriangle size={18} />
              </span>
              <div className="sidebar-dialog__body">
                <h2 id="delete-chat-title" className="sidebar-dialog__title">
                  Delete conversation
                </h2>
                <p
                  className="sidebar-dialog__chat-name"
                  title={getConversationTitle(chatPendingDelete)}
                >
                  {getConversationTitle(chatPendingDelete)}
                </p>
                <p className="sidebar-dialog__desc">
                  Delete this conversation? This action cannot be undone.
                </p>
              </div>
            </div>

            {deleteError && (
              <p className="sidebar-dialog__error" role="alert">
                {deleteError}
              </p>
            )}

            <div className="sidebar-dialog__actions">
              <button
                type="button"
                className="sidebar-dialog__btn sidebar-dialog__btn--secondary"
                onClick={handleCancelDelete}
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="sidebar-dialog__btn sidebar-dialog__btn--danger"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
