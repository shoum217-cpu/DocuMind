import { useEffect, useRef } from 'react';
import {
  AVATAR_FILTERS,
  renderSquareAvatarPreview,
} from '../../utils/avatarImageProcessing';

function FilterThumbnail({ imageElement, filter, editState, selected, onSelect }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current || !imageElement) return;
    renderSquareAvatarPreview(
      canvasRef.current,
      imageElement,
      {
        ...editState,
        filterId: filter.id,
        filterIntensity:
          filter.id === editState.filterId ? editState.filterIntensity : 100,
        cornerRadius: 14,
      },
      56
    );
  }, [imageElement, filter.id, editState]);

  return (
    <button
      type="button"
      className={`avatar-editor__filter-card ${selected ? 'is-selected' : ''}`}
      onClick={() => onSelect(filter.id)}
      aria-pressed={selected}
    >
      <canvas
        ref={canvasRef}
        className="avatar-editor__filter-thumb"
        width={56}
        height={56}
      />
      <span className="avatar-editor__filter-name">{filter.label}</span>
    </button>
  );
}

export default function AvatarFilterPanel({
  imageElement,
  editState,
  onChange,
}) {
  const isOriginal = editState.filterId === 'original';

  return (
    <div className="avatar-editor__panel-section">
      <div className="avatar-editor__filter-grid">
        {AVATAR_FILTERS.map((filter) => (
          <FilterThumbnail
            key={filter.id}
            imageElement={imageElement}
            filter={filter}
            editState={editState}
            selected={editState.filterId === filter.id}
            onSelect={(filterId) => onChange({ filterId })}
          />
        ))}
      </div>

      <div className="avatar-editor__slider-group">
        <div className="avatar-editor__slider-head">
          <label
            htmlFor="avatar-filter-intensity"
            className="avatar-editor__label"
          >
            Filter intensity
          </label>
          <span className="avatar-editor__value">
            {isOriginal ? 'Off' : `${editState.filterIntensity}%`}
          </span>
        </div>
        <input
          id="avatar-filter-intensity"
          type="range"
          min="0"
          max="100"
          step="1"
          disabled={isOriginal}
          value={isOriginal ? 100 : editState.filterIntensity}
          onChange={(e) =>
            onChange({ filterIntensity: Number(e.target.value) })
          }
          className="avatar-editor__range"
        />
      </div>
    </div>
  );
}
