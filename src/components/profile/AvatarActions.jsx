import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Loader2,
  Pencil,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { fetchAvatarBlobUrl } from '../../services/avatarService';
import {
  loadImageElementFromUrl,
  loadValidatedImageFromFile,
} from '../../utils/avatarImageProcessing';
import AvatarEditor from './AvatarEditor';
import '../../styles/avatar.css';

export default function AvatarManager({
  isOpen,
  anchorRect = null,
  onClose,
  onAvatarUpdated,
}) {
  const { avatarMeta, updateAvatar, removeAvatar } = useAuth();
  const hasAvatar = Boolean(avatarMeta?.hasAvatar);

  const [actionError, setActionError] = useState('');
  const [isLoadingSource, setIsLoadingSource] = useState(false);

  // Editor session state
  const [editorSession, setEditorSession] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Remove confirmation dialog state
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');

  // Subtle toast notification
  const [toastMessage, setToastMessage] = useState('');

  const fileInputRef = useRef(null);
  const menuRef = useRef(null);
  const activeEditorUrlRef = useRef(null);

  const cleanupEditorObjectUrl = useCallback(() => {
    if (activeEditorUrlRef.current) {
      URL.revokeObjectURL(activeEditorUrlRef.current);
      activeEditorUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupEditorObjectUrl();
    };
  }, [cleanupEditorObjectUrl]);

  useEffect(() => {
    if (!toastMessage) return undefined;
    const timer = setTimeout(() => setToastMessage(''), 4200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!isOpen) {
      setActionError('');
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !editorSession && !showRemoveConfirm) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, editorSession, showRemoveConfirm, onClose]);

  const notifyToast = useCallback(
    (msg) => {
      setToastMessage(msg);
      onAvatarUpdated?.(msg);
    },
    [onAvatarUpdated]
  );

  const handleOpenFilePicker = () => {
    setActionError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileSelected = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setActionError('');
    setIsLoadingSource(true);
    try {
      const { img, objectUrl } = await loadValidatedImageFromFile(file);
      cleanupEditorObjectUrl();
      activeEditorUrlRef.current = objectUrl;
      onClose();
      setSaveError('');
      setEditorSession({
        imageElement: img,
        isNewUpload: true,
        initialEdits: null,
      });
    } catch (error) {
      setActionError(
        error?.message || 'Unable to load the selected image file.'
      );
    } finally {
      setIsLoadingSource(false);
    }
  };

  const handleEditExistingPhoto = async () => {
    if (!hasAvatar || isLoadingSource) return;
    setActionError('');
    setIsLoadingSource(true);
    try {
      const sourceUrl = await fetchAvatarBlobUrl('source');
      if (!sourceUrl) {
        throw new Error('Could not find your saved profile image.');
      }

      const img = await loadImageElementFromUrl(sourceUrl);
      cleanupEditorObjectUrl();
      activeEditorUrlRef.current = sourceUrl;
      onClose();
      setSaveError('');
      setEditorSession({
        imageElement: img,
        isNewUpload: false,
        initialEdits: avatarMeta?.edits || null,
      });
    } catch (error) {
      setActionError(
        error?.message || 'Unable to open your current profile picture for editing.'
      );
    } finally {
      setIsLoadingSource(false);
    }
  };

  const handleCloseEditor = () => {
    cleanupEditorObjectUrl();
    setEditorSession(null);
    setSaveError('');
  };

  const handleSaveEditor = async ({
    avatarBlob,
    sourceBlob,
    cornerRadius,
    edits,
  }) => {
    if (isSaving) return;
    setIsSaving(true);
    setSaveError('');
    try {
      await updateAvatar({
        avatarBlob,
        sourceBlob,
        cornerRadius,
        edits,
      });
      handleCloseEditor();
      notifyToast('Profile picture updated successfully.');
    } catch (error) {
      setSaveError(
        error?.message || 'Failed to update profile picture. Please try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (isRemoving) return;
    setIsRemoving(true);
    setRemoveError('');
    try {
      await removeAvatar();
      setShowRemoveConfirm(false);
      onClose();
      notifyToast('Profile picture removed.');
    } catch (error) {
      setRemoveError(
        error?.message || 'Failed to remove profile picture. Please try again.'
      );
    } finally {
      setIsRemoving(false);
    }
  };

  const canFloatNearAnchor =
    Boolean(anchorRect) &&
    typeof window !== 'undefined' &&
    window.innerWidth > 640;

  const floatingStyle = canFloatNearAnchor
    ? {
        top: `${Math.min(
          window.innerHeight - 280,
          Math.max(12, anchorRect.bottom + 8)
        )}px`,
        left: `${Math.min(
          window.innerWidth - 284,
          Math.max(12, anchorRect.left)
        )}px`,
      }
    : undefined;

  const menuContent = (
    <div
      ref={menuRef}
      className={`avatar-actions__menu ${
        canFloatNearAnchor ? 'avatar-actions__menu--floating' : ''
      }`}
      style={floatingStyle}
      role="dialog"
      aria-modal={!canFloatNearAnchor}
      aria-label="Profile picture options"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="avatar-actions__head">
        <span className="avatar-actions__title">Profile picture</span>
        <button
          type="button"
          className="avatar-actions__close"
          onClick={onClose}
          aria-label="Close profile picture menu"
        >
          <X size={15} />
        </button>
      </div>

      {actionError && (
        <div className="avatar-actions__error" role="alert">
          {actionError}
        </div>
      )}

      {hasAvatar ? (
        <>
          <div className="avatar-actions__tiles">
            <button
              type="button"
              className="avatar-actions__tile"
              onClick={handleEditExistingPhoto}
              disabled={isLoadingSource}
            >
              {isLoadingSource ? (
                <Loader2 size={18} className="avatar-editor__spin" />
              ) : (
                <Pencil size={18} />
              )}
              <span>Edit photo</span>
            </button>

            <button
              type="button"
              className="avatar-actions__tile"
              onClick={handleOpenFilePicker}
              disabled={isLoadingSource}
            >
              <Camera size={18} />
              <span>Update photo</span>
            </button>
          </div>

          <div className="avatar-actions__list">
            <button
              type="button"
              className="avatar-actions__item avatar-actions__item--danger"
              onClick={() => {
                setActionError('');
                setRemoveError('');
                onClose();
                setShowRemoveConfirm(true);
              }}
              disabled={isLoadingSource}
            >
              <Trash2 size={15} />
              <span>Remove photo</span>
            </button>

            <button
              type="button"
              className="avatar-actions__item avatar-actions__item--muted"
              onClick={onClose}
              disabled={isLoadingSource}
            >
              <X size={15} />
              <span>Cancel</span>
            </button>
          </div>
        </>
      ) : (
        <div className="avatar-actions__list">
          <button
            type="button"
            className="avatar-actions__item"
            onClick={handleOpenFilePicker}
            disabled={isLoadingSource}
          >
            {isLoadingSource ? (
              <Loader2 size={15} className="avatar-editor__spin" />
            ) : (
              <Upload size={15} />
            )}
            <span>Upload photo</span>
          </button>

          <button
            type="button"
            className="avatar-actions__item avatar-actions__item--muted"
            onClick={onClose}
            disabled={isLoadingSource}
          >
            <X size={15} />
            <span>Cancel</span>
          </button>
        </div>
      )}

      <p className="avatar-actions__hint">JPG, PNG, or WEBP up to 10 MB.</p>
    </div>
  );

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={handleFileSelected}
        hidden
        aria-hidden="true"
        tabIndex={-1}
      />

      {isOpen &&
        (canFloatNearAnchor ? (
          <div className="avatar-actions__anchor-backdrop" onClick={onClose}>
            {menuContent}
          </div>
        ) : (
          <div className="avatar-actions__backdrop" onClick={onClose}>
            {menuContent}
          </div>
        ))}

      <AvatarEditor
        isOpen={Boolean(editorSession)}
        imageElement={editorSession?.imageElement || null}
        initialEdits={editorSession?.initialEdits || null}
        defaultCornerRadius={avatarMeta?.cornerRadius ?? 25}
        isNewUpload={Boolean(editorSession?.isNewUpload)}
        isSaving={isSaving}
        saveError={saveError}
        onSave={handleSaveEditor}
        onCancel={handleCloseEditor}
      />

      {showRemoveConfirm && (
        <div
          className="avatar-confirm__overlay"
          onClick={() => !isRemoving && setShowRemoveConfirm(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-avatar-title"
        >
          <div
            className="avatar-confirm__dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="avatar-confirm__head">
              <span className="avatar-confirm__icon" aria-hidden="true">
                <AlertTriangle size={18} />
              </span>
              <div>
                <h3 id="remove-avatar-title" className="avatar-confirm__title">
                  Remove profile picture?
                </h3>
                <p className="avatar-confirm__desc">
                  Your profile picture will be removed and replaced with your
                  initials.
                </p>
              </div>
            </div>

            {removeError && (
              <div className="avatar-actions__error" role="alert">
                {removeError}
              </div>
            )}

            <div className="avatar-confirm__actions">
              <button
                type="button"
                className="avatar-editor__btn avatar-editor__btn--secondary"
                onClick={() => setShowRemoveConfirm(false)}
                disabled={isRemoving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="avatar-editor__btn avatar-editor__btn--danger"
                onClick={handleConfirmRemove}
                disabled={isRemoving}
              >
                {isRemoving && (
                  <Loader2 size={14} className="avatar-editor__spin" />
                )}
                <span>{isRemoving ? 'Removing...' : 'Remove photo'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMessage && (
        <div className="avatar-toast" role="status" aria-live="polite">
          <Check size={16} />
          <span>{toastMessage}</span>
          <button
            type="button"
            className="avatar-toast__close"
            onClick={() => setToastMessage('')}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </>
  );
}
