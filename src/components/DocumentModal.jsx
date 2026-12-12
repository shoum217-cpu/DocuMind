import { useEffect } from 'react';
import { FileText, Image as ImageIcon, Pin, X, BookOpen } from 'lucide-react';
import './DocumentModal.css';

export default function DocumentModal({
  document: doc,
  onClose,
  onTogglePin,
  onStudyWithDoc,
}) {
  useEffect(() => {
    if (!doc) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [doc, onClose]);

  if (!doc) return null;

  const isImage = doc.fileType === 'Image';

  return (
    <div
      className="doc-modal__overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-modal-title"
    >
      <div className="doc-modal" onClick={(e) => e.stopPropagation()}>
        <div className="doc-modal__header">
          <div className="doc-modal__title-wrap">
            <span className="doc-modal__icon">
              {isImage ? <ImageIcon size={18} /> : <FileText size={18} />}
            </span>
            <div>
              <h2 id="doc-modal-title" className="doc-modal__title">
                {doc.name}
              </h2>
              <p className="doc-modal__meta">
                {doc.fileType} · {doc.subject} · {doc.size}
                {doc.pages > 1 ? ` · ${doc.pages} pages` : ''} · Accessed{' '}
                {doc.lastAccessed}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="doc-modal__close"
            onClick={onClose}
            aria-label="Close document preview"
          >
            <X size={18} />
          </button>
        </div>

        <div className="doc-modal__body">
          <p className="doc-modal__section-label">Document overview</p>

          <p className="doc-modal__summary">
            {doc.summary || 'No document summary available.'}
          </p>

          {doc.fileType === 'PDF' && doc.pdfUrl ? (
            <div className="doc-modal__pdf-viewer">
              <iframe
                src={doc.pdfUrl}
                title={doc.name}
                width="100%"
                height="500px"
              />
            </div>
          ) : (
            <div className="doc-modal__placeholder-box">
              <BookOpen size={20} className="doc-modal__placeholder-icon" />
              <div>
                <p className="doc-modal__placeholder-title">
                  Document reader preview
                </p>
                <p className="doc-modal__placeholder-text">
                  PDF preview is not available for this document.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="doc-modal__footer">
          <button
            type="button"
            className={`doc-modal__btn doc-modal__btn--secondary ${doc.pinned ? 'is-pinned' : ''
              }`}
            onClick={() => onTogglePin(doc.id)}
          >
            <Pin size={15} />
            <span>{doc.pinned ? 'Pinned' : 'Pin material'}</span>
          </button>

          <button
            type="button"
            className="doc-modal__btn doc-modal__btn--primary"
            onClick={() => {
              onStudyWithDoc(doc);
              onClose();
            }}
          >
            <span>Ask about this document</span>
          </button>
        </div>
      </div>
    </div>
  );
}
