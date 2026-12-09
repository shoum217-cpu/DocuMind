import { FileText, Image as ImageIcon, ArrowUpRight } from 'lucide-react';
import './RecentlyStudied.css';

export default function RecentlyStudied({ documents, onOpenDocument }) {
  if (!documents || documents.length === 0) {
    return null;
  }

  const recentDocs = documents.slice(0, 3);

  return (
    <section className="recent" aria-labelledby="recent-heading">
      <div className="recent__header">
        <h2 id="recent-heading" className="recent__heading">
          Recently Studied
        </h2>
      </div>

      <ul className="recent__list">
        {recentDocs.map((doc) => {
          const isImage = doc.fileType === 'Image';
          return (
            <li key={doc.id} className="recent__row">
              <button
                type="button"
                className="recent__item"
                onClick={() => onOpenDocument(doc)}
              >
                <span className="recent__icon" aria-hidden="true">
                  {isImage ? <ImageIcon size={16} /> : <FileText size={16} />}
                </span>

                <span className="recent__info">
                  <span className="recent__name">{doc.name}</span>
                  <span className="recent__meta">
                    <span>{doc.fileType}</span>
                    <span aria-hidden="true">·</span>
                    <span>Last accessed {doc.lastAccessed}</span>
                  </span>
                </span>

                <span className="recent__action">
                  <span>Open</span>
                  <ArrowUpRight size={14} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
