import { useSearchParams } from 'react-router-dom';
import {
  AlignLeft,
  Layers,
  CheckSquare,
  StickyNote,
  FileText,
} from 'lucide-react';
import { INITIAL_STUDY_MATERIALS } from '../data/mockData';
import './StudyMaterialsPage.css';

const SECTIONS = [
  {
    id: 'summaries',
    label: 'Summaries',
    icon: AlignLeft,
    emptyText: 'No summaries generated yet.',
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    icon: Layers,
    emptyText: 'No flashcard decks created yet.',
  },
  {
    id: 'quizzes',
    label: 'Quizzes',
    icon: CheckSquare,
    emptyText: 'No practice quizzes generated yet.',
  },
  {
    id: 'notes',
    label: 'Saved Notes',
    icon: StickyNote,
    emptyText: 'No saved notes yet.',
  },
];

export default function StudyMaterialsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tool') || 'all';

  const visibleSections =
    activeTab === 'all'
      ? SECTIONS
      : SECTIONS.filter((section) => section.id === activeTab);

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

      <div className="materials__tabs" role="tablist" aria-label="Study material categories">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'all'}
          className={`materials__tab ${activeTab === 'all' ? 'is-active' : ''}`}
          onClick={() => setSearchParams({})}
        >
          All
        </button>
        {SECTIONS.map((section) => (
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
            {section.label}
          </button>
        ))}
      </div>

      <div className="materials__notice">
        Showing sample study materials. Automated generation from uploaded PDFs
        and notes is a placeholder until backend AI services are connected.
      </div>

      <div className="materials__sections">
        {visibleSections.map((section) => {
          const Icon = section.icon;
          const items = INITIAL_STUDY_MATERIALS[section.id] || [];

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
                    <article key={item.id} className="materials__card">
                      <div className="materials__card-top">
                        <h3 className="materials__card-title">{item.title}</h3>
                        {item.count && (
                          <span className="materials__pill">{item.count}</span>
                        )}
                      </div>

                      {item.excerpt && (
                        <p className="materials__excerpt">{item.excerpt}</p>
                      )}

                      <div className="materials__card-foot">
                        <span className="materials__source">
                          <FileText size={12} />
                          <span>{item.source}</span>
                        </span>
                        <span className="materials__time">{item.updatedAt}</span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
