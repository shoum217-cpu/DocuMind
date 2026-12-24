import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  MoreHorizontal,
  RotateCcw,
} from 'lucide-react';
import './MessageActions.css';

export function getCleanResponseText(rawContent) {
  return String(rawContent || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<thinking>[\s\S]*?<\/thinking>/gi, '')
    .replace(/^\s*\n/, '');
}

export function getMessageVersionInfo(message) {
  if (
    Array.isArray(message?.versions) &&
    message.versions.length > 0
  ) {
    const rawIndex = Number(message.activeVersionIndex);
    const activeIndex = Number.isInteger(rawIndex)
      ? Math.min(message.versions.length - 1, Math.max(0, rawIndex))
      : message.versions.length - 1;
    return {
      versions: message.versions,
      activeIndex,
      total: message.versions.length,
      displayedContent: message.versions[activeIndex] ?? message.content ?? '',
    };
  }

  return {
    versions: null,
    activeIndex: 0,
    total: 1,
    displayedContent: message?.content ?? '',
  };
}

export default function MessageActions({
  message,
  onRetry,
  onVersionChange,
  isRegenerating = false,
  isBusy = false,
  isMenuOpen = false,
  onToggleMenu,
  onCloseMenu,
}) {
  const [copyStatus, setCopyStatus] = useState('idle'); // 'idle' | 'copied' | 'error'
  const [menuPlacement, setMenuPlacement] = useState({
    openUp: false,
    alignRight: false,
  });

  const copyTimerRef = useRef(null);
  const menuWrapRef = useRef(null);
  const moreBtnRef = useRef(null);
  const retryItemRef = useRef(null);

  const { activeIndex, total, displayedContent } = getMessageVersionInfo(message);
  const cleanText = getCleanResponseText(displayedContent);
  const hasMultipleVersions = total > 1;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Reset copy feedback if the displayed version changes
  useEffect(() => {
    setCopyStatus('idle');
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, [activeIndex, message?.id]);

  // Measure available space before paint to avoid viewport or thread clipping
  useLayoutEffect(() => {
    if (!isMenuOpen || !moreBtnRef.current) return;

    const btnRect = moreBtnRef.current.getBoundingClientRect();
    const threadEl = moreBtnRef.current.closest('.home__thread');
    const containerBottom = threadEl
      ? Math.min(
          window.innerHeight,
          threadEl.getBoundingClientRect().bottom
        )
      : window.innerHeight;

    const spaceBelow = containerBottom - btnRect.bottom;
    const spaceRight = window.innerWidth - btnRect.left;

    setMenuPlacement({
      openUp: spaceBelow < 76 && btnRect.top > 90,
      alignRight: spaceRight < 160,
    });
  }, [isMenuOpen]);

  // Close dropdown on outside click or Escape, restoring focus on Escape
  useEffect(() => {
    if (!isMenuOpen) return undefined;

    const handlePointerDown = (event) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target)) {
        onCloseMenu?.();
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseMenu?.();
        moreBtnRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen, onCloseMenu]);

  // Focus Retry menuitem when opening menu
  useEffect(() => {
    if (!isMenuOpen) return undefined;
    const frame = requestAnimationFrame(() => {
      retryItemRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [isMenuOpen]);

  const handleCopyClick = async () => {
    if (!cleanText.trim()) return;

    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }

    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(cleanText);
      setCopyStatus('copied');
      copyTimerRef.current = setTimeout(() => {
        setCopyStatus('idle');
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setCopyStatus('error');
      copyTimerRef.current = setTimeout(() => {
        setCopyStatus('idle');
        copyTimerRef.current = null;
      }, 2000);
    }
  };

  const handleRetryClick = () => {
    onCloseMenu?.();
    if (isBusy || isRegenerating) return;
    onRetry?.(message.id);
  };

  const copyTooltip =
    copyStatus === 'copied'
      ? 'Copied!'
      : copyStatus === 'error'
        ? 'Copy failed'
        : 'Copy response';

  return (
    <div className="msg-actions-wrap">
      <div className="msg-actions" role="group" aria-label="Response actions">
        {/* Copy action */}
        <div
          className={`msg-action__item ${
            copyStatus === 'copied' ? 'is-copied' : ''
          } ${copyStatus === 'error' ? 'is-copy-error' : ''}`}
        >
          <button
            type="button"
            className="msg-action__btn"
            onClick={handleCopyClick}
            aria-label={
              copyStatus === 'copied'
                ? 'Copied to clipboard'
                : 'Copy response'
            }
          >
            {copyStatus === 'copied' ? (
              <Check size={16} strokeWidth={2} />
            ) : (
              <Copy size={16} strokeWidth={1.85} />
            )}
          </button>
          <span className="msg-action__tooltip" role="tooltip">
            {copyTooltip}
          </span>
        </div>

        {/* More options (horizontal three dots) */}
        <div
          ref={menuWrapRef}
          className={`msg-action__item msg-action__more-wrap ${
            isMenuOpen ? 'is-menu-open' : ''
          }`}
        >
          <button
            ref={moreBtnRef}
            type="button"
            className={`msg-action__btn ${isMenuOpen ? 'is-open' : ''}`}
            onClick={() => onToggleMenu?.(message.id)}
            aria-label="More options"
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            disabled={isBusy || isRegenerating}
          >
            <MoreHorizontal size={16} strokeWidth={1.85} />
          </button>
          <span className="msg-action__tooltip" role="tooltip">
            More options
          </span>

          {isMenuOpen && (
            <div
              className={`msg-action__dropdown ${
                menuPlacement.openUp ? 'is-up' : ''
              } ${menuPlacement.alignRight ? 'is-right' : ''}`}
              role="menu"
              aria-label="Message options"
            >
              <button
                ref={retryItemRef}
                type="button"
                role="menuitem"
                className="msg-action__dropdown-item"
                onClick={handleRetryClick}
                disabled={isBusy || isRegenerating}
                aria-label="Retry"
              >
                <RotateCcw size={14} strokeWidth={1.85} />
                <span>Retry</span>
              </button>
            </div>
          )}
        </div>

        {/* Version switcher when >= 2 versions exist */}
        {hasMultipleVersions && (
          <div
            className="msg-action__versions"
            aria-label={`Response version ${activeIndex + 1} of ${total}`}
          >
            <button
              type="button"
              className="msg-action__ver-btn"
              onClick={() => onVersionChange?.(message.id, activeIndex - 1)}
              disabled={isRegenerating || isBusy || activeIndex <= 0}
              aria-label="Previous response version"
              title="Previous version"
            >
              <ChevronLeft size={14} strokeWidth={2} />
            </button>
            <span className="msg-action__ver-count">
              {activeIndex + 1} / {total}
            </span>
            <button
              type="button"
              className="msg-action__ver-btn"
              onClick={() => onVersionChange?.(message.id, activeIndex + 1)}
              disabled={isRegenerating || isBusy || activeIndex >= total - 1}
              aria-label="Next response version"
              title="Next version"
            >
              <ChevronRight size={14} strokeWidth={2} />
            </button>
          </div>
        )}

        {/* Inline regenerating status */}
        {isRegenerating && (
          <span
            className="msg-action__regenerating"
            role="status"
            aria-live="polite"
          >
            <span className="chat-thinking__dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span>Regenerating...</span>
          </span>
        )}
      </div>

      {message.regenerationError && !isRegenerating && (
        <div className="msg-action__error" role="alert">
          <AlertCircle size={13} />
          <span>{message.regenerationError}</span>
        </div>
      )}
    </div>
  );
}
