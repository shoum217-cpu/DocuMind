import { useMemo, useState } from 'react';
import { Minus, Plus, RotateCcw, Search } from 'lucide-react';
import {
  getShortcutKeys,
  getVisibleShortcuts,
  isElectronEnvironment,
  isMacPlatform,
  SHORTCUT_CATEGORIES,
  ZOOM_LEVELS,
} from '../../config/keyboardShortcuts';
import './KeyboardShortcuts.css';

function ShortcutSwitch({ id, checked, onChange, label }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`settings__switch ${checked ? 'is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="settings__switch-thumb" />
    </button>
  );
}

export default function KeyboardShortcuts({
  shortcutsEnabled = true,
  zoomPercent = 100,
  onToggleShortcuts,
  onZoomIn,
  onZoomOut,
  onZoomReset,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const isElectron = isElectronEnvironment();
  const isMac = isMacPlatform();

  const visibleShortcuts = useMemo(
    () => getVisibleShortcuts(isElectron),
    [isElectron]
  );

  const groupedShortcuts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = !q
      ? visibleShortcuts
      : visibleShortcuts.filter((item) => {
          const keysText = getShortcutKeys(item, isMac).join(' + ').toLowerCase();
          return (
            item.label.toLowerCase().includes(q) ||
            (item.description || '').toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q) ||
            keysText.includes(q)
          );
        });

    return SHORTCUT_CATEGORIES.map((category) => ({
      category,
      items: filtered.filter((item) => item.category === category),
    })).filter((group) => group.items.length > 0);
  }, [visibleShortcuts, searchQuery, isMac]);

  const isMinZoom = zoomPercent <= ZOOM_LEVELS[0];
  const isMaxZoom = zoomPercent >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1];

  return (
    <section className="settings__card" aria-labelledby="cat-shortcuts">
      <div className="settings__card-head">
        <div>
          <h2 id="cat-shortcuts" className="settings__card-title">
            Keyboard Shortcuts
          </h2>
          <p className="settings__card-desc">
            Navigate DocuMind faster with keyboard shortcuts.
          </p>
        </div>
      </div>

      <div className="settings__row">
        <div>
          <p className="settings__row-title">Enable keyboard shortcuts</p>
          <p className="settings__row-desc">
            Allow optional application shortcuts. Escape, text editing, and zoom
            reset remain active.
          </p>
        </div>
        <ShortcutSwitch
          id="shortcuts-enabled-switch"
          label="Enable keyboard shortcuts"
          checked={shortcutsEnabled}
          onChange={onToggleShortcuts}
        />
      </div>

      {isElectron && (
        <>
          <div className="settings__divider" />
          <div className="settings__row">
            <div>
              <p className="settings__row-title">Application zoom</p>
              <p className="settings__row-desc">
                Uses native desktop zoom across the entire workspace.
              </p>
            </div>
            <div className="kb-zoom-controls">
              <button
                type="button"
                className="kb-zoom-btn"
                onClick={onZoomOut}
                disabled={isMinZoom}
                aria-label="Decrease zoom"
                title="Zoom out (Ctrl+-)"
              >
                <Minus size={14} />
              </button>
              <span className="kb-zoom-value" aria-live="polite">
                {zoomPercent}%
              </span>
              <button
                type="button"
                className="kb-zoom-btn"
                onClick={onZoomIn}
                disabled={isMaxZoom}
                aria-label="Increase zoom"
                title="Zoom in (Ctrl++)"
              >
                <Plus size={14} />
              </button>
              <button
                type="button"
                className="settings__btn settings__btn--secondary kb-zoom-reset"
                onClick={onZoomReset}
                disabled={zoomPercent === 100}
              >
                <RotateCcw size={13} />
                <span>Reset to 100%</span>
              </button>
            </div>
          </div>
        </>
      )}

      <div className="settings__divider" />

      <div className="kb-search-wrap">
        <Search size={15} className="kb-search-icon" aria-hidden="true" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search shortcuts..."
          aria-label="Search shortcuts"
          className="settings__input kb-search-input"
        />
      </div>

      {groupedShortcuts.length === 0 ? (
        <p className="kb-empty">No matching shortcuts found.</p>
      ) : (
        <div className="kb-groups">
          {groupedShortcuts.map((group) => (
            <div key={group.category} className="kb-group">
              <h3 className="kb-group__title">{group.category}</h3>
              <ul className="kb-list">
                {group.items.map((item) => {
                  const keys = getShortcutKeys(item, isMac);
                  return (
                    <li key={item.id} className="kb-row">
                      <div className="kb-row__info">
                        <span className="kb-row__label">{item.label}</span>
                        {item.description && (
                          <span className="kb-row__desc">
                            {item.description}
                          </span>
                        )}
                      </div>
                      <div className="kb-keys" aria-label={keys.join(' + ')}>
                        {keys.map((keyLabel, idx) => (
                          <kbd key={`${item.id}-${idx}`} className="kb-keycap">
                            {keyLabel}
                          </kbd>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
