import { Minus, Plus, RotateCcw } from 'lucide-react';
import { ZOOM_LEVELS } from '../config/keyboardShortcuts';
import './ZoomIndicator.css';

export default function ZoomIndicator({
  visible,
  zoomPercent,
  onZoomIn,
  onZoomOut,
  onZoomReset,
}) {
  if (!visible) return null;

  const isMin = zoomPercent <= ZOOM_LEVELS[0];
  const isMax = zoomPercent >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
  const isDefault = zoomPercent === 100;

  return (
    <div
      className="zoom-indicator"
      role="status"
      aria-live="polite"
      aria-label={`Application zoom ${zoomPercent}%`}
    >
      <button
        type="button"
        className="zoom-indicator__btn"
        onClick={onZoomOut}
        disabled={isMin}
        aria-label="Zoom out"
        title="Zoom out (Ctrl+-)"
      >
        <Minus size={14} />
      </button>

      <span className="zoom-indicator__value">{zoomPercent}%</span>

      <button
        type="button"
        className="zoom-indicator__btn"
        onClick={onZoomIn}
        disabled={isMax}
        aria-label="Zoom in"
        title="Zoom in (Ctrl++)"
      >
        <Plus size={14} />
      </button>

      {!isDefault && (
        <>
          <span className="zoom-indicator__divider" aria-hidden="true" />
          <button
            type="button"
            className="zoom-indicator__reset"
            onClick={onZoomReset}
            aria-label="Reset zoom to 100%"
            title="Reset zoom (Ctrl+0)"
          >
            <RotateCcw size={12} />
            <span>Reset</span>
          </button>
        </>
      )}
    </div>
  );
}
