import { useEffect, useState } from 'react';
import { Minus, Plus, RotateCcw, X } from 'lucide-react';
import './ImagePreviewModal.css';

const MIN_PREVIEW_ZOOM = 0.5;
const MAX_PREVIEW_ZOOM = 4;
const ZOOM_STEP = 0.25;

export default function ImagePreviewModal({ image, onClose }) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setZoom(1);
  }, [image?.src]);

  useEffect(() => {
    if (!image) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [image, onClose]);

  if (!image || !image.src) return null;

  const zoomPercent = Math.round(zoom * 100);

  return (
    <div
      className="img-preview__overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview of ${image.name || 'image'}`}
      onClick={onClose}
    >
      <div
        className="img-preview__chrome"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="img-preview__toolbar">
          <span className="img-preview__name" title={image.name || 'Image'}>
            {image.name || 'Image preview'}
          </span>

          <div className="img-preview__controls">
            <button
              type="button"
              className="img-preview__btn"
              onClick={() =>
                setZoom((prev) =>
                  Math.max(MIN_PREVIEW_ZOOM, Number((prev - ZOOM_STEP).toFixed(2)))
                )
              }
              disabled={zoom <= MIN_PREVIEW_ZOOM}
              aria-label="Zoom out image"
              title="Zoom out"
            >
              <Minus size={15} />
            </button>
            <span className="img-preview__zoom">{zoomPercent}%</span>
            <button
              type="button"
              className="img-preview__btn"
              onClick={() =>
                setZoom((prev) =>
                  Math.min(MAX_PREVIEW_ZOOM, Number((prev + ZOOM_STEP).toFixed(2)))
                )
              }
              disabled={zoom >= MAX_PREVIEW_ZOOM}
              aria-label="Zoom in image"
              title="Zoom in"
            >
              <Plus size={15} />
            </button>
            <button
              type="button"
              className="img-preview__btn"
              onClick={() => setZoom(1)}
              disabled={zoom === 1}
              aria-label="Reset image zoom"
              title="Reset zoom"
            >
              <RotateCcw size={14} />
            </button>
            <span className="img-preview__divider" aria-hidden="true" />
            <button
              type="button"
              className="img-preview__btn img-preview__btn--close"
              onClick={onClose}
              aria-label="Close image preview"
              title="Close (Esc)"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="img-preview__viewport">
          <img
            src={image.src}
            alt={image.name || 'Enlarged preview'}
            className="img-preview__img"
            style={{
              width: `${zoomPercent}%`,
              maxWidth: zoom === 1 ? '100%' : 'none',
              maxHeight: zoom === 1 ? '100%' : 'none',
            }}
            draggable={false}
          />
        </div>
      </div>
    </div>
  );
}
