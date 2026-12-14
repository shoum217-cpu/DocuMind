import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Upload,
  FileText,
  Image as ImageIcon,
  Pin,
  ArrowUpRight,
  MoreVertical,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import './DocumentsPage.css';

export default function DocumentsPage({
  documents,
  showFileMetadata = true,
  onUploadDocuments,
  onTogglePin,
  onOpenDocument,
  onDeleteDocument,
}) {
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState('All');
  const [openMenuDocId, setOpenMenuDocId] = useState(null);
  const [docPendingDelete, setDocPendingDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fileInputRef = useRef(null);
  const activeMenuRef = useRef(null);

  const filteredDocs = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return documents.filter((doc) => {
      const matchesType =
        filterType === 'All' || doc.fileType === filterType;
      const matchesQuery =
        !normalized ||
        doc.name.toLowerCase().includes(normalized) ||
        doc.subject.toLowerCase().includes(normalized);
      return matchesType && matchesQuery;
    });
  }, [documents, query, filterType]);

  // Close row action dropdown on outside click or Escape
  useEffect(() => {
    if (!openMenuDocId) return undefined;

    const handleClickOutside = (event) => {
      if (
        activeMenuRef.current &&
        !activeMenuRef.current.contains(event.target)
      ) {
        setOpenMenuDocId(null);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setOpenMenuDocId(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [openMenuDocId]);

  // Close confirmation dialog on Escape when not actively deleting
  useEffect(() => {
    if (!docPendingDelete) return undefined;

    const handleEscape = (event) => {
      if (event.key === 'Escape' && !isDeleting) {
        setDocPendingDelete(null);
        setDeleteError('');
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [docPendingDelete, isDeleting]);

  const handleUploadClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFilesSelected = (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length > 0) {
      onUploadDocuments(files);
    }
  };

  const handleRequestDelete = (doc) => {
    setOpenMenuDocId(null);
    setDeleteError('');
    setDocPendingDelete(doc);
  };

  const handleCancelDelete = () => {
    if (isDeleting) return;
    setDocPendingDelete(null);
    setDeleteError('');
  };

  const handleConfirmDelete = async () => {
    if (!docPendingDelete || isDeleting) return;

    setIsDeleting(true);
    setDeleteError('');

    try {
      await onDeleteDocument(docPendingDelete.id);
      setDocPendingDelete(null);
    } catch (error) {
      setDeleteError(
        error.message || 'Failed to delete document. Please try again.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">My Documents</h1>
          <p className="page__subtitle">
            Manage the PDFs, notes, and study diagrams in your workspace.
          </p>
        </div>

        <button
          type="button"
          className="docs__upload-btn"
          onClick={handleUploadClick}
        >
          <Upload size={15} />
          <span>Upload Document</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
          multiple
          className="docs__hidden-input"
          onChange={handleFilesSelected}
          aria-hidden="true"
          tabIndex={-1}
        />
      </div>

      <div className="docs__controls">
        <div className="docs__search">
          <Search size={16} className="docs__search-icon" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by document name or subject..."
            aria-label="Search documents"
            className="docs__search-input"
          />
        </div>

        <div className="docs__filters" role="group" aria-label="Filter by type">
          {['All', 'PDF', 'Image'].map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setFilterType(type)}
              className={`docs__filter-btn ${
                filterType === type ? 'is-active' : ''
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {filteredDocs.length === 0 ? (
        <div className="page__empty">
          <FileText size={24} className="page__empty-icon" />
          <p className="page__empty-title">
            {documents.length === 0
              ? 'No documents uploaded yet'
              : 'No matching documents'}
          </p>
          <p className="page__empty-text">
            {documents.length === 0
              ? 'Upload PDFs or study images to build your personal study library.'
              : 'Try another search keyword or adjust the file type filter.'}
          </p>
        </div>
      ) : (
        <ul className="docs__list">
          {filteredDocs.map((doc) => {
            const isImage = doc.fileType === 'Image';
            const isMenuOpen = openMenuDocId === doc.id;
            return (
              <li key={doc.id} className="docs__item">
                <div className="docs__item-main">
                  <span className="docs__item-icon" aria-hidden="true">
                    {isImage ? <ImageIcon size={17} /> : <FileText size={17} />}
                  </span>

                  <div className="docs__item-info">
                    <button
                      type="button"
                      className="docs__item-name"
                      onClick={() => onOpenDocument(doc)}
                    >
                      {doc.name}
                    </button>
                    {showFileMetadata && (
                      <div className="docs__item-meta">
                        <span>{doc.subject}</span>
                        <span aria-hidden="true">·</span>
                        <span>{doc.fileType}</span>
                        <span aria-hidden="true">·</span>
                        <span>{doc.size}</span>
                        <span aria-hidden="true">·</span>
                        <span>Accessed {doc.lastAccessed}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="docs__item-actions">
                  <button
                    type="button"
                    className={`docs__icon-btn ${doc.pinned ? 'is-pinned' : ''}`}
                    onClick={() => onTogglePin(doc.id)}
                    aria-label={doc.pinned ? `Unpin ${doc.name}` : `Pin ${doc.name}`}
                    title={doc.pinned ? 'Unpin' : 'Pin'}
                  >
                    <Pin size={15} />
                  </button>

                  <button
                    type="button"
                    className="docs__open-btn"
                    onClick={() => onOpenDocument(doc)}
                  >
                    <span>Open</span>
                    <ArrowUpRight size={14} />
                  </button>

                  <div
                    className="docs__menu-wrap"
                    ref={isMenuOpen ? activeMenuRef : null}
                  >
                    <button
                      type="button"
                      className={`docs__icon-btn docs__more-btn ${
                        isMenuOpen ? 'is-open' : ''
                      }`}
                      onClick={() =>
                        setOpenMenuDocId((prev) =>
                          prev === doc.id ? null : doc.id
                        )
                      }
                      aria-label={`More actions for ${doc.name}`}
                      aria-expanded={isMenuOpen}
                      aria-haspopup="menu"
                      title="More actions"
                    >
                      <MoreVertical size={15} />
                    </button>

                    {isMenuOpen && (
                      <div
                        className="docs__dropdown"
                        role="menu"
                        aria-label={`Actions for ${doc.name}`}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          className="docs__dropdown-item docs__dropdown-item--danger"
                          onClick={() => handleRequestDelete(doc)}
                        >
                          <Trash2 size={14} />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {docPendingDelete && (
        <div
          className="docs-dialog__overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-doc-title"
          onClick={handleCancelDelete}
        >
          <div
            className="docs-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="docs-dialog__head">
              <span className="docs-dialog__icon" aria-hidden="true">
                <AlertTriangle size={18} />
              </span>
              <div className="docs-dialog__body">
                <h2 id="delete-doc-title" className="docs-dialog__title">
                  Delete document
                </h2>
                <p className="docs-dialog__doc-name" title={docPendingDelete.name}>
                  {docPendingDelete.name}
                </p>
                <p className="docs-dialog__desc">
                  Are you sure you want to delete this document? This action
                  cannot be undone.
                </p>
              </div>
            </div>

            {deleteError && (
              <p className="docs-dialog__error" role="alert">
                {deleteError}
              </p>
            )}

            <div className="docs-dialog__actions">
              <button
                type="button"
                className="docs-dialog__btn docs-dialog__btn--secondary"
                onClick={handleCancelDelete}
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="docs-dialog__btn docs-dialog__btn--danger"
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
