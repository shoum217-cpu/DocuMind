import { AlignLeft, CheckSquare, Layers, Lightbulb } from 'lucide-react';
import { STUDY_SHORTCUTS } from '../data/mockData';
import './StudyShortcuts.css';

const SHORTCUT_ICONS = {
  summarise: AlignLeft,
  'test-yourself': CheckSquare,
  flashcards: Layers,
  explain: Lightbulb,
};

export default function StudyShortcuts({ onSelectShortcut }) {
  return (
    <section className="shortcuts" aria-labelledby="shortcuts-heading">
      <h2 id="shortcuts-heading" className="shortcuts__heading">
        Explore your study tools
      </h2>

      <div className="shortcuts__grid">
        {STUDY_SHORTCUTS.map((item) => {
          const Icon = SHORTCUT_ICONS[item.id] || AlignLeft;
          return (
            <button
              key={item.id}
              type="button"
              className="shortcuts__item"
              onClick={() => onSelectShortcut(item)}
            >
              <span className="shortcuts__icon" aria-hidden="true">
                <Icon size={16} strokeWidth={1.8} />
              </span>
              <span className="shortcuts__content">
                <span className="shortcuts__title">{item.title}</span>
                <span className="shortcuts__desc">{item.description}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
