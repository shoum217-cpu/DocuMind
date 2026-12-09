import { Pin, FileText, Image as ImageIcon, MessageSquare, ArrowUpRight } from 'lucide-react';
import './PinnedPage.css';

export default function PinnedPage({
  documents,
  chats,
  onToggleDocPin,
  onToggleChatPin,
  onOpenDocument,
}) {
  const pinnedDocs = documents.filter((doc) => doc.pinned);
  const pinnedChats = chats.filter((chat) => chat.pinned);
  const isEmpty = pinnedDocs.length === 0 && pinnedChats.length === 0;

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Pinned</h1>
          <p className="page__subtitle">
            Quick access to high-priority notes, documents, and study sessions.
          </p>
        </div>
      </div>

      {isEmpty ? (
        <div className="page__empty">
          <Pin size={24} className="page__empty-icon" />
          <p className="page__empty-title">Nothing pinned yet</p>
          <p className="page__empty-text">
            Pin important documents or conversations from My Documents and Chat
            History to keep them handy for revision.
          </p>
        </div>
      ) : (
        <div className="pinned__sections">
          {pinnedDocs.length > 0 && (
            <section aria-labelledby="pinned-docs-title">
              <h2 id="pinned-docs-title" className="pinned__section-title">
                Pinned Documents ({pinnedDocs.length})
              </h2>
              <ul className="pinned__list">
                {pinnedDocs.map((doc) => {
                  const isImage = doc.fileType === 'Image';
                  return (
                    <li key={doc.id} className="pinned__item">
                      <div className="pinned__item-main">
                        <span className="pinned__icon" aria-hidden="true">
                          {isImage ? <ImageIcon size={16} /> : <FileText size={16} />}
                        </span>
                        <div className="pinned__info">
                          <span className="pinned__name">{doc.name}</span>
                          <span className="pinned__meta">
                            {doc.subject} · {doc.fileType} · Accessed{' '}
                            {doc.lastAccessed}
                          </span>
                        </div>
                      </div>

                      <div className="pinned__actions">
                        <button
                          type="button"
                          className="pinned__action-btn"
                          onClick={() => onToggleDocPin(doc.id)}
                        >
                          Unpin
                        </button>
                        <button
                          type="button"
                          className="pinned__open-btn"
                          onClick={() => onOpenDocument(doc)}
                        >
                          <span>Open</span>
                          <ArrowUpRight size={14} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {pinnedChats.length > 0 && (
            <section aria-labelledby="pinned-chats-title">
              <h2 id="pinned-chats-title" className="pinned__section-title">
                Pinned Study Sessions ({pinnedChats.length})
              </h2>
              <ul className="pinned__list">
                {pinnedChats.map((chat) => (
                  <li key={chat.id} className="pinned__item">
                    <div className="pinned__item-main">
                      <span className="pinned__icon" aria-hidden="true">
                        <MessageSquare size={16} />
                      </span>
                      <div className="pinned__info">
                        <span className="pinned__name">{chat.title}</span>
                        <span className="pinned__meta">
                          {chat.documentName} · {chat.updatedAt}
                        </span>
                      </div>
                    </div>

                    <div className="pinned__actions">
                      <button
                        type="button"
                        className="pinned__action-btn"
                        onClick={() => onToggleChatPin(chat.id)}
                      >
                        Unpin
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
