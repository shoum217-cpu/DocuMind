import { RefreshCcw, RotateCcw } from 'lucide-react';
import { DEFAULT_ADJUSTMENTS } from '../../utils/avatarImageProcessing';

const ADJUSTMENT_FIELDS = [
  { key: 'brightness', label: 'Brightness', min: -50, max: 50 },
  { key: 'contrast', label: 'Contrast', min: -50, max: 50 },
  { key: 'saturation', label: 'Saturation', min: -50, max: 50 },
  { key: 'exposure', label: 'Exposure', min: -50, max: 50 },
  { key: 'warmth', label: 'Warmth', min: -50, max: 50 },
];

export default function AvatarAdjustPanel({
  adjustments,
  onChangeAdjustment,
  onResetAdjustments,
}) {
  const safeAdj = adjustments || DEFAULT_ADJUSTMENTS;
  const hasAnyChanges = ADJUSTMENT_FIELDS.some(
    (field) => (safeAdj[field.key] || 0) !== 0
  );

  return (
    <div className="avatar-editor__panel-section">
      <div className="avatar-editor__adjust-header">
        <span className="avatar-editor__section-label">Tone & color</span>
        <button
          type="button"
          className="avatar-editor__text-btn"
          onClick={onResetAdjustments}
          disabled={!hasAnyChanges}
        >
          <RefreshCcw size={13} />
          <span>Reset adjustments</span>
        </button>
      </div>

      <div className="avatar-editor__adjust-list">
        {ADJUSTMENT_FIELDS.map((field) => {
          const val = Number(safeAdj[field.key] || 0);
          const displayVal = val > 0 ? `+${val}` : String(val);
          return (
            <div key={field.key} className="avatar-editor__slider-group">
              <div className="avatar-editor__slider-head">
                <label
                  htmlFor={`avatar-adj-${field.key}`}
                  className="avatar-editor__label"
                >
                  {field.label}
                </label>
                <div className="avatar-editor__value-wrap">
                  <span className="avatar-editor__value">{displayVal}</span>
                  {val !== 0 && (
                    <button
                      type="button"
                      className="avatar-editor__mini-reset"
                      onClick={() => onChangeAdjustment(field.key, 0)}
                      title={`Reset ${field.label.toLowerCase()}`}
                      aria-label={`Reset ${field.label.toLowerCase()}`}
                    >
                      <RotateCcw size={11} />
                    </button>
                  )}
                </div>
              </div>

              <input
                id={`avatar-adj-${field.key}`}
                type="range"
                min={field.min}
                max={field.max}
                step="1"
                value={val}
                onChange={(e) =>
                  onChangeAdjustment(field.key, Number(e.target.value))
                }
                className="avatar-editor__range"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
