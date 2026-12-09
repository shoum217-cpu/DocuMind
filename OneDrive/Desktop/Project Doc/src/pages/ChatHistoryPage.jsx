import { useMemo, useState } from 'react';
import { Search, MessageSquare, Pin, FileText } from 'lucide-react';
import './ChatHistoryPage.css';

export default function ChatHistoryPage({ chats, onTogglePin }) {
  const [query, setQuery] = useState('');

  const filteredChats = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return chats;
    return chats.filter(
      (chat) =>
        chat.title.toLowerCase().includes(normalized) ||
        chat.documentName.toLowerCase().includes(normalized) ||
        chat.preview.toLowerCase().includes(normalized)
    );
  }, [chats, query]);

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Chat History</h1>
          <p className="page__subtitle">
            Revisit previous study questions, explanations, and revision threads.
          </p>
        </div>
      </div>

      <div className="history__search">
        <Search size={16} className="history__search-icon" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search conversations or referenced documents..."
          aria-label="Search chat history"
          className="history__search-input"
        />
      </div>

      {filteredChats.length === 0 ? (
        <div className="page__empty">
          <MessageSquare size={24} className="page__empty-icon" />
          <p className="page__empty-title">
            {chats.length === 0
              ? 'No study sessions yet'
              : 'No conversations found'}
          </p>
          <p className="page__empty-text">
            {chats.length === 0
              ? 'Questions you send from Home will appear here for easy review.'
              : 'Try a different keyword or start a new study prompt from Home.'}
          </p>
        </div>
      ) : (
        <ul className="history__list">
          {filteredChats.map((chat) => (
            <li key={chat.id} className="history__item">
              <div className="history__top">
                <div className="history__title-group">
                  <h2 className="history__title">{chat.title}</h2>
                  <div className="history__source">
                    <FileText size={13} />
                    <span>{chat.documentName}</span>
                  </div>
                </div>

                <div className="history__right">
                  <span className="history__time">{chat.updatedAt}</span>
                  <button
                    type="button"
                    className={`history__pin-btn ${
                      chat.pinned ? 'is-pinned' : ''
                    }`}
                    onClick={() => onTogglePin(chat.id)}
                    aria-label={
                      chat.pinned ? `Unpin ${chat.title}` : `Pin ${chat.title}`
                    }
                    title={chat.pinned ? 'Unpin' : 'Pin'}
                  >
                    <Pin size={14} />
                  </button>
                </div>
              </div>

              <p className="history__preview">{chat.preview}</p>
              <span className="history__count">
                {chat.messageCount} study exchanges
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
