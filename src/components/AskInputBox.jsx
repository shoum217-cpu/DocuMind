import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Plus,
  ArrowUp,
  Image as ImageIcon,
  FileText,
  X,
  Paperclip,
  Check,
  Square,
} from 'lucide-react';
import './AskInputBox.css';

// Structured upload options so extra document formats (e.g. .docx, .txt, .md) can be added easily later.
const UPLOAD_OPTIONS = [
  {
    id: 'documents',
    label: 'Upload document',
    hint: 'PDF files',
    accept: '.pdf,application/pdf',
    kind: 'document',
    icon: FileText,
  },
  {
    id: 'images',
    label: 'Upload image',
    hint: 'PNG, JPG, JPEG, WEBP',
    accept: '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp',
    kind: 'image',
    icon: ImageIcon,
  },
];

const MAX_TEXTAREA_HEIGHT = 180;
const MAX_IMAGES_PER_MESSAGE = 4;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const SUPPORTED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const SUPPORTED_IMAGE_EXT = /\.(png|jpe?g|webp)$/i;

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AskInputBox({
  value,
  onChange,
  onSubmitPrompt,
  inputRef: externalRef,
  composerRef,
  isSubmitting = false,
  canStop = false,
  onStop,
  availableDocuments = [],
  selectedDocuments = [],
  onSelectExistingDocument,
  onRemoveSelectedDocument,
  onLocalAttachmentsChange,
  onPreviewImage,
  showLibraryInMenu = true,
}) {
  const [attachments, setAttachments] = useState([]);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [attachError, setAttachError] = useState('');

  const internalTextareaRef = useRef(null);
  const textareaRef = externalRef || internalTextareaRef;
  const menuContainerRef = useRef(null);
  const fileInputRefs = useRef({});
  const attachmentsRef = useRef([]);

  attachmentsRef.current = attachments;

  // Auto-expand textarea cleanly up to MAX_TEXTAREA_HEIGHT
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY =
      el.scrollHeight > MAX_TEXTAREA_HEIGHT ? 'auto' : 'hidden';
  }, [value, textareaRef]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!isMenuOpen) return undefined;

    const handleClickOutside = (event) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target)
      ) {
        setIsMenuOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isMenuOpen]);

  // Notify parent whenever local un-uploaded attachments change
  useEffect(() => {
    onLocalAttachmentsChange?.(attachments);
  }, [attachments, onLocalAttachmentsChange]);

  // Revoke any remaining object URLs on unmount
  useEffect(() => {
    return () => {
      attachmentsRef.current.forEach((item) => {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
  }, []);

  const clearLocalAttachments = () => {
    attachmentsRef.current.forEach((item) => {
      if (item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
    });
    setAttachments([]);
  };

  useImperativeHandle(composerRef, () => ({
    hasDocumentContext: () =>
      attachmentsRef.current.length > 0 || selectedDocuments.length > 0,
    submitPreset: (promptText, studyAction) => {
      if (isSubmitting) return;
      const currentAttachments = attachmentsRef.current.map(
        ({ id, name, size, kind, file }) => ({
          id,
          name,
          size,
          kind,
          file,
        })
      );

      onSubmitPrompt({
        text: promptText,
        attachments: currentAttachments,
        studyAction,
        onAccepted: () => {
          clearLocalAttachments();
          onChange('');
        },
      });
    },
    focus: () => {
      textareaRef.current?.focus();
    },
    openDocumentPicker: () => {
      handleOpenFilePicker('documents');
    },
    openLibraryMenu: () => {
      setIsMenuOpen(true);
    },
  }));

  const handleOpenFilePicker = (optionId) => {
    setIsMenuOpen(false);
    const input = fileInputRefs.current[optionId];
    if (input) {
      input.value = '';
      input.click();
    }
  };

  const addIncomingFiles = (fileList, forcedKind = null) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    setAttachError('');
    const currentImageCount = attachmentsRef.current.filter(
      (item) => item.kind === 'image'
    ).length;

    let addedImages = 0;
    const acceptedItems = [];
    let errorMessage = '';

    for (const file of incoming) {
      const isImage =
        forcedKind === 'image' ||
        file.type.startsWith('image/') ||
        SUPPORTED_IMAGE_EXT.test(file.name || '');

      if (isImage) {
        if (
          !SUPPORTED_IMAGE_TYPES.has(file.type) &&
          !SUPPORTED_IMAGE_EXT.test(file.name || '')
        ) {
          errorMessage = 'Unsupported image format. Use PNG, JPG, JPEG, or WEBP.';
          continue;
        }
        if (file.size > MAX_IMAGE_BYTES) {
          errorMessage = `"${file.name || 'Image'}" exceeds the 10 MB limit.`;
          continue;
        }
        if (currentImageCount + addedImages >= MAX_IMAGES_PER_MESSAGE) {
          errorMessage = `You can attach up to ${MAX_IMAGES_PER_MESSAGE} images per message.`;
          continue;
        }
        addedImages += 1;
        const safeName =
          file.name && file.name.trim()
            ? file.name
            : `screenshot-${Date.now()}-${addedImages}.png`;
        acceptedItems.push({
          id: `${safeName}-${file.size}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 7)}`,
          file,
          name: safeName,
          size: formatFileSize(file.size),
          kind: 'image',
          previewUrl: URL.createObjectURL(file),
        });
      } else {
        acceptedItems.push({
          id: `${file.name}-${file.size}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 7)}`,
          file,
          name: file.name,
          size: formatFileSize(file.size),
          kind: 'document',
          previewUrl: null,
        });
      }
    }

    if (errorMessage) {
      setAttachError(errorMessage);
    }

    if (acceptedItems.length > 0) {
      setAttachments((prev) => [...prev, ...acceptedItems]);
    }
  };

  const handleFileChange = (option, event) => {
    addIncomingFiles(event.target.files, option.kind);
  };

  const handlePaste = (event) => {
    const clipboardItems = Array.from(event.clipboardData?.items || []);
    const imageFiles = clipboardItems
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter(Boolean);

    if (imageFiles.length > 0) {
      event.preventDefault();
      addIncomingFiles(imageFiles, 'image');
    }
  };

  const handleDragOver = (event) => {
    if (event.dataTransfer?.types?.includes('Files')) {
      event.preventDefault();
      setIsDragActive(true);
    }
  };

  const handleDragLeave = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsDragActive(false);
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragActive(false);
    const droppedFiles = Array.from(event.dataTransfer?.files || []);
    if (droppedFiles.length > 0) {
      addIncomingFiles(droppedFiles);
    }
  };

  const handleRemoveAttachment = (id) => {
    setAttachments((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleToggleLibraryDocument = (docId) => {
    onSelectExistingDocument?.(docId);
    setIsMenuOpen(false);
  };

  const localDocCount = attachments.filter(
    (item) => item.kind !== 'image'
  ).length;
  const localImgCount = attachments.filter(
    (item) => item.kind === 'image'
  ).length;
  const activeDocumentCount = selectedDocuments.length + localDocCount;
  const dynamicPlaceholder =
    localImgCount > 0 && activeDocumentCount > 0
      ? 'Ask about your attachments...'
      : localImgCount === 1
        ? 'Ask anything about this image...'
        : localImgCount > 1
          ? 'Ask anything about these images...'
          : activeDocumentCount === 0
            ? 'Ask DocuMind anything...'
            : activeDocumentCount === 1
              ? 'Ask anything about this document...'
              : 'Ask anything about your documents...';

  const totalAttachedCount = selectedDocuments.length + attachments.length;
  const canSend =
    (value.trim().length > 0 || attachments.length > 0) && !isSubmitting;

  const handleSend = () => {
    if (!canSend) return;
    onSubmitPrompt({
      text: value.trim(),
      attachments: attachments.map(({ id, name, size, kind, file }) => ({
        id,
        name,
        size,
        kind,
        file,
      })),
      onAccepted: () => {
        clearLocalAttachments();
        onChange('');
      },
    });
  };

  const handleKeyDown = (event) => {
    if (event.nativeEvent?.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      className={`ask-box ${isDragActive ? 'is-drag-active' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {attachError && (
        <div className="ask-box__error" role="alert">
          <span>{attachError}</span>
          <button
            type="button"
            className="ask-box__error-dismiss"
            onClick={() => setAttachError('')}
            aria-label="Dismiss attachment error"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {totalAttachedCount > 0 && (
        <div className="ask-box__attachments" aria-label="Attached files">
          {selectedDocuments.map((doc) => (
            <div
              key={`selected-${doc.id}`}
              className="ask-box__attachment ask-box__attachment--doc"
            >
              <span className="ask-box__file-icon" aria-hidden="true">
                <FileText size={15} />
              </span>

              <div className="ask-box__file-info">
                <span className="ask-box__file-name" title={doc.name}>
                  {doc.name}
                </span>
                <span className="ask-box__file-size">
                  {doc.size || 'PDF'} · Library
                </span>
              </div>

              {onRemoveSelectedDocument && (
                <button
                  type="button"
                  className="ask-box__remove-btn"
                  onClick={() => onRemoveSelectedDocument(doc.id)}
                  aria-label={`Remove ${doc.name}`}
                  title={`Remove ${doc.name}`}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          ))}

          {attachments.map((item) => (
            <div
              key={item.id}
              className={`ask-box__attachment ${
                item.kind === 'image'
                  ? 'ask-box__attachment--image'
                  : 'ask-box__attachment--doc'
              }`}
            >
              {item.kind === 'image' && item.previewUrl ? (
                <button
                  type="button"
                  className="ask-box__thumb-btn"
                  onClick={() =>
                    onPreviewImage?.({ src: item.previewUrl, name: item.name })
                  }
                  aria-label={`Preview ${item.name}`}
                  title="Click to enlarge"
                >
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    className="ask-box__thumb"
                  />
                </button>
              ) : (
                <span className="ask-box__file-icon" aria-hidden="true">
                  <FileText size={15} />
                </span>
              )}

              <div className="ask-box__file-info">
                <span className="ask-box__file-name" title={item.name}>
                  {item.name}
                </span>
                <span className="ask-box__file-size">{item.size}</span>
              </div>

              <button
                type="button"
                className="ask-box__remove-btn"
                onClick={() => handleRemoveAttachment(item.id)}
                aria-label={`Remove ${item.name}`}
                title={`Remove ${item.name}`}
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="ask-box__input-wrap">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={dynamicPlaceholder}
          aria-label={dynamicPlaceholder}
          className="ask-box__textarea"
        />
      </div>

      <div className="ask-box__toolbar">
        <div className="ask-box__left-actions" ref={menuContainerRef}>
          <button
            type="button"
            className={`ask-box__plus-btn ${isMenuOpen ? 'is-open' : ''}`}
            onClick={() => setIsMenuOpen((open) => !open)}
            aria-label="Add study files"
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            title="Attach images or documents (Ctrl+O)"
          >
            <Plus size={18} />
          </button>

          {totalAttachedCount > 0 && (
            <span className="ask-box__attach-count">
              <Paperclip size={13} />
              {totalAttachedCount}{' '}
              {totalAttachedCount === 1 ? 'file' : 'files'}
            </span>
          )}

          {isMenuOpen && (
            <div
              className="ask-box__menu"
              role="menu"
              aria-label="Upload options"
            >
              {UPLOAD_OPTIONS.map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="menuitem"
                    className="ask-box__menu-item"
                    onClick={() => handleOpenFilePicker(option.id)}
                  >
                    <span className="ask-box__menu-icon">
                      <Icon size={16} />
                    </span>
                    <span className="ask-box__menu-text">
                      <span className="ask-box__menu-label">
                        {option.label}
                      </span>
                      <span className="ask-box__menu-hint">{option.hint}</span>
                    </span>
                  </button>
                );
              })}

              {showLibraryInMenu &&
                availableDocuments.length > 0 &&
                onSelectExistingDocument && (
                  <>
                    <div className="ask-box__menu-divider" />
                    <span className="ask-box__menu-section">
                      From My Documents
                    </span>
                    <div className="ask-box__menu-library">
                      {availableDocuments.map((doc) => {
                        const isSelected = selectedDocuments.some(
                          (item) => item.id === doc.id
                        );
                        return (
                          <button
                            key={doc.id}
                            type="button"
                            role="menuitem"
                            className={`ask-box__menu-doc ${
                              isSelected ? 'is-selected' : ''
                            }`}
                            onClick={() => handleToggleLibraryDocument(doc.id)}
                            title={doc.name}
                          >
                            <FileText size={14} className="ask-box__menu-doc-icon" />
                            <span className="ask-box__menu-doc-name">
                              {doc.name}
                            </span>
                            {isSelected && (
                              <Check size={13} className="ask-box__menu-doc-check" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
            </div>
          )}

          {UPLOAD_OPTIONS.map((option) => (
            <input
              key={option.id}
              ref={(el) => {
                fileInputRefs.current[option.id] = el;
              }}
              type="file"
              accept={option.accept}
              multiple
              className="ask-box__hidden-input"
              onChange={(e) => handleFileChange(option, e)}
              tabIndex={-1}
              aria-hidden="true"
            />
          ))}
        </div>

        <div className="ask-box__right-actions">
          <span className="ask-box__hint">
            {canStop ? 'Generating...' : 'Enter to send'}
          </span>
          {canStop && onStop ? (
            <button
              type="button"
              className="ask-box__stop-btn"
              onClick={onStop}
              aria-label="Stop generating"
              title="Stop generating (Ctrl+Shift+X)"
            >
              <Square size={12} fill="currentColor" strokeWidth={1.5} />
            </button>
          ) : (
            <button
              type="button"
              className="ask-box__send-btn"
              onClick={handleSend}
              disabled={!canSend}
              aria-label="Send study prompt"
              title="Send"
            >
              <ArrowUp size={17} strokeWidth={2.2} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
