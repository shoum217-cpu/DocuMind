import { useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Plus, Search, X } from 'lucide-react';
import './ChatSearchModal.css';

export default function ChatSearchModal({
  isOpen,
  chats = [],
  onSelectChat,
  onNewChat,
  onClose,
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    setQuery('');
    setActiveIndex(0);
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...chats].sort(
      (a, b) => (b.lastActivityAt || 0) - (a.lastActivityAt || 0)
    );
    if (!q) return sorted.slice(0, 12);
    return sorted
      .filter(
        (chat) =>
          (chat.title || '').toLowerCase().includes(q) ||
          (chat.preview || '').toLowerCase().includes(q) ||
          (chat.documentName || '').toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [chats, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (filteredChats.length === 0) return;

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % filteredChats.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) =>
          prev <= 0 ? filteredChats.length - 1 : prev - 1
        );
      } else if (event.key === 'Enter' && document.activeElement === inputRef.current) {
        event.preventDefault();
        const chosen = filteredChats[activeIndex];
        if (chosen) {
          onSelectChat(chosen.id);
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, filteredChats, activeIndex, onSelectChat, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="chat-search__overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search conversations"
    >
      <div
        className="chat-search__modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="chat-search__head">
          <Search size={16} className="chat-search__head-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations..."
            aria-label="Search conversations"
            className="chat-search__input"
          />
          <button
            type="button"
            className="chat-search__close"
            onClick={onClose}
            aria-label="Close search"
          >
            <X size={16} />
          </button>
        </div>

        <div className="chat-search__list" role="listbox">
          <button
            type="button"
            className="chat-search__item chat-search__item--new"
            onClick={() => {
              onNewChat();
              onClose();
            }}
          >
            <Plus size={15} className="chat-search__item-icon" />
            <span className="chat-search__item-title">Start a new chat</span>
          </button>

          {filteredChats.length === 0 ? (
            <div className="chat-search__empty">
              No matching conversations found.
            </div>
          ) : (
            filteredChats.map((chat, idx) => (
              <button
                key={chat.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`chat-search__item ${
                  idx === activeIndex ? 'is-active' : ''
                }`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  onSelectChat(chat.id);
                  onClose();
                }}
              >
                <MessageSquare size={14} className="chat-search__item-icon" />
                <div className="chat-search__item-body">
                  <span className="chat-search__item-title">{chat.title}</span>
                  <span className="chat-search__item-meta">
                    {chat.documentName || 'General Study Workspace'} ·{' '}
                    {chat.updatedAt}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
