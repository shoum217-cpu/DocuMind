import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  User,
  Palette,
  BookOpen,
  FileText,
  Cpu,
  Shield,
  Eye,
  Sun,
  Moon,
  Monitor,
  Trash2,
  AlertTriangle,
  Check,
  Camera,
  Keyboard,
  HardDriveDownload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isElectronEnvironment } from '../config/keyboardShortcuts';
import Avatar from '../components/profile/Avatar';
import KeyboardShortcuts from '../components/settings/KeyboardShortcuts';
import SystemModels from '../components/settings/SystemModels';
import './SettingsPage.css';

const BASE_SETTINGS_CATEGORIES = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'study', label: 'Study Preferences', icon: BookOpen },
  { id: 'documents', label: 'Document Preferences', icon: FileText },
  { id: 'ai', label: 'AI Preferences', icon: Cpu },
  { id: 'privacy', label: 'Privacy & Data', icon: Shield },
  { id: 'accessibility', label: 'Accessibility', icon: Eye },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: Keyboard },
];

const SETTINGS_CATEGORIES = isElectronEnvironment()
  ? [
      ...BASE_SETTINGS_CATEGORIES,
      { id: 'system-models', label: 'System & AI Models', icon: HardDriveDownload },
    ]
  : BASE_SETTINGS_CATEGORIES;

const THEME_OPTIONS = [
  {
    id: 'dark',
    label: 'Dark',
    description: 'Near-black canvas with charcoal surfaces.',
    icon: Moon,
  },
  {
    id: 'light',
    label: 'Light',
    description: 'Clean white canvas with subtle grey surfaces.',
    icon: Sun,
  },
  {
    id: 'default',
    label: 'Default',
    description: 'Follows your operating system appearance.',
    icon: Monitor,
  },
];

function SettingsSwitch({ id, checked, onChange, label }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`settings__switch ${checked ? 'is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="settings__switch-thumb" />
    </button>
  );
}

export default function SettingsPage({
  settings,
  resolvedTheme,
  resolvedReducedMotion,
  documentsCount,
  chatsCount,
  onUpdateSettings,
  onClearChats,
  onClearDocuments,
  onOpenAvatarManager,
  zoomPercent = 100,
  onZoomIn,
  onZoomOut,
  onZoomReset,
}) {
  const { user, avatarMeta } = useAuth();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const [activeCategory, setActiveCategory] = useState('profile');
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileDraft, setProfileDraft] = useState({
    displayName: settings.displayName,
    studyGoal: settings.studyGoal,
  });
  const [confirmAction, setConfirmAction] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const requestedSection =
      location.state?.category || searchParams.get('section');
    if (
      requestedSection &&
      SETTINGS_CATEGORIES.some((cat) => cat.id === requestedSection)
    ) {
      setActiveCategory(requestedSection);
    }
  }, [location.state?.category, location.state?.focusKey, searchParams]);

  const handleStartEditProfile = () => {
    setProfileDraft({
      displayName: settings.displayName,
      studyGoal: settings.studyGoal,
    });
    setIsEditingProfile(true);
  };

  const handleSaveProfile = (event) => {
    event.preventDefault();
    onUpdateSettings({
      displayName: profileDraft.displayName.trim() || 'Student',
      studyGoal: profileDraft.studyGoal.trim() || 'Exam preparation',
    });
    setIsEditingProfile(false);
    setStatusMessage('Profile preferences saved locally.');
  };

  const handleConfirmDataAction = () => {
    if (confirmAction === 'chats') {
      onClearChats();
      setStatusMessage(
        'Local chat history cleared in frontend state (no backend connected).'
      );
    } else if (confirmAction === 'documents') {
      onClearDocuments();
      setStatusMessage(
        'Local uploaded documents cleared in frontend state (no backend connected).'
      );
    }
    setConfirmAction(null);
  };

  const activeDisplayName = isEditingProfile
    ? profileDraft.displayName
    : settings.displayName;
  const hasAvatar = Boolean(avatarMeta?.hasAvatar);

  return (
    <div className="page settings-page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Settings</h1>
          <p className="page__subtitle">
            Customize your study workspace, appearance, and preferences.
          </p>
        </div>
      </div>

      {statusMessage && (
        <div className="settings__toast" role="status" aria-live="polite">
          <span className="settings__toast-content">
            <Check size={15} />
            <span>{statusMessage}</span>
          </span>
          <button
            type="button"
            className="settings__toast-dismiss"
            onClick={() => setStatusMessage('')}
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings categories">
          {SETTINGS_CATEGORIES.map((category) => {
            const Icon = category.icon;
            const isActive = activeCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                className={`settings-nav__item ${isActive ? 'is-active' : ''}`}
                onClick={() => setActiveCategory(category.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={16} strokeWidth={1.8} />
                <span>{category.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="settings-panel">
          {activeCategory === 'profile' && (
            <section className="settings__card" aria-labelledby="cat-profile">
              <div className="settings__card-head">
                <div>
                  <h2 id="cat-profile" className="settings__card-title">
                    Profile
                  </h2>
                  <p className="settings__card-desc">
                    Local student profile details shown in the workspace header.
                  </p>
                </div>
                {!isEditingProfile && (
                  <button
                    type="button"
                    className="settings__btn settings__btn--secondary"
                    onClick={handleStartEditProfile}
                  >
                    Edit profile
                  </button>
                )}
              </div>

              <div className="settings__profile-hero">
                <div className="settings__avatar-wrap">
                  <Avatar
                    size={84}
                    name={activeDisplayName}
                    interactive
                    showChangeLabel
                    onClick={(event) =>
                      onOpenAvatarManager?.(
                        event.currentTarget.getBoundingClientRect()
                      )
                    }
                    ariaLabel={
                      hasAvatar
                        ? 'Change or edit profile picture'
                        : 'Upload profile picture'
                    }
                  />
                  <button
                    type="button"
                    className="settings__avatar-touch-badge"
                    onClick={(event) => {
                      const wrap = event.currentTarget.closest(
                        '.settings__avatar-wrap'
                      );
                      onOpenAvatarManager?.(
                        (wrap || event.currentTarget).getBoundingClientRect()
                      );
                    }}
                    aria-label="Profile picture options"
                  >
                    <Camera size={13} />
                  </button>
                </div>

                <div>
                  <p className="settings__row-title settings__profile-name">
                    {settings.displayName}
                  </p>
                  {user?.username &&
                    user.username.toLowerCase() !==
                      (settings.displayName || '').trim().toLowerCase() && (
                      <p className="settings__profile-handle">
                        @{user.username}
                      </p>
                    )}
                  <p className="settings__row-desc">
                    {hasAvatar
                      ? 'Click your photo to update your profile picture.'
                      : 'Add a profile picture to personalize your workspace.'}
                  </p>
                </div>
              </div>

              {isEditingProfile ? (
                <form className="settings__form" onSubmit={handleSaveProfile}>
                  <div className="settings__fields">
                    <label className="settings__field">
                      <span className="settings__label">Display name</span>
                      <input
                        type="text"
                        value={profileDraft.displayName}
                        onChange={(e) =>
                          setProfileDraft((prev) => ({
                            ...prev,
                            displayName: e.target.value,
                          }))
                        }
                        className="settings__input"
                        placeholder="Enter display name"
                      />
                    </label>

                    <label className="settings__field">
                      <span className="settings__label">Primary study goal</span>
                      <input
                        type="text"
                        value={profileDraft.studyGoal}
                        onChange={(e) =>
                          setProfileDraft((prev) => ({
                            ...prev,
                            studyGoal: e.target.value,
                          }))
                        }
                        className="settings__input"
                        placeholder="e.g. Semester exams, MCAT prep"
                      />
                    </label>
                  </div>

                  <div className="settings__form-actions">
                    <button
                      type="button"
                      className="settings__btn settings__btn--secondary"
                      onClick={() => setIsEditingProfile(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="settings__btn settings__btn--primary"
                    >
                      Save profile
                    </button>
                  </div>
                </form>
              ) : (
                <div className="settings__summary-grid">
                  <div className="settings__summary-item">
                    <span className="settings__label">Display name</span>
                    <span className="settings__summary-val">
                      {settings.displayName}
                    </span>
                  </div>
                  <div className="settings__summary-item">
                    <span className="settings__label">Primary study goal</span>
                    <span className="settings__summary-val">
                      {settings.studyGoal}
                    </span>
                  </div>
                </div>
              )}
            </section>
          )}

          {activeCategory === 'appearance' && (
            <section className="settings__card" aria-labelledby="cat-appearance">
              <div className="settings__card-head">
                <div>
                  <h2 id="cat-appearance" className="settings__card-title">
                    Appearance
                  </h2>
                  <p className="settings__card-desc">
                    Choose how DocuMind looks across every page. Saved automatically.
                  </p>
                </div>
              </div>

              <div className="settings__group">
                <div className="settings__group-head">
                  <span className="settings__row-title">Theme</span>
                  {settings.theme === 'default' && (
                    <span className="settings__badge">
                      System: {resolvedTheme === 'dark' ? 'Dark' : 'Light'}
                    </span>
                  )}
                </div>

                <div
                  className="settings__theme-grid"
                  role="radiogroup"
                  aria-label="Theme mode"
                >
                  {THEME_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const selected = settings.theme === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`settings__theme-card ${
                          selected ? 'is-selected' : ''
                        }`}
                        onClick={() => onUpdateSettings({ theme: option.id })}
                      >
                        <span className="settings__theme-icon">
                          <Icon size={16} />
                        </span>
                        <span className="settings__theme-title">
                          {option.label}
                        </span>
                        <span className="settings__theme-desc">
                          {option.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="settings__divider" />

              <div className="settings__row">
                <div>
                  <p className="settings__row-title">Compact document lists</p>
                  <p className="settings__row-desc">
                    Use tighter vertical spacing in document and history lists.
                  </p>
                </div>
                <SettingsSwitch
                  id="compact-lists-switch"
                  label="Compact document lists"
                  checked={settings.compactLists}
                  onChange={(val) => onUpdateSettings({ compactLists: val })}
                />
              </div>

              <div className="settings__row">
                <div>
                  <p className="settings__row-title">Reduced motion</p>
                  <p className="settings__row-desc">
                    Minimize interface transitions and animations.
                  </p>
                </div>
                <SettingsSwitch
                  id="appearance-motion-switch"
                  label="Reduced motion"
                  checked={resolvedReducedMotion}
                  onChange={(val) => onUpdateSettings({ reducedMotion: val })}
                />
              </div>
            </section>
          )}

          {activeCategory === 'study' && (
            <section className="settings__card" aria-labelledby="cat-study">
              <div className="settings__card-head">
                <div>
                  <h2 id="cat-study" className="settings__card-title">
                    Study Preferences
                  </h2>
                  <p className="settings__card-desc">
                    Configure how explanations and study outputs should be tailored.
                  </p>
                </div>
                <span className="settings__badge">Saved locally</span>
              </div>

              <div className="settings__row">
                <div>
                  <label htmlFor="pref-language" className="settings__row-title">
                    Preferred language
                  </label>
                  <p className="settings__row-desc">
                    Language used for summaries, quizzes, and explanations.
                  </p>
                </div>
                <select
                  id="pref-language"
                  value={settings.language}
                  onChange={(e) =>
                    onUpdateSettings({ language: e.target.value })
                  }
                  className="settings__select"
                >
                  <option value="English">English</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Spanish">Spanish</option>
                  <option value="French">French</option>
                  <option value="German">German</option>
                </select>
              </div>

              <div className="settings__divider" />

              <div className="settings__group">
                <span className="settings__row-title">Explanation style</span>
                <div className="settings__segmented" role="group" aria-label="Explanation style">
                  {['Simple', 'Detailed', 'Academic'].map((style) => (
                    <button
                      key={style}
                      type="button"
                      className={`settings__seg-btn ${
                        settings.explanationStyle === style ? 'is-active' : ''
                      }`}
                      onClick={() =>
                        onUpdateSettings({ explanationStyle: style })
                      }
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings__group">
                <span className="settings__row-title">Answer length</span>
                <div className="settings__segmented" role="group" aria-label="Answer length">
                  {['Concise', 'Balanced', 'Detailed'].map((length) => (
                    <button
                      key={length}
                      type="button"
                      className={`settings__seg-btn ${
                        settings.answerLength === length ? 'is-active' : ''
                      }`}
                      onClick={() =>
                        onUpdateSettings({ answerLength: length })
                      }
                    >
                      {length}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings__group">
                <span className="settings__row-title">
                  Preferred learning approach
                </span>
                <div
                  className="settings__segmented"
                  role="group"
                  aria-label="Preferred learning approach"
                >
                  {[
                    'Examples',
                    'Theory',
                    'Step-by-step explanations',
                  ].map((approach) => (
                    <button
                      key={approach}
                      type="button"
                      className={`settings__seg-btn ${
                        settings.learningApproach === approach
                          ? 'is-active'
                          : ''
                      }`}
                      onClick={() =>
                        onUpdateSettings({ learningApproach: approach })
                      }
                    >
                      {approach}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {activeCategory === 'documents' && (
            <section className="settings__card" aria-labelledby="cat-docs">
              <div className="settings__card-head">
                <div>
                  <h2 id="cat-docs" className="settings__card-title">
                    Document Preferences
                  </h2>
                  <p className="settings__card-desc">
                    Control upload behavior and how study files are presented.
                  </p>
                </div>
              </div>

              <div className="settings__row">
                <div>
                  <label htmlFor="pref-upload" className="settings__row-title">
                    Default upload behaviour
                  </label>
                  <p className="settings__row-desc">
                    Action taken when files are added to the workspace.
                  </p>
                </div>
                <select
                  id="pref-upload"
                  value={settings.defaultUploadBehaviour}
                  onChange={(e) =>
                    onUpdateSettings({ defaultUploadBehaviour: e.target.value })
                  }
                  className="settings__select"
                >
                  <option value="Add to workspace">Add to workspace</option>
                  <option value="Open preview after upload">
                    Open preview after upload
                  </option>
                  <option value="Ask immediately after upload">
                    Ask immediately after upload
                  </option>
                </select>
              </div>

              <div className="settings__divider" />

              <div className="settings__row">
                <div>
                  <p className="settings__row-title">Show file metadata</p>
                  <p className="settings__row-desc">
                    Display file type, size, and last accessed time in lists.
                  </p>
                </div>
                <SettingsSwitch
                  id="show-metadata-switch"
                  label="Show file metadata"
                  checked={settings.showFileMetadata}
                  onChange={(val) => onUpdateSettings({ showFileMetadata: val })}
                />
              </div>

              <div className="settings__row">
                <div>
                  <p className="settings__row-title">
                    Auto-pin uploaded documents
                  </p>
                  <p className="settings__row-desc">
                    Automatically pin newly uploaded files for quick access.
                  </p>
                </div>
                <SettingsSwitch
                  id="auto-pin-switch"
                  label="Auto-pin uploaded documents"
                  checked={settings.autoPinUploads}
                  onChange={(val) => onUpdateSettings({ autoPinUploads: val })}
                />
              </div>

              <div className="settings__info-box">
                <p className="settings__info-title">
                  Supported document formats
                </p>
                <p className="settings__info-text">
                  Currently supports <strong>PDF (.pdf)</strong> documents and{' '}
                  <strong>Images (.png, .jpg, .jpeg)</strong>. Additional formats
                  such as DOCX and Markdown will be enabled in a future update.
                </p>
              </div>
            </section>
          )}

          {activeCategory === 'ai' && (
            <section className="settings__card" aria-labelledby="cat-ai">
              <div className="settings__card-head">
                <div>
                  <h2 id="cat-ai" className="settings__card-title">
                    AI Preferences
                  </h2>
                  <p className="settings__card-desc">
                    Configure assistant behavior and inspect model status.
                  </p>
                </div>
                <span className="settings__badge">Frontend placeholder</span>
              </div>

              <div className="settings__row">
                <div>
                  <label htmlFor="pref-ai-style" className="settings__row-title">
                    Response style
                  </label>
                  <p className="settings__row-desc">
                    Default structure used when AI responses are enabled.
                  </p>
                </div>
                <select
                  id="pref-ai-style"
                  value={settings.aiResponseStyle}
                  onChange={(e) =>
                    onUpdateSettings({ aiResponseStyle: e.target.value })
                  }
                  className="settings__select"
                >
                  <option value="Structured study notes">
                    Structured study notes
                  </option>
                  <option value="Socratic guidance">Socratic guidance</option>
                  <option value="Exam-focused">Exam-focused</option>
                </select>
              </div>

              <div className="settings__divider" />

              <div className="settings__info-grid">
                <div className="settings__info-box">
                  <p className="settings__info-title">Model information</p>
                  <p className="settings__info-text">
                    No AI model is connected yet. Model selection and context
                    window settings will appear once the backend is integrated.
                  </p>
                </div>

                <div className="settings__info-box">
                  <p className="settings__info-title">Local AI status</p>
                  <p className="settings__status-line">
                    <span className="settings__status-dot" aria-hidden="true" />
                    <span>Not connected (Frontend preview)</span>
                  </p>
                </div>
              </div>
            </section>
          )}

          {activeCategory === 'privacy' && (
            <section className="settings__card" aria-labelledby="cat-privacy">
              <div className="settings__card-head">
                <div>
                  <h2 id="cat-privacy" className="settings__card-title">
                    Privacy & Data
                  </h2>
                  <p className="settings__card-desc">
                    Manage temporary study sessions and uploaded files in this
                    browser session.
                  </p>
                </div>
              </div>

              <div className="settings__row">
                <div>
                  <p className="settings__row-title">Manage chat history</p>
                  <p className="settings__row-desc">
                    {chatsCount === 0
                      ? 'No study conversations recorded in this session.'
                      : `${chatsCount} ${
                          chatsCount === 1 ? 'conversation' : 'conversations'
                        } in current frontend state.`}
                  </p>
                </div>
                <button
                  type="button"
                  className="settings__btn settings__btn--secondary"
                  onClick={() => navigate('/history')}
                >
                  View history
                </button>
              </div>

              <div className="settings__row">
                <div>
                  <p className="settings__row-title">
                    Manage uploaded documents
                  </p>
                  <p className="settings__row-desc">
                    {documentsCount === 0
                      ? 'No documents uploaded in this session.'
                      : `${documentsCount} ${
                          documentsCount === 1 ? 'document' : 'documents'
                        } in current frontend state.`}
                  </p>
                </div>
                <button
                  type="button"
                  className="settings__btn settings__btn--secondary"
                  onClick={() => navigate('/documents')}
                >
                  View documents
                </button>
              </div>

              <div className="settings__divider" />

              <div className="settings__row">
                <div>
                  <p className="settings__row-title">Clear chat history</p>
                  <p className="settings__row-desc">
                    Remove all conversations from current local frontend state.
                  </p>
                </div>
                <button
                  type="button"
                  className="settings__btn settings__btn--danger"
                  disabled={chatsCount === 0}
                  onClick={() => setConfirmAction('chats')}
                >
                  <Trash2 size={14} />
                  <span>Clear chat history</span>
                </button>
              </div>

              <div className="settings__row">
                <div>
                  <p className="settings__row-title">Delete all documents</p>
                  <p className="settings__row-desc">
                    Remove all uploaded files from current local frontend state.
                  </p>
                </div>
                <button
                  type="button"
                  className="settings__btn settings__btn--danger"
                  disabled={documentsCount === 0}
                  onClick={() => setConfirmAction('documents')}
                >
                  <Trash2 size={14} />
                  <span>Delete all documents</span>
                </button>
              </div>
            </section>
          )}

          {activeCategory === 'accessibility' && (
            <section
              className="settings__card"
              aria-labelledby="cat-accessibility"
            >
              <div className="settings__card-head">
                <div>
                  <h2 id="cat-accessibility" className="settings__card-title">
                    Accessibility
                  </h2>
                  <p className="settings__card-desc">
                    Adjust text sizing and motion comfort across the workspace.
                  </p>
                </div>
              </div>

              <div className="settings__group">
                <span className="settings__row-title">Font size</span>
                <p className="settings__row-desc">
                  Scales base reading typography throughout the application.
                </p>
                <div
                  className="settings__segmented"
                  role="group"
                  aria-label="Font size preference"
                >
                  {[
                    { id: 'small', label: 'Small' },
                    { id: 'medium', label: 'Medium' },
                    { id: 'large', label: 'Large' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`settings__seg-btn ${
                        settings.fontSize === opt.id ? 'is-active' : ''
                      }`}
                      onClick={() => onUpdateSettings({ fontSize: opt.id })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings__divider" />

              <div className="settings__row">
                <div>
                  <p className="settings__row-title">Reduced motion</p>
                  <p className="settings__row-desc">
                    Disable subtle hover, sidebar, and transition animations.
                  </p>
                </div>
                <SettingsSwitch
                  id="a11y-motion-switch"
                  label="Reduced motion"
                  checked={resolvedReducedMotion}
                  onChange={(val) => onUpdateSettings({ reducedMotion: val })}
                />
              </div>
            </section>
          )}

          {activeCategory === 'shortcuts' && (
            <KeyboardShortcuts
              shortcutsEnabled={settings.shortcutsEnabled !== false}
              zoomPercent={zoomPercent}
              onToggleShortcuts={(val) =>
                onUpdateSettings({ shortcutsEnabled: val })
              }
              onZoomIn={onZoomIn}
              onZoomOut={onZoomOut}
              onZoomReset={onZoomReset}
            />
          )}

          {isElectronEnvironment() && activeCategory === 'system-models' && (
            <section
              className="settings__card"
              aria-labelledby="cat-system-models"
            >
              <SystemModels />
            </section>
          )}
        </div>
      </div>

      {confirmAction && (
        <div
          className="settings-dialog__overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          onClick={() => setConfirmAction(null)}
        >
          <div
            className="settings-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="settings-dialog__head">
              <span className="settings-dialog__icon" aria-hidden="true">
                <AlertTriangle size={18} />
              </span>
              <div>
                <h3
                  id="confirm-dialog-title"
                  className="settings-dialog__title"
                >
                  {confirmAction === 'chats'
                    ? 'Clear local chat history?'
                    : 'Remove local uploaded documents?'}
                </h3>
                <p className="settings-dialog__desc">
                  This only clears temporary frontend state in your current
                  browser session. No backend database is connected yet.
                </p>
              </div>
            </div>

            <div className="settings-dialog__actions">
              <button
                type="button"
                className="settings__btn settings__btn--secondary"
                onClick={() => setConfirmAction(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="settings__btn settings__btn--danger-solid"
                onClick={handleConfirmDataAction}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
