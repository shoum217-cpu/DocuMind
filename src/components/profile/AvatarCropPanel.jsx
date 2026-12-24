import {
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  RefreshCcw,
} from 'lucide-react';
import { AVATAR_SHAPE_PRESETS } from '../../utils/avatarImageProcessing';

export default function AvatarCropPanel({
  editState,
  onChange,
  onResetCrop,
}) {
  const activePreset = AVATAR_SHAPE_PRESETS.find(
    (preset) => preset.radius === editState.cornerRadius
  );

  const handleRotateLeft = () => {
    onChange({
      rotate90: ((editState.rotate90 || 0) + 270) % 360,
    });
  };

  const handleRotateRight = () => {
    onChange({
      rotate90: ((editState.rotate90 || 0) + 90) % 360,
    });
  };

  const fineRotLabel =
    editState.fineRotation > 0
      ? `+${editState.fineRotation}°`
      : `${editState.fineRotation}°`;

  return (
    <div className="avatar-editor__panel-section">
      <div className="avatar-editor__tool-row">
        <div className="avatar-editor__icon-tools" role="group" aria-label="Transform image">
          <button
            type="button"
            className="avatar-editor__tool-btn"
            onClick={handleRotateLeft}
            title="Rotate left 90°"
            aria-label="Rotate left 90 degrees"
          >
            <RotateCcw size={16} />
          </button>
          <button
            type="button"
            className="avatar-editor__tool-btn"
            onClick={handleRotateRight}
            title="Rotate right 90°"
            aria-label="Rotate right 90 degrees"
          >
            <RotateCw size={16} />
          </button>
          <button
            type="button"
            className={`avatar-editor__tool-btn ${
              editState.flipH ? 'is-active' : ''
            }`}
            onClick={() => onChange({ flipH: !editState.flipH })}
            title="Flip horizontally"
            aria-label="Flip horizontally"
            aria-pressed={editState.flipH}
          >
            <FlipHorizontal2 size={16} />
          </button>
          <button
            type="button"
            className={`avatar-editor__tool-btn ${
              editState.flipV ? 'is-active' : ''
            }`}
            onClick={() => onChange({ flipV: !editState.flipV })}
            title="Flip vertically"
            aria-label="Flip vertically"
            aria-pressed={editState.flipV}
          >
            <FlipVertical2 size={16} />
          </button>
        </div>

        <button
          type="button"
          className="avatar-editor__text-btn"
          onClick={onResetCrop}
        >
          <RefreshCcw size={13} />
          <span>Reset crop</span>
        </button>
      </div>

      <div className="avatar-editor__slider-group">
        <div className="avatar-editor__slider-head">
          <label htmlFor="avatar-zoom-slider" className="avatar-editor__label">
            Zoom
          </label>
          <span className="avatar-editor__value">
            {Number(editState.zoom).toFixed(2).replace(/\.00$/, '.0')}x
          </span>
        </div>
        <input
          id="avatar-zoom-slider"
          type="range"
          min="1"
          max="4"
          step="0.05"
          value={editState.zoom}
          onChange={(e) => onChange({ zoom: Number(e.target.value) })}
          className="avatar-editor__range"
        />
      </div>

      <div className="avatar-editor__slider-group">
        <div className="avatar-editor__slider-head">
          <label htmlFor="avatar-rotate-slider" className="avatar-editor__label">
            Fine rotation
          </label>
          <span className="avatar-editor__value">{fineRotLabel}</span>
        </div>
        <input
          id="avatar-rotate-slider"
          type="range"
          min="-45"
          max="45"
          step="1"
          value={editState.fineRotation}
          onChange={(e) => onChange({ fineRotation: Number(e.target.value) })}
          className="avatar-editor__range"
        />
      </div>

      <div className="avatar-editor__divider" />

      <div className="avatar-editor__shape-section">
        <span className="avatar-editor__section-label">Avatar shape</span>

        <div
          className="avatar-editor__shape-presets"
          role="radiogroup"
          aria-label="Avatar shape presets"
        >
          {AVATAR_SHAPE_PRESETS.map((preset) => {
            const selected = activePreset?.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`avatar-editor__shape-btn ${
                  selected ? 'is-selected' : ''
                }`}
                onClick={() => onChange({ cornerRadius: preset.radius })}
              >
                <span
                  className="avatar-editor__shape-swatch"
                  style={{ borderRadius: `${preset.radius}%` }}
                  aria-hidden="true"
                />
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>

        <div className="avatar-editor__slider-group">
          <div className="avatar-editor__slider-head">
            <label
              htmlFor="avatar-radius-slider"
              className="avatar-editor__label"
            >
              Corner radius
            </label>
            <span className="avatar-editor__value">
              {editState.cornerRadius}%
            </span>
          </div>
          <input
            id="avatar-radius-slider"
            type="range"
            min="0"
            max="50"
            step="1"
            value={editState.cornerRadius}
            onChange={(e) =>
              onChange({ cornerRadius: Number(e.target.value) })
            }
            className="avatar-editor__range"
          />
        </div>
      </div>
    </div>
  );
}
