import { useEffect, useState } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import DocumentModal from './components/DocumentModal';
import HomePage from './pages/HomePage';
import DocumentsPage from './pages/DocumentsPage';
import PinnedPage from './pages/PinnedPage';
import ChatHistoryPage from './pages/ChatHistoryPage';
import StudyMaterialsPage from './pages/StudyMaterialsPage';
import SettingsPage from './pages/SettingsPage';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
} from './config/appConfig';
import { INITIAL_CHATS, INITIAL_DOCUMENTS } from './data/mockData';
import './App.css';

const ROUTE_TITLES = {
  '/': '',
  '/documents': 'My Documents',
  '/pinned': 'Pinned',
  '/history': 'Chat History',
  '/materials': 'Study Materials',
  '/settings': 'Settings',
};

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function loadSavedSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function getSystemTheme() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function getSystemReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function App() {
  const [documents, setDocuments] = useState(INITIAL_DOCUMENTS);
  const [chats, setChats] = useState(INITIAL_CHATS);

  const [latestAnswer, setLatestAnswer] = useState('');
  const [isAsking, setIsAsking] = useState(false);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 860 : false
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 860 : true
  );
  const [settings, setSettings] = useState(loadSavedSettings);
  const [systemTheme, setSystemTheme] = useState(getSystemTheme);
  const [systemReducedMotion, setSystemReducedMotion] = useState(
    getSystemReducedMotion
  );
  const [draftPrompt, setDraftPrompt] = useState('');
  const [activeDoc, setActiveDoc] = useState(null);

  const location = useLocation();
  const navigate = useNavigate();

  const resolvedTheme =
    settings.theme === 'default' ? systemTheme : settings.theme;
  const resolvedReducedMotion =
    typeof settings.reducedMotion === 'boolean'
      ? settings.reducedMotion
      : systemReducedMotion;

  // Listen to responsive sidebar breakpoint
  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 860px)');
    const handleViewportChange = (event) => {
      setIsMobile(event.matches);
      setIsSidebarOpen(!event.matches);
    };

    mediaQuery.addEventListener('change', handleViewportChange);
    return () => mediaQuery.removeEventListener('change', handleViewportChange);
  }, []);

  // Listen to OS color scheme & reduced-motion preference changes
  useEffect(() => {
    const colorQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const handleSchemeChange = (event) => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };
    const handleMotionChange = (event) => {
      setSystemReducedMotion(event.matches);
    };

    colorQuery.addEventListener('change', handleSchemeChange);
    motionQuery.addEventListener('change', handleMotionChange);
    return () => {
      colorQuery.removeEventListener('change', handleSchemeChange);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  // Apply active theme, font size, and reduced-motion attributes to root element
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', resolvedTheme);
    root.setAttribute('data-font-size', settings.fontSize || 'medium');
    root.setAttribute(
      'data-reduced-motion',
      resolvedReducedMotion ? 'true' : 'false'
    );
  }, [resolvedTheme, settings.fontSize, resolvedReducedMotion]);

  // Persist settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota or privacy-mode write errors
    }
  }, [settings]);

  // Fetch documents from backend
  useEffect(() => {
    const fetchDocuments = async () => {
      try {
        const response = await fetch('http://localhost:5000/api/documents');

        if (!response.ok) {
          throw new Error('Failed to fetch documents');
        }

        const data = await response.json();

        const formattedDocuments = data.documents.map((doc) => ({
          id: doc._id,
          name: doc.originalName,
          fileType: 'PDF',
          subject: 'Uploaded',
          pages: 1,
          size: formatFileSize(doc.fileSize),
          lastAccessed: 'Just now',
          pinned: false,
          summary: doc.extractedText
            ? doc.extractedText.slice(0, 150)
            : 'No extracted text available.',
        }));

        setDocuments(formattedDocuments);

      } catch (error) {
        console.error('Error fetching documents:', error);
      }
    };

    fetchDocuments();
  }, []);

  const handleUpdateSettings = (patch) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const pinnedCount =
    documents.filter((d) => d.pinned).length +
    chats.filter((c) => c.pinned).length;

  const handleToggleDocPin = (docId) => {
    setDocuments((prev) =>
      prev.map((doc) =>
        doc.id === docId ? { ...doc, pinned: !doc.pinned } : doc
      )
    );
    setActiveDoc((prev) =>
      prev && prev.id === docId ? { ...prev, pinned: !prev.pinned } : prev
    );
  };

  const handleToggleChatPin = (chatId) => {
    setChats((prev) =>
      prev.map((chat) =>
        chat.id === chatId ? { ...chat, pinned: !chat.pinned } : chat
      )
    );
  };

  const handleOpenDocument = (doc) => {
    const updatedDoc = {
      ...doc,
      lastAccessed: 'Just now',
      pdfUrl: `http://localhost:5000/api/documents/${doc.id}/file`,
    };

    setDocuments((prev) => [
      updatedDoc,
      ...prev.filter((item) => item.id !== doc.id),
    ]);

    setActiveDoc(updatedDoc);
  };

  const handleUploadDocuments = async (
    files,
    { skipPostUploadAction = false } = {}
  ) => {
    try {
      const newDocs = [];

      for (const file of files) {
        if (file.type.startsWith('image/')) {
          continue;
        }

        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch(
          'http://localhost:5000/api/documents/upload',
          {
            method: 'POST',
            body: formData,
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'PDF upload failed');
        }

        const doc = data.document;

        newDocs.push({
          id: doc._id,
          name: doc.originalName,
          fileType: 'PDF',
          subject: 'Uploaded',
          pages: 1,
          size: formatFileSize(doc.fileSize),
          lastAccessed: 'Just now',
          pinned: Boolean(settings.autoPinUploads),
          summary: doc.extractedText
            ? doc.extractedText.slice(0, 150)
            : 'No extracted text available.',
        });
      }

      if (newDocs.length > 0) {
        setDocuments((prev) => [...newDocs, ...prev]);
      }

      if (!skipPostUploadAction && newDocs.length > 0) {
        if (settings.defaultUploadBehaviour === 'Open preview after upload') {
          setActiveDoc(newDocs[0]);
        } else if (
          settings.defaultUploadBehaviour === 'Ask immediately after upload'
        ) {
          setDraftPrompt(`Help me review "${newDocs[0].name}": `);
          navigate('/');
        }
      }

    } catch (error) {
      console.error('Upload error:', error);
      alert(error.message || 'Something went wrong while uploading.');
    }
  };

  const handleSubmitStudyPrompt = async ({ text, attachments }) => {
    try {
      // Upload attached documents first
      if (attachments.length > 0) {
        await handleUploadDocuments(
          attachments.map((item) => item.file),
          { skipPostUploadAction: true }
        );
      }

      if (!text.trim()) return;

      setIsAsking(true);
      setLatestAnswer('');

      // Send question to the RAG backend
      const response = await fetch(
        'http://localhost:5000/api/ai/ask',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            question: text
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'AI request failed.');
      }

      setLatestAnswer(data.answer);

      // Save chat history
      const newEntry = {
        id: `chat-${Date.now()}`,
        title: text.length > 72 ? `${text.slice(0, 72)}...` : text,
        documentName: attachments.length > 0
          ? attachments[0].name
          : 'General Study Workspace',
        updatedAt: 'Just now',
        messageCount: 2,
        pinned: false,
        preview: data.answer
      };

      setChats((prev) => [newEntry, ...prev]);

    } catch (error) {
      console.error('AI request error:', error);
      alert(error.message || 'Something went wrong.');
    } finally {
      setIsAsking(false);
    }
  };

  const handleStudyWithDoc = (doc) => {
    setDraftPrompt(`Help me understand key concepts from "${doc.name}": `);
    navigate('/');
  };

  const pageTitle = ROUTE_TITLES[location.pathname] ?? '';

  return (
    <div
      className={`app-shell ${settings.compactLists ? 'app-shell--compact' : ''
        }`}
    >
      <Sidebar
        isOpen={isSidebarOpen}
        isMobile={isMobile}
        onClose={() => setIsSidebarOpen(false)}
        pinnedCount={pinnedCount}
      />

      <div className="app-main">
        <TopBar
          isSidebarOpen={isSidebarOpen}
          onOpenSidebar={() => setIsSidebarOpen(true)}
          pageTitle={pageTitle}
          displayName={settings.displayName}
        />

        <main className="app-content">
          <Routes>
            <Route
              path="/"
              element={
                <HomePage
                  documents={documents}
                  draftPrompt={draftPrompt}
                  onDraftPromptChange={setDraftPrompt}
                  onOpenDocument={handleOpenDocument}
                  onSubmitStudyPrompt={handleSubmitStudyPrompt}
                  latestAnswer={latestAnswer}
                  isAsking={isAsking}
                />
              }
            />
            <Route
              path="/documents"
              element={
                <DocumentsPage
                  documents={documents}
                  showFileMetadata={settings.showFileMetadata}
                  onUploadDocuments={handleUploadDocuments}
                  onTogglePin={handleToggleDocPin}
                  onOpenDocument={handleOpenDocument}
                />
              }
            />
            <Route
              path="/pinned"
              element={
                <PinnedPage
                  documents={documents}
                  chats={chats}
                  onToggleDocPin={handleToggleDocPin}
                  onToggleChatPin={handleToggleChatPin}
                  onOpenDocument={handleOpenDocument}
                />
              }
            />
            <Route
              path="/history"
              element={
                <ChatHistoryPage
                  chats={chats}
                  onTogglePin={handleToggleChatPin}
                />
              }
            />
            <Route path="/materials" element={<StudyMaterialsPage />} />
            <Route
              path="/settings"
              element={
                <SettingsPage
                  settings={settings}
                  resolvedTheme={resolvedTheme}
                  resolvedReducedMotion={resolvedReducedMotion}
                  documentsCount={documents.length}
                  chatsCount={chats.length}
                  onUpdateSettings={handleUpdateSettings}
                  onClearChats={() => setChats([])}
                  onClearDocuments={() => {
                    setDocuments([]);
                    setActiveDoc(null);
                  }}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>

      <DocumentModal
        document={activeDoc}
        onClose={() => setActiveDoc(null)}
        onTogglePin={handleToggleDocPin}
        onStudyWithDoc={handleStudyWithDoc}
      />
    </div>
  );
}
