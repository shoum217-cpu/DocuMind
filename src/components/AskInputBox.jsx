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
    id: 'images',
    label: 'Upload Images',
    hint: 'PNG, JPG, JPEG',
    accept: '.png,.jpg,.jpeg,image/png,image/jpeg',
    kind: 'image',
    icon: ImageIcon,
  },
  {
    id: 'documents',
    label: 'Upload Documents',
    hint: 'PDF files',
    accept: '.pdf,application/pdf',
    kind: 'document',
    icon: FileText,
  },
];

const MAX_TEXTAREA_HEIGHT = 180;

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
  showLibraryInMenu = true,
}) {
  const [attachments, setAttachments] = useState([]);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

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
  }));

  const handleOpenFilePicker = (optionId) => {
    setIsMenuOpen(false);
    const input = fileInputRefs.current[optionId];
    if (input) {
      input.value = '';
      input.click();
    }
  };

  const handleFileChange = (option, event) => {
    const selectedFiles = Array.from(event.target.files || []);
    if (selectedFiles.length === 0) return;

    const nextItems = selectedFiles.map((file) => {
      const isImage =
        option.kind === 'image' || file.type.startsWith('image/');
      return {
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 7)}`,
        file,
        name: file.name,
        size: formatFileSize(file.size),
        kind: isImage ? 'image' : 'document',
        previewUrl: isImage ? URL.createObjectURL(file) : null,
      };
    });

    setAttachments((prev) => [...prev, ...nextItems]);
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
  const activeDocumentCount = selectedDocuments.length + localDocCount;
  const dynamicPlaceholder =
    activeDocumentCount === 0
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
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="ask-box">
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
                <img
                  src={item.previewUrl}
                  alt={item.name}
                  className="ask-box__thumb"
                />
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
            title="Attach images or documents"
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
              title="Stop generating"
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
