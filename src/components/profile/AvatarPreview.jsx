import { useEffect, useRef } from 'react';
import { renderSquareAvatarPreview } from '../../utils/avatarImageProcessing';

const PREVIEW_SIZES = [
  { size: 32, label: 'Header' },
  { size: 48, label: 'Menu' },
  { size: 80, label: 'Profile' },
];

function LivePreviewCanvas({ imageElement, editState, size, label }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current || !imageElement) return;
    renderSquareAvatarPreview(canvasRef.current, imageElement, editState, size);
  }, [imageElement, editState, size]);

  return (
    <div className="avatar-editor__preview-item">
      <div
        className="avatar-editor__preview-frame"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: `${editState.cornerRadius ?? 25}%`,
        }}
      >
        <canvas
          ref={canvasRef}
          style={{ width: `${size}px`, height: `${size}px` }}
          aria-hidden="true"
        />
      </div>
      <span className="avatar-editor__preview-caption">
        {label} ({size}px)
      </span>
    </div>
  );
}

export default function AvatarPreview({ imageElement, editState }) {
  return (
    <div className="avatar-editor__live-preview">
      <span className="avatar-editor__section-label">Live preview</span>
      <div className="avatar-editor__preview-row">
        {PREVIEW_SIZES.map((item) => (
          <LivePreviewCanvas
            key={item.size}
            imageElement={imageElement}
            editState={editState}
            size={item.size}
            label={item.label}
          />
        ))}
      </div>
    </div>
  );
}
