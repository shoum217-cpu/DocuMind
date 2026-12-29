export const APP_CONFIG = {
  name: 'DocuMind',
  tagline: 'Study Workspace',
  user: {
    name: 'Student',
    plan: 'Study Workspace',
  },
};

export const SETTINGS_STORAGE_KEY = 'documind_workspace_settings';

export const DEFAULT_SETTINGS = {
  // Profile
  displayName: 'Student',
  studyGoal: 'Exam preparation & concept revision',

  // Appearance
  theme: 'default', // 'dark' | 'light' | 'default'
  compactLists: false,
  reducedMotion: null, // null = follow OS preference (defaults to false if none); boolean = explicit user choice

  // Study Preferences
  language: 'English',
  explanationStyle: 'Simple', // 'Simple' | 'Detailed' | 'Academic'
  answerLength: 'Balanced', // 'Concise' | 'Balanced' | 'Detailed'
  learningApproach: 'Step-by-step explanations', // 'Examples' | 'Theory' | 'Step-by-step explanations'

  // Document Preferences
  defaultUploadBehaviour: 'Add to workspace',
  showFileMetadata: true,
  autoPinUploads: false,

  // AI Preferences (frontend placeholders only)
  aiResponseStyle: 'Structured study notes',

  // Accessibility
  fontSize: 'medium', // 'small' | 'medium' | 'large'

  // Keyboard Shortcuts & Zoom
  shortcutsEnabled: true,
  zoomPercent: 100,
};

export const PRIMARY_NAV_ITEMS = [
  { id: 'home', label: 'Home', path: '/', icon: 'home' },
  { id: 'documents', label: 'My Documents', path: '/documents', icon: 'documents' },
  { id: 'pinned', label: 'Pinned', path: '/pinned', icon: 'pinned' },
  { id: 'history', label: 'Chat History', path: '/history', icon: 'history' },
  { id: 'materials', label: 'Study Materials', path: '/materials', icon: 'materials' },
];

export const BOTTOM_NAV_ITEMS = [
  { id: 'settings', label: 'Settings', path: '/settings', icon: 'settings' },
];
