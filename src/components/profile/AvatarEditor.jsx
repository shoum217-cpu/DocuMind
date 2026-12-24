import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Loader2, RefreshCcw, X } from 'lucide-react';
import {
  clampNormalizedPan,
  createInitialEditState,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_AVATAR_EDIT_STATE,
  exportEditedAvatarBlobs,
  renderCropStageCanvas,
} from '../../utils/avatarImageProcessing';
import AvatarCropPanel from './AvatarCropPanel';
import AvatarFilterPanel from './AvatarFilterPanel';
import AvatarAdjustPanel from './AvatarAdjustPanel';
import AvatarPreview from './AvatarPreview';
import '../../styles/avatarEditor.css';

const TABS = [
  { id: 'crop', label: 'Crop' },
  { id: 'filter', label: 'Filter' },
  { id: 'adjust', label: 'Adjust' },
];

export default function AvatarEditor({
  isOpen,
  imageElement,
  initialEdits = null,
  defaultCornerRadius = 25,
  isNewUpload = false,
  isSaving = false,
  saveError = '',
  onSave,
  onCancel,
}) {
  const initialSnapshot = useMemo(
    () =>
      isNewUpload
        ? createInitialEditState(null, defaultCornerRadius)
        : createInitialEditState(initialEdits, defaultCornerRadius),
    [isNewUpload, initialEdits, defaultCornerRadius]
  );

  const [activeTab, setActiveTab] = useState('crop');
  const [editState, setEditState] = useState(initialSnapshot);
  const [isDragging, setIsDragging] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [localError, setLocalError] = useState('');

  const modalRef = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const cropSizeCssRef = useRef(300);
  const pointersRef = useRef(new Map());
  const pinchStartRef = useRef(null);
  const previousFocusRef = useRef(null);
  const editStateRef = useRef(editState);
  editStateRef.current = editState;

  // Re-initialize state whenever editor opens for a new source or reopened photo
  useEffect(() => {
    if (!isOpen) return;
    setEditState(initialSnapshot);
    setActiveTab('crop');
    setShowDiscardConfirm(false);
    setLocalError('');
  }, [isOpen, initialSnapshot]);

  // Body scroll lock + focus restore
  useEffect(() => {
    if (!isOpen) return undefined;
    previousFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const frame = requestAnimationFrame(() => {
      modalRef.current?.focus();
    });

    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = prevOverflow;
      if (
        previousFocusRef.current &&
        typeof previousFocusRef.current.focus === 'function'
      ) {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen]);

  const hasUnsavedChanges = useMemo(() => {
    if (isNewUpload) return true;
    return JSON.stringify(editState) !== JSON.stringify(initialSnapshot);
  }, [isNewUpload, editState, initialSnapshot]);

  const requestClose = useCallback(() => {
    if (isSaving) return;
    if (hasUnsavedChanges) {
      setShowDiscardConfirm(true);
      return;
    }
    onCancel();
  }, [isSaving, hasUnsavedChanges, onCancel]);

  // Escape key & focus trap inside modal
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
        } else {
          requestClose();
        }
        return;
      }

      if (event.key === 'Tab' && modalRef.current) {
        const focusables = Array.from(
          modalRef.current.querySelectorAll(
            'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showDiscardConfirm, requestClose]);

  const drawStage = useCallback(() => {
    if (!canvasRef.current || !imageElement) return;
    const result = renderCropStageCanvas(
      canvasRef.current,
      imageElement,
      editStateRef.current,
      { showGrid: isDragging }
    );
    if (result?.cropSizeCss) {
      cropSizeCssRef.current = result.cropSizeCss;
    }
  }, [imageElement, isDragging]);

  useEffect(() => {
    if (!isOpen || !imageElement) return undefined;
    const raf = requestAnimationFrame(drawStage);
    return () => cancelAnimationFrame(raf);
  }, [isOpen, imageElement, editState, isDragging, drawStage]);

  // Re-render crop stage on container resize
  useEffect(() => {
    if (!isOpen || !stageRef.current) return undefined;
    const observer = new ResizeObserver(() => {
      drawStage();
    });
    observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, [isOpen, drawStage]);

  const updateEditState = useCallback(
    (patchOrUpdater) => {
      setEditState((prev) => {
        const next =
          typeof patchOrUpdater === 'function'
            ? patchOrUpdater(prev)
            : { ...prev, ...patchOrUpdater };

        if (!imageElement) return next;
        const clamped = clampNormalizedPan(
          next.normPanX,
          next.normPanY,
          imageElement.naturalWidth,
          imageElement.naturalHeight,
          next
        );
        return {
          ...next,
          normPanX: clamped.normPanX,
          normPanY: clamped.normPanY,
        };
      });
    },
    [imageElement]
  );

  // Non-passive wheel listener for smooth zoom without page scroll
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!isOpen || !stageEl) return undefined;

    const handleWheel = (event) => {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.12 : -0.12;
      updateEditState((prev) => ({
        ...prev,
        zoom: Number(
          Math.min(4, Math.max(1, Number(prev.zoom) + delta)).toFixed(2)
        ),
      }));
    };

    stageEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => stageEl.removeEventListener('wheel', handleWheel);
  }, [isOpen, updateEditState]);

  const handlePointerDown = (event) => {
    if (isSaving || !imageElement) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size === 1) {
      setIsDragging(true);
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = {
        distance: Math.max(10, dist),
        zoom: editStateRef.current.zoom,
      };
    }
  };

  const handlePointerMove = (event) => {
    if (!pointersRef.current.has(event.pointerId) || !imageElement) return;
    const prevPoint = pointersRef.current.get(event.pointerId);
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size === 1) {
      const dx = event.clientX - prevPoint.x;
      const dy = event.clientY - prevPoint.y;
      const cropPx = Math.max(120, cropSizeCssRef.current);

      updateEditState((prev) => ({
        ...prev,
        normPanX: prev.normPanX + dx / cropPx,
        normPanY: prev.normPanY + dy / cropPx,
      }));
    } else if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / pinchStartRef.current.distance;
      const nextZoom = Math.min(
        4,
        Math.max(1, Number((pinchStartRef.current.zoom * ratio).toFixed(2)))
      );
      updateEditState({ zoom: nextZoom });
    }
  };

  const handlePointerEnd = (event) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      setIsDragging(false);
    }
  };

  const handleStageKeyDown = (event) => {
    if (isSaving) return;
    const step = event.shiftKey ? 0.08 : 0.025;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      updateEditState((prev) => ({ ...prev, normPanX: prev.normPanX - step }));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      updateEditState((prev) => ({ ...prev, normPanX: prev.normPanX + step }));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      updateEditState((prev) => ({ ...prev, normPanY: prev.normPanY - step }));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      updateEditState((prev) => ({ ...prev, normPanY: prev.normPanY + step }));
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      updateEditState((prev) => ({
        ...prev,
        zoom: Number(Math.min(4, prev.zoom + 0.1).toFixed(2)),
      }));
    } else if (event.key === '-') {
      event.preventDefault();
      updateEditState((prev) => ({
        ...prev,
        zoom: Number(Math.max(1, prev.zoom - 0.1).toFixed(2)),
      }));
    }
  };

  const handleResetCrop = () => {
    updateEditState({
      zoom: 1,
      normPanX: 0,
      normPanY: 0,
      rotate90: 0,
      fineRotation: 0,
      flipH: false,
      flipV: false,
    });
  };

  const handleResetAll = () => {
    setEditState({
      ...DEFAULT_AVATAR_EDIT_STATE,
      adjustments: { ...DEFAULT_ADJUSTMENTS },
    });
  };

  const handleSaveClick = async () => {
    if (isSaving || !imageElement) return;
    setLocalError('');
    try {
      const { avatarBlob, sourceBlob } = await exportEditedAvatarBlobs(
        imageElement,
        editState,
        { includeSourceBlob: isNewUpload }
      );
      await onSave({
        avatarBlob,
        sourceBlob,
        cornerRadius: editState.cornerRadius,
        edits: editState,
      });
    } catch (err) {
      setLocalError(
        err?.message || 'Unable to process this image. Please try again.'
      );
    }
  };

  if (!isOpen || !imageElement) return null;

  const displayedError = saveError || localError;

  return (
    <div
      className="avatar-editor__overlay"
      onClick={requestClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-editor-title"
    >
      <div
        ref={modalRef}
        className="avatar-editor__modal"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="avatar-editor__header">
          <h2 id="avatar-editor-title" className="avatar-editor__title">
            Edit profile picture
          </h2>
          <button
            type="button"
            className="avatar-editor__close"
            onClick={requestClose}
            disabled={isSaving}
            aria-label="Close editor"
          >
            <X size={18} />
          </button>
        </div>

        <div className="avatar-editor__main">
          <div className="avatar-editor__stage-col">
            <div
              ref={stageRef}
              className={`avatar-editor__stage ${
                isDragging ? 'is-dragging' : ''
              }`}
              tabIndex={0}
              role="application"
              aria-label="Interactive image cropper. Drag to reposition, scroll or pinch to zoom, or use arrow keys to adjust position and plus or minus keys to zoom."
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              onKeyDown={handleStageKeyDown}
            >
              <canvas ref={canvasRef} className="avatar-editor__canvas" />
            </div>

            <div className="avatar-editor__stage-hint">
              <span>Drag or arrow keys to move</span>
              <span>·</span>
              <span>Scroll or +/- to zoom ({Number(editState.zoom).toFixed(1)}x)</span>
            </div>
          </div>

          <div className="avatar-editor__controls-col">
            <div
              className="avatar-editor__tabs"
              role="tablist"
              aria-label="Editing categories"
            >
              {TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`avatar-tab-${tab.id}`}
                    aria-selected={isActive}
                    aria-controls={`avatar-tabpanel-${tab.id}`}
                    className={`avatar-editor__tab ${
                      isActive ? 'is-active' : ''
                    }`}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div
              className="avatar-editor__controls-scroll"
              role="tabpanel"
              id={`avatar-tabpanel-${activeTab}`}
              aria-labelledby={`avatar-tab-${activeTab}`}
            >
              {activeTab === 'crop' && (
                <AvatarCropPanel
                  editState={editState}
                  onChange={updateEditState}
                  onResetCrop={handleResetCrop}
                />
              )}

              {activeTab === 'filter' && (
                <AvatarFilterPanel
                  imageElement={imageElement}
                  editState={editState}
                  onChange={updateEditState}
                />
              )}

              {activeTab === 'adjust' && (
                <AvatarAdjustPanel
                  adjustments={editState.adjustments}
                  onChangeAdjustment={(key, value) =>
                    updateEditState((prev) => ({
                      ...prev,
                      adjustments: {
                        ...prev.adjustments,
                        [key]: value,
                      },
                    }))
                  }
                  onResetAdjustments={() =>
                    updateEditState({
                      adjustments: { ...DEFAULT_ADJUSTMENTS },
                    })
                  }
                />
              )}
            </div>

            <AvatarPreview imageElement={imageElement} editState={editState} />
          </div>
        </div>

        {displayedError && (
          <div className="avatar-editor__error" role="alert">
            <AlertCircle size={15} />
            <span>{displayedError}</span>
          </div>
        )}

        {showDiscardConfirm ? (
          <div className="avatar-editor__footer avatar-editor__footer--confirm">
            <span className="avatar-editor__discard-text">
              Discard unsaved changes to this photo?
            </span>
            <div className="avatar-editor__footer-right">
              <button
                type="button"
                className="avatar-editor__btn avatar-editor__btn--secondary"
                onClick={() => setShowDiscardConfirm(false)}
              >
                Keep editing
              </button>
              <button
                type="button"
                className="avatar-editor__btn avatar-editor__btn--danger"
                onClick={() => {
                  setShowDiscardConfirm(false);
                  onCancel();
                }}
              >
                Discard
              </button>
            </div>
          </div>
        ) : (
          <div className="avatar-editor__footer">
            <button
              type="button"
              className="avatar-editor__btn avatar-editor__btn--ghost"
              onClick={handleResetAll}
              disabled={isSaving}
            >
              <RefreshCcw size={14} />
              <span>Reset</span>
            </button>

            <div className="avatar-editor__footer-right">
              <button
                type="button"
                className="avatar-editor__btn avatar-editor__btn--secondary"
                onClick={requestClose}
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="avatar-editor__btn avatar-editor__btn--primary"
                onClick={handleSaveClick}
                disabled={isSaving}
              >
                {isSaving && (
                  <Loader2 size={15} className="avatar-editor__spin" />
                )}
                <span>{isSaving ? 'Saving...' : 'Save changes'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
