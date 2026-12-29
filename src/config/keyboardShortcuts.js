export const ZOOM_LEVELS = [67, 75, 80, 90, 100, 110, 125, 150, 175, 200];
export const DEFAULT_ZOOM_PERCENT = 100;

export function isElectronEnvironment() {
  return Boolean(
    typeof window !== 'undefined' && window.documindDesktop?.isElectron
  );
}

export function isMacPlatform() {
  if (typeof window === 'undefined') return false;
  const platform =
    window.documindDesktop?.platform || navigator.platform || '';
  return /mac/i.test(platform);
}

export function normalizeZoomPercent(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_ZOOM_PERCENT;
  const clamped = Math.min(
    ZOOM_LEVELS[ZOOM_LEVELS.length - 1],
    Math.max(ZOOM_LEVELS[0], num)
  );
  // Snap to nearest supported zoom level
  let nearest = ZOOM_LEVELS[0];
  let bestDiff = Math.abs(clamped - nearest);
  for (const level of ZOOM_LEVELS) {
    const diff = Math.abs(clamped - level);
    if (diff < bestDiff) {
      bestDiff = diff;
      nearest = level;
    }
  }
  return nearest;
}

export function getNextZoomLevel(currentPercent) {
  const normalized = normalizeZoomPercent(currentPercent);
  const idx = ZOOM_LEVELS.indexOf(normalized);
  if (idx < 0 || idx >= ZOOM_LEVELS.length - 1) return normalized;
  return ZOOM_LEVELS[idx + 1];
}

export function getPrevZoomLevel(currentPercent) {
  const normalized = normalizeZoomPercent(currentPercent);
  const idx = ZOOM_LEVELS.indexOf(normalized);
  if (idx <= 0) return normalized;
  return ZOOM_LEVELS[idx - 1];
}

export const SHORTCUT_CATEGORIES = [
  'General',
  'Navigation',
  'Chat and AI',
  'Documents',
  'Display and Zoom',
];

export const KEYBOARD_SHORTCUTS = [
  // General
  {
    id: 'new-chat',
    label: 'New chat',
    description: 'Start a fresh conversation.',
    category: 'General',
    keys: ['Ctrl', 'N'],
    macKeys: ['Cmd', 'N'],
    electronOnly: true,
    allowInEditable: true,
    essential: false,
  },
  {
    id: 'search-chats',
    label: 'Search conversations',
    description: 'Find and open a saved conversation.',
    category: 'General',
    keys: ['Ctrl', 'K'],
    macKeys: ['Cmd', 'K'],
    allowInEditable: true,
    essential: false,
  },
  {
    id: 'toggle-sidebar',
    label: 'Toggle sidebar',
    description: 'Collapse or expand the left navigation sidebar.',
    category: 'General',
    keys: ['Ctrl', 'B'],
    macKeys: ['Cmd', 'B'],
    allowInEditable: true,
    essential: false,
  },
  {
    id: 'open-settings',
    label: 'Open Settings',
    description: 'Go to workspace settings.',
    category: 'General',
    keys: ['Ctrl', ','],
    macKeys: ['Cmd', ','],
    allowInEditable: true,
    essential: false,
  },
  {
    id: 'open-shortcuts',
    label: 'Keyboard Shortcuts',
    description: 'Open Settings directly on Keyboard Shortcuts.',
    category: 'General',
    keys: ['Ctrl', '/'],
    macKeys: ['Cmd', '/'],
    allowInEditable: true,
    essential: false,
  },
  {
    id: 'close-overlay',
    label: 'Close active overlay',
    description: 'Dismiss the topmost modal, menu, or dialog.',
    category: 'General',
    keys: ['Esc'],
    macKeys: ['Esc'],
    allowInEditable: true,
    essential: true,
  },

  // Navigation
  {
    id: 'nav-home',
    label: 'Go to Home',
    description: 'Navigate to the main study workspace.',
    category: 'Navigation',
    keys: ['Ctrl', 'Shift', 'H'],
    macKeys: ['Cmd', 'Shift', 'H'],
    allowInEditable: true,
    essential: false,
  },
  {
    id: 'nav-documents',
    label: 'Open My Documents',
    description: 'Browse uploaded PDFs and study files.',
    category: 'Navigation',
    keys: ['Ctrl', 'Shift', 'D'],
    macKeys: ['Cmd', 'Shift', 'D'],
    allowInEditable: true,
    essential: false,
  },
  {
    id: 'nav-materials',
    label: 'Open Study Materials',
    description: 'View saved summaries, quizzes, and flashcards.',
    category: 'Navigation',
    keys: ['Ctrl', 'Shift', 'M'],
    macKeys: ['Cmd', 'Shift', 'M'],
    allowInEditable: true,
    essential: false,
  },
  {
    id: 'nav-history',
    label: 'Open Chat History',
    description: 'View all past conversations.',
    category: 'Navigation',
    keys: ['Ctrl', 'Shift', 'Y'],
    macKeys: ['Cmd', 'Shift', 'Y'],
    allowInEditable: true,
    essential: false,
  },

  // Chat and AI
  {
    id: 'send-message',
    label: 'Send message',
    description: 'Submit the current prompt.',
    category: 'Chat and AI',
    keys: ['Enter'],
    macKeys: ['Enter'],
    allowInEditable: true,
    essential: true,
    displayOnly: true,
  },
  {
    id: 'new-line',
    label: 'Insert new line',
    description: 'Add a line break inside the message input.',
    category: 'Chat and AI',
    keys: ['Shift', 'Enter'],
    macKeys: ['Shift', 'Enter'],
    allowInEditable: true,
    essential: true,
    displayOnly: true,
  },
  {
    id: 'focus-input',
    label: 'Focus chat input',
    description: 'Move keyboard focus to the message composer.',
    category: 'Chat and AI',
    keys: ['Ctrl', 'Shift', 'O'],
    macKeys: ['Cmd', 'Shift', 'O'],
    allowInEditable: true,
    essential: false,
  },
  {
    id: 'copy-latest',
    label: 'Copy latest AI response',
    description: 'Copy the most recent completed assistant answer.',
    category: 'Chat and AI',
    keys: ['Ctrl', 'Shift', 'C'],
    macKeys: ['Cmd', 'Shift', 'C'],
    allowInEditable: false,
    essential: false,
  },
  {
    id: 'retry-latest',
    label: 'Regenerate latest response',
    description: 'Retry the most recent eligible assistant answer.',
    category: 'Chat and AI',
    keys: ['Ctrl', 'Shift', 'R'],
    macKeys: ['Cmd', 'Shift', 'R'],
    allowInEditable: true,
    essential: false,
  },
  {
    id: 'stop-generation',
    label: 'Stop generating',
    description: 'Cancel the active AI response stream.',
    category: 'Chat and AI',
    keys: ['Ctrl', 'Shift', 'X'],
    macKeys: ['Cmd', 'Shift', 'X'],
    allowInEditable: true,
    essential: false,
  },
  {
    id: 'scroll-latest',
    label: 'Scroll to latest message',
    description: 'Jump to the bottom of the conversation.',
    category: 'Chat and AI',
    keys: ['Ctrl', 'End'],
    macKeys: ['Cmd', 'End'],
    allowInEditable: false,
    essential: false,
  },
  {
    id: 'scroll-first',
    label: 'Scroll to first message',
    description: 'Jump to the top of the conversation.',
    category: 'Chat and AI',
    keys: ['Ctrl', 'Home'],
    macKeys: ['Cmd', 'Home'],
    allowInEditable: false,
    essential: false,
  },

  // Documents
  {
    id: 'upload-pdf',
    label: 'Upload PDF',
    description: 'Open the local PDF file picker.',
    category: 'Documents',
    keys: ['Ctrl', 'O'],
    macKeys: ['Cmd', 'O'],
    allowInEditable: true,
    essential: false,
  },
  {
    id: 'open-library',
    label: 'Open document library',
    description: 'Select an uploaded document for chat.',
    category: 'Documents',
    keys: ['Ctrl', 'Shift', 'L'],
    macKeys: ['Cmd', 'Shift', 'L'],
    allowInEditable: true,
    essential: false,
  },

  // Display and Zoom
  {
    id: 'zoom-in',
    label: 'Zoom in',
    description: 'Increase interface zoom level.',
    category: 'Display and Zoom',
    keys: ['Ctrl', '+'],
    macKeys: ['Cmd', '+'],
    electronOnly: true,
    allowInEditable: true,
    essential: true,
  },
  {
    id: 'zoom-out',
    label: 'Zoom out',
    description: 'Decrease interface zoom level.',
    category: 'Display and Zoom',
    keys: ['Ctrl', '−'],
    macKeys: ['Cmd', '−'],
    electronOnly: true,
    allowInEditable: true,
    essential: true,
  },
  {
    id: 'zoom-reset',
    label: 'Reset zoom',
    description: 'Restore zoom level to 100%.',
    category: 'Display and Zoom',
    keys: ['Ctrl', '0'],
    macKeys: ['Cmd', '0'],
    electronOnly: true,
    allowInEditable: true,
    essential: true,
  },
  {
    id: 'toggle-fullscreen',
    label: 'Toggle fullscreen',
    description: 'Enter or exit desktop fullscreen mode.',
    category: 'Display and Zoom',
    keys: ['F11'],
    macKeys: ['F11'],
    electronOnly: true,
    allowInEditable: true,
    essential: false,
  },
];

export function getShortcutKeys(shortcut, isMac = isMacPlatform()) {
  return isMac && Array.isArray(shortcut.macKeys)
    ? shortcut.macKeys
    : shortcut.keys;
}

export function getVisibleShortcuts(isElectron = isElectronEnvironment()) {
  return KEYBOARD_SHORTCUTS.filter(
    (item) => !item.electronOnly || isElectron
  );
}

export function formatShortcutLabel(shortcutId) {
  const found = KEYBOARD_SHORTCUTS.find((s) => s.id === shortcutId);
  if (!found) return '';
  return getShortcutKeys(found).join('+');
}
