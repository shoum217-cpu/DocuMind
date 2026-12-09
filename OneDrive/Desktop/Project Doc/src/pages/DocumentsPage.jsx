import { useMemo, useRef, useState } from 'react';
import {
  Search,
  Upload,
  FileText,
  Image as ImageIcon,
  Pin,
  ArrowUpRight,
} from 'lucide-react';
import './DocumentsPage.css';

export default function DocumentsPage({
  documents,
  showFileMetadata = true,
  onUploadDocuments,
  onTogglePin,
  onOpenDocument,
}) {
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState('All');
  const fileInputRef = useRef(null);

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
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
