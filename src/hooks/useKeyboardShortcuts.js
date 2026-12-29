import { useEffect, useRef } from 'react';
import {
  isElectronEnvironment,
  isMacPlatform,
} from '../config/keyboardShortcuts';

function isEditableTarget(target) {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  return Boolean(target.isContentEditable);
}

function isInsidePdfViewer(target) {
  if (!target || !(target instanceof Element)) return false;
  return Boolean(target.closest('.doc-modal__pdf-viewer'));
}

export default function useKeyboardShortcuts({
  enabled = true,
  handlers = {},
}) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const isElectron = isElectronEnvironment();
    const isMac = isMacPlatform();

    const handleKeyDown = (event) => {
      // Never intercept IME composition input
      if (event.isComposing || event.keyCode === 229) {
        return;
      }

      const h = handlersRef.current;
      const primary = isMac ? event.metaKey : event.ctrlKey;
      const secondary = isMac ? event.ctrlKey : event.metaKey;
      const editable = isEditableTarget(event.target);
      const key = event.key;
      const lower = key.toLowerCase();
      const code = event.code;

      // Essential Escape fallback (individual dialogs/menus handle topmost close first)
      if (key === 'Escape' && !primary && !event.altKey && !event.shiftKey) {
        if (h.onEscape) {
          h.onEscape(event);
        }
        return;
      }

      // Electron fullscreen (F11)
      if (
        key === 'F11' &&
        isElectron &&
        enabled &&
        !primary &&
        !secondary &&
        !event.altKey &&
        !event.shiftKey
      ) {
        event.preventDefault();
        h.onToggleFullscreen?.();
        return;
      }

      if (!primary || secondary || event.altKey) {
        return;
      }

      // Application-wide zoom (Electron native webContents zoom)
      // Ctrl+0 stays available even when optional shortcuts are disabled (recovery control).
      if (isElectron) {
        if (
          !event.shiftKey &&
          (key === '0' || code === 'Digit0' || code === 'Numpad0')
        ) {
          event.preventDefault();
          h.onZoomReset?.();
          return;
        }

        if (
          key === '+' ||
          key === '=' ||
          code === 'Equal' ||
          code === 'NumpadAdd'
        ) {
          event.preventDefault();
          h.onZoomIn?.();
          return;
        }

        if (
          !event.shiftKey &&
          (key === '-' ||
            key === '_' ||
            code === 'Minus' ||
            code === 'NumpadSubtract')
        ) {
          event.preventDefault();
          h.onZoomOut?.();
          return;
        }
      }

      if (!enabled) {
        return;
      }

      // Ctrl + Shift shortcuts
      if (event.shiftKey) {
        if (lower === 'h') {
          event.preventDefault();
          h.onNavigateHome?.();
          return;
        }
        if (lower === 'd') {
          event.preventDefault();
          h.onNavigateDocuments?.();
          return;
        }
        if (lower === 'm') {
          event.preventDefault();
          h.onNavigateMaterials?.();
          return;
        }
        if (lower === 'y') {
          event.preventDefault();
          h.onNavigateHistory?.();
          return;
        }
        if (lower === 'o') {
          event.preventDefault();
          h.onFocusInput?.();
          return;
        }
        if (lower === 'c' && !editable) {
          event.preventDefault();
          h.onCopyLatest?.();
          return;
        }
        if (lower === 'r') {
          event.preventDefault();
          h.onRetryLatest?.();
          return;
        }
        if (lower === 'x') {
          event.preventDefault();
          h.onStopGeneration?.();
          return;
        }
        if (lower === 'l') {
          event.preventDefault();
          h.onOpenLibrary?.();
          return;
        }
        return;
      }

      // Ctrl shortcuts (no Shift)
      if (lower === 'b') {
        event.preventDefault();
        h.onToggleSidebar?.();
        return;
      }
      if (lower === 'k') {
        event.preventDefault();
        h.onOpenSearch?.();
        return;
      }
      if (key === ',' || code === 'Comma') {
        event.preventDefault();
        h.onOpenSettings?.();
        return;
      }
      if (key === '/' || code === 'Slash') {
        event.preventDefault();
        h.onOpenShortcuts?.();
        return;
      }
      if (lower === 'o') {
        event.preventDefault();
        h.onUploadPdf?.();
        return;
      }
      if (lower === 'n' && isElectron) {
        event.preventDefault();
        h.onNewChat?.();
        return;
      }
      if (key === 'End' && !editable) {
        event.preventDefault();
        h.onScrollLatest?.();
        return;
      }
      if (key === 'Home' && !editable) {
        event.preventDefault();
        h.onScrollFirst?.();
      }
    };

    const handleWheel = (event) => {
      if (!isElectron) return;
      const primary = isMac ? event.metaKey : event.ctrlKey;
      if (!primary || event.altKey) return;

      // Preserve PDF viewer zoom when user interacts inside the PDF container
      if (isInsidePdfViewer(event.target)) {
        return;
      }

      const h = handlersRef.current;
      if (event.deltaY < 0) {
        event.preventDefault();
        h.onZoomIn?.();
      } else if (event.deltaY > 0) {
        event.preventDefault();
        h.onZoomOut?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('wheel', handleWheel);
    };
  }, [enabled]);
}
