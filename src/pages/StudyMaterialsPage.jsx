import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlignLeft,
  Layers,
  CheckSquare,
  StickyNote,
  FileText,
  Trash2,
  X,
  Copy,
  Check,
  MessageSquare,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { STUDY_ACTION_BY_ID } from '../config/studyActions';
import MarkdownMessage from '../components/MarkdownMessage';
import './StudyMaterialsPage.css';

const SECTIONS = [
  {
    id: 'summaries',
    label: 'Summaries',
    icon: AlignLeft,
    emptyText:
      'No summaries yet. Use "Summarize this chapter" on the Home page to generate one.',
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    icon: Layers,
    emptyText:
      'No flashcard decks yet. Use "Create flashcards" on the Home page to generate a set.',
  },
  {
    id: 'quizzes',
    label: 'Quizzes',
    icon: CheckSquare,
    emptyText:
      'No practice quizzes yet. Use "Make 5 MCQs" or "Test Yourself" on the Home page.',
  },
  {
    id: 'notes',
    label: 'Saved Notes',
    icon: StickyNote,
    emptyText:
      'No saved notes yet. Use "Explain the hardest concept" or "Explain this topic with an example".',
  },
];

function getActionBadge(material) {
  const action = STUDY_ACTION_BY_ID[material.actionType];
  if (action) return action.categoryLabel;
  if (material.category === 'summaries') return 'Summary';
  if (material.category === 'flashcards') return 'Flashcards';
  if (material.category === 'quizzes') return 'Quiz';
  return 'Saved Note';
}

export default function StudyMaterialsPage({
  materials = [],
  chats = [],
  isLoading = false,
  loadError = '',
  onRefresh,
  onDeleteMaterial,
  onOpenChat,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeMaterial, setActiveMaterial] = useState(null);
  const [materialPendingDelete, setMaterialPendingDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const activeTab = searchParams.get('tool') || 'all';

  const visibleSections =
    activeTab === 'all'
      ? SECTIONS
      : SECTIONS.filter((section) => section.id === activeTab);

  // Close active material modal or delete confirmation on Escape
  useEffect(() => {
    if (!activeMaterial && !materialPendingDelete) return undefined;

    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (materialPendingDelete && !isDeleting) {
        setMaterialPendingDelete(null);
        setDeleteError('');
        return;
      }
      if (activeMaterial && !materialPendingDelete) {
        setActiveMaterial(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeMaterial, materialPendingDelete, isDeleting]);

  const handleRequestDelete = (material, event) => {
    event?.stopPropagation();
    setDeleteError('');
    setMaterialPendingDelete(material);
  };

  const handleCancelDelete = () => {
    if (isDeleting) return;
    setMaterialPendingDelete(null);
    setDeleteError('');
  };

  const handleConfirmDelete = async () => {
    if (!materialPendingDelete || isDeleting) return;

    setIsDeleting(true);
    setDeleteError('');

    try {
      await onDeleteMaterial?.(materialPendingDelete.id);
      if (activeMaterial?.id === materialPendingDelete.id) {
        setActiveMaterial(null);
      }
      setMaterialPendingDelete(null);
    } catch (error) {
      setDeleteError(
        error.message || 'Failed to delete study material. Please try again.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyContent = async (material) => {
    try {
      await navigator.clipboard.writeText(material.content);
      setCopiedId(material.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API unavailable; ignore silently
    }
  };

  const linkedChatExists = Boolean(
    activeMaterial?.chatId &&
      chats.some((chat) => chat.id === activeMaterial.chatId)
  );

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Study Materials</h1>
          <p className="page__subtitle">
            Your organized summaries, flashcard decks, quizzes, and saved notes.
          </p>
        </div>
      </div>

      <div
        className="materials__tabs"
        role="tablist"
        aria-label="Study material categories"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'all'}
          className={`materials__tab ${activeTab === 'all' ? 'is-active' : ''}`}
          onClick={() => setSearchParams({})}
        >
          <span>All</span>
          <span className="materials__tab-count">{materials.length}</span>
        </button>

        {SECTIONS.map((section) => {
          const count = materials.filter(
            (item) => item.category === section.id
          ).length;
          return (
            <button
              key={section.id}
              type="button"
              role="tab"
              aria-selected={activeTab === section.id}
              className={`materials__tab ${
                activeTab === section.id ? 'is-active' : ''
              }`}
              onClick={() => setSearchParams({ tool: section.id })}
            >
              <span>{section.label}</span>
              <span className="materials__tab-count">{count}</span>
            </button>
          );
        })}
      </div>

      {loadError && (
        <div className="materials__error" role="alert">
          <span>{loadError}</span>
          {onRefresh && (
            <button
              type="button"
              className="materials__retry-btn"
              onClick={onRefresh}
            >
              <RotateCcw size={13} />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="materials__loading" aria-live="polite">
          Loading saved study materials...
        </div>
      ) : (
        <div className="materials__sections">
          {visibleSections.map((section) => {
            const Icon = section.icon;
            const items = materials.filter(
              (item) => item.category === section.id
            );

            return (
              <section
                key={section.id}
                className="materials__section"
                aria-labelledby={`section-${section.id}`}
              >
                <div className="materials__section-head">
                  <h2
                    id={`section-${section.id}`}
                    className="materials__section-title"
                  >
                    <Icon size={15} />
                    <span>{section.label}</span>
                  </h2>
                  <span className="materials__count">{items.length}</span>
                </div>

                {items.length === 0 ? (
                  <div className="materials__empty">{section.emptyText}</div>
                ) : (
                  <div className="materials__grid">
                    {items.map((item) => (
                      <article
                        key={item.id}
                        className="materials__card materials__card--interactive"
                        onClick={() => setActiveMaterial(item)}
                      >
                        <div className="materials__card-top">
                          <h3 className="materials__card-title">
                            <button
                              type="button"
                              className="materials__card-trigger"
                              onClick={() => setActiveMaterial(item)}
                            >
                              {item.title}
                            </button>
                          </h3>

                          <div className="materials__card-badges">
                            <span className="materials__pill">
                              {getActionBadge(item)}
                            </span>
                            <button
                              type="button"
                              className="materials__delete-btn"
                              onClick={(e) => handleRequestDelete(item, e)}
                              aria-label={`Delete ${item.title}`}
                              title="Delete study material"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {item.excerpt && (
                          <p className="materials__excerpt">{item.excerpt}</p>
                        )}

                        <div className="materials__card-foot">
                          <span className="materials__source" title={item.sourceDocumentName}>
                            <FileText size={12} />
                            <span>{item.sourceDocumentName}</span>
                          </span>
                          <span className="materials__time">
                            {item.createdAtLabel}
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {activeMaterial && (
        <div
          className="material-modal__overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="material-modal-title"
          onClick={() => setActiveMaterial(null)}
        >
          <div
            className="material-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="material-modal__header">
              <div className="material-modal__title-wrap">
                <span className="material-modal__pill">
                  {getActionBadge(activeMaterial)}
                </span>
                <h2 id="material-modal-title" className="material-modal__title">
                  {activeMaterial.title}
                </h2>
                <p className="material-modal__meta">
                  {activeMaterial.sourceDocumentName} ·{' '}
                  {activeMaterial.createdAtLabel}
                </p>
              </div>

              <button
                type="button"
                className="material-modal__close"
                onClick={() => setActiveMaterial(null)}
                aria-label="Close study material"
              >
                <X size={18} />
              </button>
            </div>

            <div className="material-modal__body">
              <MarkdownMessage content={activeMaterial.content} />
            </div>

            <div className="material-modal__footer">
              <button
                type="button"
                className="material-modal__btn material-modal__btn--danger"
                onClick={() => handleRequestDelete(activeMaterial)}
              >
                <Trash2 size={14} />
                <span>Delete</span>
              </button>

              <div className="material-modal__footer-right">
                {linkedChatExists && onOpenChat && (
                  <button
                    type="button"
                    className="material-modal__btn material-modal__btn--secondary"
                    onClick={() => {
                      const targetChatId = activeMaterial.chatId;
                      setActiveMaterial(null);
                      onOpenChat(targetChatId);
                    }}
                  >
                    <MessageSquare size={14} />
                    <span>Open chat</span>
                  </button>
                )}

                <button
                  type="button"
                  className="material-modal__btn material-modal__btn--primary"
                  onClick={() => handleCopyContent(activeMaterial)}
                >
                  {copiedId === activeMaterial.id ? (
                    <Check size={14} />
                  ) : (
                    <Copy size={14} />
                  )}
                  <span>
                    {copiedId === activeMaterial.id ? 'Copied' : 'Copy'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {materialPendingDelete && (
        <div
          className="material-dialog__overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-material-title"
          onClick={handleCancelDelete}
        >
          <div
            className="material-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="material-dialog__head">
              <span className="material-dialog__icon" aria-hidden="true">
                <AlertTriangle size={18} />
              </span>
              <div className="material-dialog__body">
                <h2
                  id="delete-material-title"
                  className="material-dialog__title"
                >
                  Delete study material
                </h2>
                <p
                  className="material-dialog__name"
                  title={materialPendingDelete.title}
                >
                  {materialPendingDelete.title}
                </p>
                <p className="material-dialog__desc">
                  Delete this saved study material? This action cannot be
                  undone.
                </p>
              </div>
            </div>

            {deleteError && (
              <p className="material-dialog__error" role="alert">
                {deleteError}
              </p>
            )}

            <div className="material-dialog__actions">
              <button
                type="button"
                className="material-modal__btn material-modal__btn--secondary"
                onClick={handleCancelDelete}
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="material-modal__btn material-modal__btn--danger-solid"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
