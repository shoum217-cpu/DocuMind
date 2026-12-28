import { useCallback, useEffect, useRef, useState } from 'react';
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
import AvatarManager from './components/profile/AvatarActions';
import ZoomIndicator from './components/ZoomIndicator';
import ChatSearchModal from './components/ChatSearchModal';
import {
  getCleanResponseText,
  getMessageVersionInfo,
} from './components/chat/MessageActions';
import useKeyboardShortcuts from './hooks/useKeyboardShortcuts';
import {
  DEFAULT_ZOOM_PERCENT,
  getNextZoomLevel,
  getPrevZoomLevel,
  isElectronEnvironment,
  normalizeZoomPercent,
} from './config/keyboardShortcuts';
import HomePage from './pages/HomePage';
import DocumentsPage from './pages/DocumentsPage';
import PinnedPage from './pages/PinnedPage';
import ChatHistoryPage from './pages/ChatHistoryPage';
import StudyMaterialsPage from './pages/StudyMaterialsPage';
import SettingsPage from './pages/SettingsPage';
import AuthLayout from './components/auth/AuthLayout';
import {
  ProtectedRoute,
  PublicOnlyRoute,
} from './components/auth/ProtectedRoute';
import Login from './pages/Login';
import Signup from './pages/Signup';
import { useAuth } from './context/AuthContext';
import { apiFetch, apiStreamNdjson } from './services/api';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
} from './config/appConfig';
import {
  INITIAL_CHATS,
  INITIAL_DOCUMENTS,
  INITIAL_STUDY_MATERIALS,
} from './data/mockData';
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

function formatRelativeTime(dateInput) {
  if (!dateInput) return 'Just now';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return 'Just now';

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function getChatPreview(msgs, fallbackTitle) {
  if (!Array.isArray(msgs) || msgs.length === 0) return fallbackTitle || '';
  const lastAssistant = [...msgs]
    .reverse()
    .find((m) => m.role === 'assistant' && m.content?.trim());
  if (lastAssistant) return lastAssistant.content;
  const lastMsg = msgs[msgs.length - 1];
  return lastMsg?.content || fallbackTitle || '';
}

function formatChatRecord(chat) {
  const msgs = Array.isArray(chat.messages) ? chat.messages : [];
  const activitySource = chat.updatedAt || chat.createdAt;

  return {
    id: chat._id,
    title: chat.title,
    documentName: chat.documentName || 'General Study Workspace',
    documentIds: Array.isArray(chat.documentIds)
      ? chat.documentIds.map((id) => String(id))
      : [],
    updatedAt: formatRelativeTime(activitySource),
    createdAt: chat.createdAt,
    lastActivityAt: activitySource
      ? new Date(activitySource).getTime()
      : Date.now(),
    messageCount: msgs.length,
    pinned: Boolean(chat.pinned),
    preview: getChatPreview(msgs, chat.title),
    messages: msgs,
  };
}

function buildMaterialExcerpt(content) {
  const plain = String(content || '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/[#>*_`~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return '';
  return plain.length > 160 ? `${plain.slice(0, 157)}...` : plain;
}

function buildMaterialTitle(action, docName) {
  const label = action?.categoryLabel || action?.label || 'Study Material';
  if (docName && docName !== 'General Study Workspace') {
    const cleanDoc = docName.replace(/\.pdf$/i, '');
    return `${label} — ${cleanDoc}`;
  }
  return action?.label || label;
}

function formatStudyMaterialRecord(material) {
  return {
    id: material._id,
    title: material.title,
    category: material.category,
    actionType: material.actionType,
    content: material.content,
    excerpt: material.excerpt || buildMaterialExcerpt(material.content),
    sourceDocumentIds: Array.isArray(material.sourceDocumentIds)
      ? material.sourceDocumentIds.map((id) => String(id))
      : [],
    sourceDocumentName:
      material.sourceDocumentName || 'General Study Workspace',
    chatId: material.chatId ? String(material.chatId) : null,
    sourceMessageId: material.sourceMessageId || null,
    createdAt: material.createdAt,
    createdAtLabel: formatRelativeTime(material.createdAt),
  };
}

function toPersistableMessages(msgs) {
  return msgs
    .filter((msg) => !msg.isError)
    .map(
      ({
        id,
        role,
        content,
        attachments,
        timestamp,
        versions,
        activeVersionIndex,
        documentIds,
        imageIds,
        userMessageId,
      }) => {
        const cleanAttachments = Array.isArray(attachments)
          ? attachments.map(({ name, size, kind, imageId, mimeType, width, height }) => ({
              name,
              size: size || '',
              kind: kind || 'document',
              ...(imageId ? { imageId: String(imageId) } : {}),
              ...(mimeType ? { mimeType } : {}),
              ...(typeof width === 'number' ? { width } : {}),
              ...(typeof height === 'number' ? { height } : {}),
            }))
          : undefined;

        return {
          id,
          role,
          content: content || '',
          ...(cleanAttachments && cleanAttachments.length > 0
            ? { attachments: cleanAttachments }
            : {}),
          timestamp: timestamp || 'Just now',
          ...(Array.isArray(versions) && versions.length > 0
            ? {
                versions,
                activeVersionIndex: Number.isInteger(activeVersionIndex)
                  ? activeVersionIndex
                  : versions.length - 1,
              }
            : {}),
          ...(Array.isArray(documentIds)
            ? { documentIds: documentIds.map((docId) => String(docId)) }
            : {}),
          ...(Array.isArray(imageIds)
            ? { imageIds: imageIds.map((imgId) => String(imgId)) }
            : {}),
          ...(userMessageId ? { userMessageId } : {}),
        };
      }
    );
}

const IMAGE_FOLLOW_UP_PATTERN =
  /\b(?:(?:this|the|that|above|previous|attached|uploaded)\s+(?:image|screenshot|photo|picture|diagram|chart|graph|code|question|problem|equation|formula|table|flowchart)|second\s+step|first\s+step|third\s+step|last\s+step|that\s+formula|question\s+(?:number\s+)?\d+|q\s*\d+|wrong\s+with\s+this\s+code|explain\s+the\s+diagram|from\s+the\s+(?:image|screenshot|photo))\b/i;

function resolveFollowUpImageIds(text, currentMessages) {
  if (!text || !IMAGE_FOLLOW_UP_PATTERN.test(text)) {
    return [];
  }
  const latestImageMsg = [...currentMessages]
    .reverse()
    .find(
      (msg) =>
        Array.isArray(msg.imageIds) && msg.imageIds.length > 0
    );
  return latestImageMsg ? latestImageMsg.imageIds.map((id) => String(id)) : [];
}

function getUserSettingsKey(userId) {
  return userId ? `${SETTINGS_STORAGE_KEY}_${userId}` : SETTINGS_STORAGE_KEY;
}

function loadSavedSettings(user) {
  try {
    const globalRaw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    const globalParsed = globalRaw ? JSON.parse(globalRaw) : {};
    const userRaw = user?.id
      ? localStorage.getItem(getUserSettingsKey(user.id))
      : null;
    const userParsed = userRaw ? JSON.parse(userRaw) : {};

    return {
      ...DEFAULT_SETTINGS,
      theme: globalParsed.theme ?? DEFAULT_SETTINGS.theme,
      fontSize: globalParsed.fontSize ?? DEFAULT_SETTINGS.fontSize,
      reducedMotion:
        globalParsed.reducedMotion !== undefined
          ? globalParsed.reducedMotion
          : DEFAULT_SETTINGS.reducedMotion,
      compactLists:
        globalParsed.compactLists ?? DEFAULT_SETTINGS.compactLists,
      ...userParsed,
      displayName:
        userParsed.displayName || user?.username || DEFAULT_SETTINGS.displayName,
    };
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      displayName: user?.username || DEFAULT_SETTINGS.displayName,
    };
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

function WorkspaceShell() {
  const { user, logout } = useAuth();

  const [documents, setDocuments] = useState(INITIAL_DOCUMENTS);
  const [documentsLoaded, setDocumentsLoaded] = useState(false);
  const [chats, setChats] = useState(INITIAL_CHATS);
  const [studyMaterials, setStudyMaterials] = useState(INITIAL_STUDY_MATERIALS);
  const [isMaterialsLoading, setIsMaterialsLoading] = useState(true);
  const [materialsLoadError, setMaterialsLoadError] = useState('');

  const [messages, setMessages] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [selectedDocumentIds, setSelectedDocumentIds] = useState([]);
  const [isAsking, setIsAsking] = useState(false);
  const [askingHasDocs, setAskingHasDocs] = useState(false);
  const [regeneratingMessageId, setRegeneratingMessageId] = useState(null);
  const [loadingStage, setLoadingStage] = useState(null);
  const [askingStartedAt, setAskingStartedAt] = useState(null);
  const [systemStatus, setSystemStatus] = useState({
    checking: true,
    backend: false,
    database: 'disconnected',
    ollama: 'disconnected',
    model: null,
  });
  const activeRequestIdRef = useRef(0);
  const askAbortRef = useRef(null);
  const regenRequestIdRef = useRef(0);
  const regenAbortRef = useRef(null);
  const activeChatIdRef = useRef(null);
  const messagesRef = useRef(messages);
  const chatsRef = useRef(chats);
  activeChatIdRef.current = activeChatId;
  messagesRef.current = messages;
  chatsRef.current = chats;

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 860 : false
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 860 : true
  );
  const [settings, setSettings] = useState(() => loadSavedSettings(user));
  const [systemTheme, setSystemTheme] = useState(getSystemTheme);
  const [systemReducedMotion, setSystemReducedMotion] = useState(
    getSystemReducedMotion
  );
  const [draftPrompt, setDraftPrompt] = useState('');
  const [activeDoc, setActiveDoc] = useState(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [zoomIndicatorVisible, setZoomIndicatorVisible] = useState(false);
  const zoomTimerRef = useRef(null);
  const homeActionsRef = useRef(null);
  const [avatarManagerState, setAvatarManagerState] = useState({
    open: false,
    anchorRect: null,
  });

  const zoomPercent = normalizeZoomPercent(
    settings.zoomPercent ?? DEFAULT_ZOOM_PERCENT
  );
  const zoomAppliedOnBootRef = useRef(false);

  // Restore persisted native Electron zoom level once per workspace mount
  useEffect(() => {
    if (!isElectronEnvironment() || zoomAppliedOnBootRef.current) return;
    if (typeof window.documindDesktop?.setZoomFactor !== 'function') return;
    zoomAppliedOnBootRef.current = true;

    window.documindDesktop
      .setZoomFactor(zoomPercent / 100)
      .then((appliedFactor) => {
        if (typeof appliedFactor === 'number' && Number.isFinite(appliedFactor)) {
          const appliedPercent = normalizeZoomPercent(Math.round(appliedFactor * 100));
          setSettings((prev) =>
            prev.zoomPercent === appliedPercent
              ? prev
              : { ...prev, zoomPercent: appliedPercent }
          );
        }
      })
      .catch(() => {});
  }, [zoomPercent]);

  useEffect(() => {
    return () => {
      if (zoomTimerRef.current) {
        clearTimeout(zoomTimerRef.current);
      }
    };
  }, []);

  const flashZoomIndicator = useCallback(() => {
    setZoomIndicatorVisible(true);
    if (zoomTimerRef.current) {
      clearTimeout(zoomTimerRef.current);
    }
    zoomTimerRef.current = setTimeout(() => {
      setZoomIndicatorVisible(false);
      zoomTimerRef.current = null;
    }, 1500);
  }, []);

  const handleSetZoom = useCallback(
    async (nextPercent) => {
      if (!isElectronEnvironment()) return;
      const api = window.documindDesktop;
      if (typeof api?.setZoomFactor !== 'function') {
        return;
      }

      const targetPercent = normalizeZoomPercent(nextPercent);
      try {
        const appliedFactor = await api.setZoomFactor(targetPercent / 100);
        if (typeof appliedFactor !== 'number' || !Number.isFinite(appliedFactor)) {
          return;
        }
        const appliedPercent = normalizeZoomPercent(
          Math.round(appliedFactor * 100)
        );
        setSettings((prev) => ({ ...prev, zoomPercent: appliedPercent }));
        flashZoomIndicator();
      } catch {
        // Do not display a fake zoom change if Electron failed to apply zoom
      }
    },
    [flashZoomIndicator]
  );

  const handleZoomIn = useCallback(() => {
    handleSetZoom(getNextZoomLevel(zoomPercent));
  }, [zoomPercent, handleSetZoom]);

  const handleZoomOut = useCallback(() => {
    handleSetZoom(getPrevZoomLevel(zoomPercent));
  }, [zoomPercent, handleSetZoom]);

  const handleZoomReset = useCallback(() => {
    handleSetZoom(DEFAULT_ZOOM_PERCENT);
  }, [handleSetZoom]);

  const handleOpenAvatarManager = useCallback((anchorRect = null) => {
    setAvatarManagerState({
      open: true,
      anchorRect: anchorRect || null,
    });
  }, []);

  const handleCloseAvatarManager = useCallback(() => {
    setAvatarManagerState({
      open: false,
      anchorRect: null,
    });
  }, []);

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

  // Persist user-scoped settings + global appearance preferences safely
  useEffect(() => {
    try {
      const appearanceSettings = {
        theme: settings.theme,
        fontSize: settings.fontSize,
        reducedMotion: settings.reducedMotion,
        compactLists: settings.compactLists,
      };
      localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify(appearanceSettings)
      );
      if (user?.id) {
        localStorage.setItem(
          getUserSettingsKey(user.id),
          JSON.stringify(settings)
        );
      }
    } catch {
      // Ignore storage quota or privacy-mode write errors
    }
  }, [settings, user?.id]);

  // Fetch authenticated user's documents
  useEffect(() => {
    const controller = new AbortController();

    const fetchDocuments = async () => {
      try {
        const data = await apiFetch('/api/documents', {
          signal: controller.signal,
        });

        const formattedDocuments = (data.documents || []).map((doc) => ({
          id: doc._id,
          name: doc.originalName,
          fileType: 'PDF',
          subject: 'Uploaded',
          pages: 1,
          size: formatFileSize(doc.fileSize),
          lastAccessed: formatRelativeTime(doc.uploadedAt),
          pinned: false,
          summary: doc.extractedText
            ? doc.extractedText.slice(0, 150)
            : 'No extracted text available.',
        }));

        setDocuments(formattedDocuments);
        setDocumentsLoaded(true);
      } catch (error) {
        if (error?.name === 'AbortError') return;
        console.error('Error fetching documents:', error);
      }
    };

    fetchDocuments();
    return () => controller.abort();
  }, [user?.id]);

  // Fetch authenticated user's conversations
  useEffect(() => {
    const controller = new AbortController();

    const fetchChats = async () => {
      try {
        const data = await apiFetch('/api/chats', {
          signal: controller.signal,
        });
        const formattedChats = (data.chats || []).map(formatChatRecord);
        setChats(formattedChats);
      } catch (error) {
        if (error?.name === 'AbortError') return;
        console.error('Error fetching chats:', error);
      }
    };

    fetchChats();
    return () => controller.abort();
  }, [user?.id]);

  const fetchStudyMaterials = useCallback(async (signal) => {
    setIsMaterialsLoading(true);
    setMaterialsLoadError('');
    try {
      const data = await apiFetch('/api/study-materials', { signal });
      const formatted = (data.materials || []).map(formatStudyMaterialRecord);
      setStudyMaterials(formatted);
    } catch (error) {
      if (error?.name === 'AbortError') return;
      console.error('Error fetching study materials:', error);
      setMaterialsLoadError(
        error.message || 'Unable to load saved study materials.'
      );
    } finally {
      if (!signal?.aborted) {
        setIsMaterialsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchStudyMaterials(controller.signal);
    return () => controller.abort();
  }, [fetchStudyMaterials, user?.id]);

  const fetchSystemHealth = useCallback(async () => {
    try {
      const data = await apiFetch('/api/health', {
        skipAuth: true,
        signal: AbortSignal.timeout(3500),
      });
      setSystemStatus({
        checking: false,
        backend: Boolean(data.backend ?? true),
        database: data.database || 'disconnected',
        ollama: data.ollama || 'disconnected',
        model: data.model || null,
      });
    } catch {
      setSystemStatus({
        checking: false,
        backend: false,
        database: 'disconnected',
        ollama: 'disconnected',
        model: null,
      });
    }
  }, []);

  // Poll backend/Ollama/MongoDB health conservatively while tab is visible
  useEffect(() => {
    fetchSystemHealth();

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchSystemHealth();
      }
    }, 30000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchSystemHealth();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchSystemHealth]);

  const handleUpdateSettings = (patch) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  useEffect(() => {
    return () => {
      askAbortRef.current?.abort();
      regenAbortRef.current?.abort();
    };
  }, []);

  const cancelActiveAsk = useCallback(() => {
    activeRequestIdRef.current += 1;
    askAbortRef.current?.abort();
    askAbortRef.current = null;
    setIsAsking(false);
    setLoadingStage(null);
    setAskingStartedAt(null);
  }, []);

  const cancelRegeneration = useCallback(() => {
    regenRequestIdRef.current += 1;
    regenAbortRef.current?.abort();
    regenAbortRef.current = null;
    setRegeneratingMessageId(null);
  }, []);

  const handleStopGenerating = useCallback(() => {
    if (askAbortRef.current) {
      askAbortRef.current.abort();
      return;
    }
    if (regenAbortRef.current) {
      regenAbortRef.current.abort();
    }
  }, []);

  const handleSignOut = () => {
    cancelActiveAsk();
    cancelRegeneration();
    setActiveDoc(null);
    logout();
    navigate('/login', { replace: true });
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

  const handleToggleChatPin = async (chatId) => {
    const target = chats.find((c) => c.id === chatId);
    if (!target) return;
    const nextPinned = !target.pinned;

    setChats((prev) =>
      prev.map((chat) =>
        chat.id === chatId ? { ...chat, pinned: nextPinned } : chat
      )
    );

    if (String(chatId).startsWith('temp-chat-')) return;

    try {
      await apiFetch(`/api/chats/${chatId}`, {
        method: 'PATCH',
        body: { pinned: nextPinned },
      });
    } catch (error) {
      console.error('Pin chat error:', error);
      setChats((prev) =>
        prev.map((chat) =>
          chat.id === chatId ? { ...chat, pinned: !nextPinned } : chat
        )
      );
    }
  };

  const handleDeleteChat = async (chatId) => {
    await apiFetch(`/api/chats/${chatId}`, {
      method: 'DELETE',
    });

    setChats((prev) => prev.filter((chat) => chat.id !== chatId));

    if (activeChatIdRef.current === chatId) {
      cancelActiveAsk();
      cancelRegeneration();
      setMessages([]);
      setActiveChatId(null);
      setSelectedDocumentIds([]);
      navigate('/');
    }
  };

  const handleOpenDocument = (doc) => {
    const updatedDoc = {
      ...doc,
      lastAccessed: 'Just now',
    };

    setDocuments((prev) => [
      updatedDoc,
      ...prev.filter((item) => item.id !== doc.id),
    ]);

    setActiveDoc(updatedDoc);
  };

  const handleDeleteDocument = async (docId) => {
    await apiFetch(`/api/documents/${docId}`, {
      method: 'DELETE',
    });

    setDocuments((prev) => prev.filter((doc) => doc.id !== docId));
    setSelectedDocumentIds((prev) => prev.filter((id) => id !== docId));
    setActiveDoc((prev) => (prev && prev.id === docId ? null : prev));
  };

  const handleDeleteStudyMaterial = async (materialId) => {
    await apiFetch(`/api/study-materials/${materialId}`, {
      method: 'DELETE',
    });

    setStudyMaterials((prev) => prev.filter((m) => m.id !== materialId));
  };

  const handleUploadDocuments = async (
    files,
    { skipPostUploadAction = false, throwOnError = false } = {}
  ) => {
    try {
      const newDocs = [];

      for (const file of files) {
        if (file.type.startsWith('image/')) {
          continue;
        }

        const formData = new FormData();
        formData.append('file', file);

        const data = await apiFetch('/api/documents/upload', {
          method: 'POST',
          body: formData,
        });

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

      return newDocs;
    } catch (error) {
      console.error('Upload error:', error);
      if (throwOnError) {
        throw error;
      }
      alert(error.message || 'Something went wrong while uploading.');
      return [];
    }
  };

  const createChatInBackend = async ({
    title,
    documentName,
    messages: msgs,
    documentIds = [],
  }) => {
    const data = await apiFetch('/api/chats', {
      method: 'POST',
      body: {
        title,
        documentName,
        messages: toPersistableMessages(msgs),
        documentIds,
      },
    });

    if (!data.chat) {
      throw new Error('Failed to save conversation.');
    }

    return formatChatRecord(data.chat);
  };

  const updateChatInBackend = async (
    chatId,
    { messages: msgs, documentName, documentIds }
  ) => {
    const data = await apiFetch(`/api/chats/${chatId}`, {
      method: 'PATCH',
      body: {
        ...(msgs !== undefined
          ? { messages: toPersistableMessages(msgs) }
          : {}),
        ...(documentName ? { documentName } : {}),
        ...(documentIds !== undefined ? { documentIds } : {}),
      },
    });

    if (!data.chat) {
      throw new Error('Failed to update conversation.');
    }

    return formatChatRecord(data.chat);
  };

  const saveStudyMaterialIfNeeded = async ({
    studyAction,
    content,
    documentIds,
    documentName,
    chatId,
    sourceMessageId,
  }) => {
    if (!studyAction || !content?.trim()) return;

    try {
      const data = await apiFetch('/api/study-materials', {
        method: 'POST',
        body: {
          title: buildMaterialTitle(studyAction, documentName),
          category: studyAction.category,
          actionType: studyAction.id,
          content,
          excerpt: buildMaterialExcerpt(content),
          sourceDocumentIds: documentIds,
          sourceDocumentName: documentName || 'General Study Workspace',
          chatId,
          sourceMessageId,
        },
      });

      if (data.material) {
        const formatted = formatStudyMaterialRecord(data.material);
        setStudyMaterials((prev) => [
          formatted,
          ...prev.filter((item) => item.id !== formatted.id),
        ]);
      }
    } catch (error) {
      console.error('Failed to save study material:', error);
    }
  };

  const uploadChatImages = async (imageFiles, chatId = null) => {
    if (!Array.isArray(imageFiles) || imageFiles.length === 0) {
      return [];
    }
    const formData = new FormData();
    for (const file of imageFiles) {
      formData.append('images', file);
    }
    if (chatId && !String(chatId).startsWith('temp-chat-')) {
      formData.append('chatId', String(chatId));
    }
    const data = await apiFetch('/api/images/upload', {
      method: 'POST',
      body: formData,
    });
    return Array.isArray(data.images) ? data.images : [];
  };

  const streamRagAnswer = async (
    question,
    historyForRequest,
    documentIds = [],
    { imageIds = [], signal, onDelta, onStatus } = {}
  ) => {
    let accumulated = '';
    const doneEvent = await apiStreamNdjson('/api/ai/ask/stream', {
      body: {
        question,
        history: historyForRequest,
        documentIds,
        imageIds,
      },
      signal,
      onEvent: (evt) => {
        if (evt.type === 'status') {
          onStatus?.(evt.stage, evt.mode);
        } else if (evt.type === 'delta' && typeof evt.content === 'string') {
          accumulated += evt.content;
          onDelta?.(evt.content, accumulated);
        }
      },
    });

    if (doneEvent && typeof doneEvent.answer === 'string') {
      return {
        answer: doneEvent.answer,
        cancelled: Boolean(doneEvent.cancelled),
        limited: Boolean(doneEvent.limited),
        mode: doneEvent.mode,
      };
    }

    return {
      answer: accumulated.trim(),
      cancelled: false,
      limited: false,
      mode: null,
    };
  };

  const resolveDocumentLabel = (docIds, fallbackName) => {
    if (Array.isArray(docIds) && docIds.length > 0) {
      const matched = documents.find((d) => d.id === docIds[0]);
      if (matched) return matched.name;
      if (fallbackName && fallbackName !== 'General Study Workspace') {
        return fallbackName;
      }
    }
    return 'General Study Workspace';
  };

  const handleSubmitStudyPrompt = async ({
    text,
    attachments,
    studyAction = null,
    onAccepted,
  }) => {
    const trimmedText = (text || '').trim();
    if (!trimmedText && attachments.length === 0) return false;
    if (isAsking || regeneratingMessageId) return false;

    const attachmentMeta = attachments.map((item) => ({
      name: item.name,
      size: item.size,
      kind: item.kind,
      ...(item.previewUrl ? { previewUrl: item.previewUrl } : {}),
    }));

    const existingChatId = activeChatId;
    const existingChat = chats.find((c) => c.id === existingChatId);

    const historyForRequest = messages
      .filter((msg) => !msg.isError)
      .map((msg) => ({
        role: msg.role,
        content: getMessageVersionInfo(msg).displayedContent,
      }))
      .filter((msg) => msg.content.trim().length > 0);

    const existingDocumentIds = [...selectedDocumentIds];
    const hasPendingDocUploads = attachments.some(
      (item) => item.kind !== 'image'
    );

    const userMessage = {
      id: `msg-user-${Date.now()}`,
      role: 'user',
      content: trimmedText,
      attachments: attachmentMeta,
      documentIds: existingDocumentIds,
      timestamp: 'Just now',
    };

    const messagesWithUser = [...messages, userMessage];

    const fallbackTitle =
      trimmedText ||
      (attachmentMeta.length > 0
        ? `Uploaded ${attachmentMeta.map((f) => f.name).join(', ')}`
        : 'Study conversation');

    const tempChatId = existingChatId || `temp-chat-${Date.now()}`;
    let persistedChatId = existingChatId;

    const docLabel =
      attachmentMeta.length > 0
        ? attachmentMeta[0].name
        : resolveDocumentLabel(existingDocumentIds, existingChat?.documentName);

    const requestId = ++activeRequestIdRef.current;
    askAbortRef.current?.abort();
    const askController = new AbortController();
    askAbortRef.current = askController;
    let streamedAssistantId = null;
    let streamedText = '';
    let baseMessagesForStop = messagesWithUser;
    let activeDocumentIdsForStop = existingDocumentIds;
    let activeImageIdsForStop = [];

    const hasPendingImageUploads = attachments.some(
      (item) => item.kind === 'image'
    );

    setMessages(messagesWithUser);
    setIsAsking(true);
    setAskingHasDocs(existingDocumentIds.length > 0 || hasPendingDocUploads);
    setAskingStartedAt(Date.now());
    setLoadingStage(hasPendingImageUploads ? 'preparing_image' : 'preparing');

    // Clear composer input immediately once submission is accepted,
    // without waiting for the AI response to finish.
    onAccepted?.();

    if (!existingChatId) {
      setActiveChatId(tempChatId);

      setChats((prev) => [
        {
          id: tempChatId,
          title: fallbackTitle,
          documentName: docLabel,
          documentIds: existingDocumentIds,
          updatedAt: 'Just now',
          lastActivityAt: Date.now(),
          messageCount: messagesWithUser.length,
          pinned: false,
          preview: fallbackTitle,
          messages: messagesWithUser,
        },
        ...prev,
      ]);
    } else {
      setChats((prev) =>
        prev.map((c) =>
          c.id === existingChatId
            ? {
                ...c,
                updatedAt: 'Just now',
                lastActivityAt: Date.now(),
                messageCount: messagesWithUser.length,
                messages: messagesWithUser,
              }
            : c
        )
      );
    }

    try {
      if (!existingChatId) {
        const savedChat = await createChatInBackend({
          title: fallbackTitle,
          documentName: docLabel,
          messages: messagesWithUser,
          documentIds: existingDocumentIds,
        });

        persistedChatId = savedChat.id;

        setChats((prev) =>
          prev.map((c) => (c.id === tempChatId ? savedChat : c))
        );

        if (activeChatIdRef.current === tempChatId) {
          setActiveChatId(savedChat.id);
        }
      } else {
        const updatedChat = await updateChatInBackend(existingChatId, {
          messages: messagesWithUser,
        });

        setChats((prev) =>
          prev.map((c) => (c.id === existingChatId ? updatedChat : c))
        );
      }

      let uploadedDocuments = [];
      let uploadedImages = [];

      const docItems = attachments.filter((item) => item.kind !== 'image');
      const imgItems = attachments.filter((item) => item.kind === 'image');

      if (docItems.length > 0) {
        if (requestId === activeRequestIdRef.current) {
          setLoadingStage('uploading');
        }
        uploadedDocuments = await handleUploadDocuments(
          docItems.map((item) => item.file),
          { skipPostUploadAction: true, throwOnError: true }
        );
      }

      if (imgItems.length > 0) {
        if (requestId === activeRequestIdRef.current) {
          setLoadingStage('preparing_image');
        }
        uploadedImages = await uploadChatImages(
          imgItems.map((item) => item.file),
          persistedChatId
        );
      }

      const documentIds = [
        ...new Set([
          ...existingDocumentIds,
          ...uploadedDocuments.map((doc) => doc.id),
        ]),
      ];

      // Use newly uploaded images, or automatically reuse recent authorized images on follow-ups
      const newImageIds = uploadedImages.map((img) => img.id);
      const imageIds =
        newImageIds.length > 0
          ? newImageIds
          : resolveFollowUpImageIds(trimmedText, messages);

      if (requestId === activeRequestIdRef.current) {
        setSelectedDocumentIds(documentIds);
      }

      const resolvedDocName =
        uploadedDocuments[0]?.name ||
        resolveDocumentLabel(documentIds, existingChat?.documentName);

      if (requestId === activeRequestIdRef.current) {
        setAskingHasDocs(documentIds.length > 0);
      }

      // Attach server-assigned imageIds back onto the user message metadata
      let imgCursor = 0;
      const hydratedAttachments = attachmentMeta.map((att) => {
        if (att.kind === 'image' && uploadedImages[imgCursor]) {
          const uploaded = uploadedImages[imgCursor++];
          return {
            name: att.name,
            size: att.size,
            kind: 'image',
            imageId: uploaded.id,
            mimeType: uploaded.mimeType,
            width: uploaded.width,
            height: uploaded.height,
          };
        }
        return {
          name: att.name,
          size: att.size,
          kind: att.kind,
        };
      });

      const userMessageScoped = {
        ...userMessage,
        attachments: hydratedAttachments,
        documentIds,
        imageIds,
      };
      const messagesWithScopedUser = [...messages, userMessageScoped];
      baseMessagesForStop = messagesWithScopedUser;
      activeDocumentIdsForStop = documentIds;
      activeImageIdsForStop = imageIds;

      const chatWithDocuments = await updateChatInBackend(persistedChatId, {
        documentIds,
        documentName: resolvedDocName,
        ...(uploadedDocuments.length > 0 || uploadedImages.length > 0
          ? { messages: messagesWithScopedUser }
          : {}),
      });

      setChats((prev) =>
        prev.map((c) => (c.id === persistedChatId ? chatWithDocuments : c))
      );

      if (!trimmedText && imageIds.length === 0) {
        if (requestId === activeRequestIdRef.current) {
          setMessages(messagesWithScopedUser);
        }
        return;
      }

      if (requestId === activeRequestIdRef.current) {
        setLoadingStage(
          imageIds.length > 0
            ? 'analyzing_image'
            : documentIds.length > 0
              ? 'searching'
              : 'thinking'
        );
      }

      streamedAssistantId = `msg-assistant-${Date.now()}`;
      const result = await streamRagAnswer(
        trimmedText,
        historyForRequest,
        documentIds,
        {
          imageIds,
          signal: askController.signal,
          onStatus: (stage) => {
            if (requestId === activeRequestIdRef.current) {
              setLoadingStage(stage);
            }
          },
          onDelta: (_delta, accumulated) => {
            streamedText = accumulated;
            if (requestId !== activeRequestIdRef.current) return;
            setMessages((prev) => {
              const existingIdx = prev.findIndex(
                (m) => m.id === streamedAssistantId
              );
              const liveMsg = {
                id: streamedAssistantId,
                role: 'assistant',
                content: accumulated,
                versions: [accumulated],
                activeVersionIndex: 0,
                documentIds,
                imageIds,
                userMessageId: userMessage.id,
                isStreaming: true,
                timestamp: 'Just now',
              };
              if (existingIdx >= 0) {
                const copy = prev.slice();
                copy[existingIdx] = liveMsg;
                return copy;
              }
              return [...prev, liveMsg];
            });
          },
        }
      );

      const finalAnswer = (result.answer || streamedText).trim();
      if (!finalAnswer) {
        if (requestId === activeRequestIdRef.current) {
          setMessages(messagesWithScopedUser);
        }
        return;
      }

      const assistantMessage = {
        id: streamedAssistantId,
        role: 'assistant',
        content: finalAnswer,
        versions: [finalAnswer],
        activeVersionIndex: 0,
        documentIds,
        imageIds,
        userMessageId: userMessage.id,
        timestamp: 'Just now',
      };

      const completedMessages = [...messagesWithScopedUser, assistantMessage];

      if (requestId === activeRequestIdRef.current) {
        setMessages(completedMessages);
      }

      const updatedChat = await updateChatInBackend(persistedChatId, {
        messages: completedMessages,
      });

      setChats((prev) =>
        prev.map((c) => (c.id === persistedChatId ? updatedChat : c))
      );

      if (studyAction && !result.cancelled) {
        await saveStudyMaterialIfNeeded({
          studyAction,
          content: finalAnswer,
          documentIds,
          documentName: resolvedDocName,
          chatId: persistedChatId,
          sourceMessageId: userMessage.id,
        });
      }
    } catch (error) {
      if (error?.name === 'AbortError' || askController.signal.aborted) {
        const partial = streamedText.trim();
        if (partial && streamedAssistantId) {
          const partialMsg = {
            id: streamedAssistantId,
            role: 'assistant',
            content: partial,
            versions: [partial],
            activeVersionIndex: 0,
            documentIds: activeDocumentIdsForStop,
            imageIds: activeImageIdsForStop,
            userMessageId: userMessage.id,
            timestamp: 'Just now',
          };
          const partialMessages = [...baseMessagesForStop, partialMsg];
          if (requestId === activeRequestIdRef.current) {
            setMessages(partialMessages);
          }
          if (persistedChatId) {
            try {
              const updatedChat = await updateChatInBackend(persistedChatId, {
                messages: partialMessages,
              });
              setChats((prev) =>
                prev.map((c) => (c.id === persistedChatId ? updatedChat : c))
              );
            } catch {
              // Ignore persistence failure during cancellation
            }
          }
        } else if (requestId === activeRequestIdRef.current) {
          setMessages(baseMessagesForStop);
        }
        return;
      }

      console.error('AI request error:', error);

      if (!persistedChatId) {
        setChats((prev) => prev.filter((c) => c.id !== tempChatId));

        if (activeChatIdRef.current === tempChatId) {
          setActiveChatId(null);
        }
      }

      const errorMessage = {
        id: `msg-error-${Date.now()}`,
        role: 'assistant',
        content:
          error.message || 'Something went wrong while contacting DocuMind.',
        isError: true,
        retryQuestion: trimmedText || null,
        retryHistory: historyForRequest,
        studyAction,
        retrySourceMessageId: userMessage.id,
        timestamp: 'Just now',
      };

      const messagesWithError = [...messagesWithUser, errorMessage];

      if (requestId === activeRequestIdRef.current) {
        setMessages(messagesWithError);
      }
    } finally {
      if (requestId === activeRequestIdRef.current) {
        askAbortRef.current = null;
        setIsAsking(false);
        setLoadingStage(null);
        setAskingStartedAt(null);
      }
    }
  };

  const handleRetryPrompt = async (
    errorMsgId,
    question,
    historyForRequest,
    studyAction = null,
    sourceMessageId = null
  ) => {
    if (!question || isAsking) return;

    const baseMessages = messages.filter((msg) => msg.id !== errorMsgId);
    const requestId = ++activeRequestIdRef.current;
    askAbortRef.current?.abort();
    const askController = new AbortController();
    askAbortRef.current = askController;
    const streamedAssistantId = `msg-assistant-${Date.now()}`;
    let streamedText = '';

    let targetChatId = activeChatId;
    const currentChat = chats.find((c) => c.id === targetChatId);
    const retryDocumentIds = [...selectedDocumentIds];
    const retryDocName = resolveDocumentLabel(
      retryDocumentIds,
      currentChat?.documentName
    );

    setMessages(baseMessages);
    setIsAsking(true);
    setAskingHasDocs(retryDocumentIds.length > 0);
    setAskingStartedAt(Date.now());
    setLoadingStage(retryDocumentIds.length > 0 ? 'searching' : 'thinking');

    try {
      if (!targetChatId || String(targetChatId).startsWith('temp-chat-')) {
        const savedChat = await createChatInBackend({
          title: question,
          documentName: retryDocName,
          messages: baseMessages,
          documentIds: retryDocumentIds,
        });
        targetChatId = savedChat.id;
        setChats((prev) => [savedChat, ...prev]);
        if (requestId === activeRequestIdRef.current) {
          setActiveChatId(savedChat.id);
        }
      }

      const result = await streamRagAnswer(
        question,
        historyForRequest || [],
        retryDocumentIds,
        {
          signal: askController.signal,
          onStatus: (stage) => {
            if (requestId === activeRequestIdRef.current) {
              setLoadingStage(stage);
            }
          },
          onDelta: (_delta, accumulated) => {
            streamedText = accumulated;
            if (requestId !== activeRequestIdRef.current) return;
            setMessages((prev) => {
              const idx = prev.findIndex((m) => m.id === streamedAssistantId);
              const liveMsg = {
                id: streamedAssistantId,
                role: 'assistant',
                content: accumulated,
                versions: [accumulated],
                activeVersionIndex: 0,
                documentIds: retryDocumentIds,
                ...(sourceMessageId ? { userMessageId: sourceMessageId } : {}),
                isStreaming: true,
                timestamp: 'Just now',
              };
              if (idx >= 0) {
                const copy = prev.slice();
                copy[idx] = liveMsg;
                return copy;
              }
              return [...prev, liveMsg];
            });
          },
        }
      );

      const finalAnswer = (result.answer || streamedText).trim();
      if (!finalAnswer) {
        if (requestId === activeRequestIdRef.current) {
          setMessages(baseMessages);
        }
        return;
      }

      const assistantMessage = {
        id: streamedAssistantId,
        role: 'assistant',
        content: finalAnswer,
        versions: [finalAnswer],
        activeVersionIndex: 0,
        documentIds: retryDocumentIds,
        ...(sourceMessageId ? { userMessageId: sourceMessageId } : {}),
        timestamp: 'Just now',
      };
      const completedMessages = [...baseMessages, assistantMessage];

      if (requestId === activeRequestIdRef.current) {
        setMessages(completedMessages);
      }

      const updatedChat = await updateChatInBackend(targetChatId, {
        messages: completedMessages,
      });
      setChats((prev) =>
        prev.map((c) => (c.id === targetChatId ? updatedChat : c))
      );

      if (studyAction && !result.cancelled) {
        await saveStudyMaterialIfNeeded({
          studyAction,
          content: finalAnswer,
          documentIds: retryDocumentIds,
          documentName: retryDocName,
          chatId: targetChatId,
          sourceMessageId,
        });
      }
    } catch (error) {
      if (error?.name === 'AbortError' || askController.signal.aborted) {
        const partial = streamedText.trim();
        if (partial) {
          const partialMsg = {
            id: streamedAssistantId,
            role: 'assistant',
            content: partial,
            versions: [partial],
            activeVersionIndex: 0,
            documentIds: retryDocumentIds,
            ...(sourceMessageId ? { userMessageId: sourceMessageId } : {}),
            timestamp: 'Just now',
          };
          const partialMessages = [...baseMessages, partialMsg];
          if (requestId === activeRequestIdRef.current) {
            setMessages(partialMessages);
          }
          if (targetChatId) {
            try {
              const updatedChat = await updateChatInBackend(targetChatId, {
                messages: partialMessages,
              });
              setChats((prev) =>
                prev.map((c) => (c.id === targetChatId ? updatedChat : c))
              );
            } catch {
              // Ignore persistence error during cancellation
            }
          }
        } else if (requestId === activeRequestIdRef.current) {
          setMessages(baseMessages);
        }
        return;
      }

      console.error('AI retry error:', error);
      const errorMessage = {
        id: `msg-error-${Date.now()}`,
        role: 'assistant',
        content:
          error.message || 'Something went wrong while contacting DocuMind.',
        isError: true,
        retryQuestion: question,
        retryHistory: historyForRequest || [],
        studyAction,
        retrySourceMessageId: sourceMessageId,
        timestamp: 'Just now',
      };
      const messagesWithError = [...baseMessages, errorMessage];
      if (requestId === activeRequestIdRef.current) {
        setMessages(messagesWithError);
      }
    } finally {
      if (requestId === activeRequestIdRef.current) {
        askAbortRef.current = null;
        setIsAsking(false);
        setLoadingStage(null);
        setAskingStartedAt(null);
      }
    }
  };

  const setAssistantRegenerationError = (assistantMsgId, messageText) => {
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === assistantMsgId
          ? { ...msg, regenerationError: messageText }
          : msg
      )
    );
  };

  const handleRegenerateMessage = async (assistantMsgId) => {
    if (isAsking || regeneratingMessageId) return;

    const currentMessages = messagesRef.current;
    const assistantIndex = currentMessages.findIndex(
      (msg) =>
        msg.id === assistantMsgId &&
        msg.role === 'assistant' &&
        !msg.isError
    );
    if (assistantIndex < 0) return;

    const targetAssistantMsg = currentMessages[assistantIndex];
    const targetChatId = activeChatIdRef.current;
    const currentChat = chatsRef.current.find((c) => c.id === targetChatId);

    // 1. Locate the corresponding user question
    let userIndex = -1;
    if (targetAssistantMsg.userMessageId) {
      userIndex = currentMessages.findIndex(
        (msg) =>
          msg.id === targetAssistantMsg.userMessageId && msg.role === 'user'
      );
    }
    if (userIndex < 0) {
      for (let i = assistantIndex - 1; i >= 0; i -= 1) {
        if (currentMessages[i].role === 'user') {
          userIndex = i;
          break;
        }
      }
    }

    if (userIndex < 0 || userIndex >= assistantIndex) {
      setAssistantRegenerationError(
        assistantMsgId,
        'Unable to locate the original question for this response.'
      );
      return;
    }

    const originalUserMsg = currentMessages[userIndex];
    const questionText = (originalUserMsg.content || '').trim();
    if (!questionText) {
      setAssistantRegenerationError(
        assistantMsgId,
        'Original question text could not be recovered for regeneration.'
      );
      return;
    }

    // 2. Recover exact document scope safely without guessing on ambiguous legacy chats
    let resolvedDocIds = null;
    if (Array.isArray(targetAssistantMsg.documentIds)) {
      resolvedDocIds = targetAssistantMsg.documentIds.map((id) => String(id));
    } else if (Array.isArray(originalUserMsg.documentIds)) {
      resolvedDocIds = originalUserMsg.documentIds.map((id) => String(id));
    } else {
      const chatDocIds = Array.isArray(currentChat?.documentIds)
        ? currentChat.documentIds.map((id) => String(id))
        : [];
      const userAttachments = originalUserMsg.attachments || [];
      const totalUserTurns = currentMessages.filter(
        (msg) => msg.role === 'user'
      ).length;

      if (chatDocIds.length === 0 && userAttachments.length === 0) {
        resolvedDocIds = [];
      } else if (chatDocIds.length === 1 && totalUserTurns <= 1) {
        resolvedDocIds = [chatDocIds[0]];
      } else {
        setAssistantRegenerationError(
          assistantMsgId,
          'Original document scope was not recorded for this earlier message, so Retry cannot safely determine which documents to query.'
        );
        return;
      }
    }

    // 3. Check whether any originally scoped documents were deleted
    if (documentsLoaded && resolvedDocIds.length > 0) {
      const missingDoc = resolvedDocIds.some(
        (docId) => !documents.some((doc) => doc.id === docId)
      );
      if (missingDoc) {
        setAssistantRegenerationError(
          assistantMsgId,
          'The document originally used for this answer has been deleted or is unavailable.'
        );
        return;
      }
    }

    // 4. Build history strictly BEFORE the original user question using selected versions
    const priorHistory = currentMessages
      .slice(0, userIndex)
      .filter((msg) => !msg.isError)
      .map((msg) => ({
        role: msg.role,
        content: getMessageVersionInfo(msg).displayedContent,
      }))
      .filter((msg) => msg.content.trim().length > 0);

    const requestEpoch = ++regenRequestIdRef.current;
    regenAbortRef.current?.abort();
    const controller = new AbortController();
    regenAbortRef.current = controller;

    setRegeneratingMessageId(assistantMsgId);
    setAssistantRegenerationError(assistantMsgId, '');

    const resolvedImageIds = Array.isArray(targetAssistantMsg.imageIds)
      ? targetAssistantMsg.imageIds.map((id) => String(id))
      : Array.isArray(originalUserMsg.imageIds)
        ? originalUserMsg.imageIds.map((id) => String(id))
        : [];

    try {
      const result = await streamRagAnswer(
        questionText,
        priorHistory,
        resolvedDocIds,
        { imageIds: resolvedImageIds, signal: controller.signal }
      );
      const freshAnswer = (result.answer || '').trim();

      if (
        controller.signal.aborted ||
        result.cancelled ||
        requestEpoch !== regenRequestIdRef.current ||
        activeChatIdRef.current !== targetChatId
      ) {
        return;
      }

      if (!freshAnswer) {
        setAssistantRegenerationError(
          assistantMsgId,
          'The AI returned an empty response. Please try again.'
        );
        return;
      }

      const latestMessages =
        targetChatId && chatsRef.current.find((c) => c.id === targetChatId)?.messages
          ? chatsRef.current.find((c) => c.id === targetChatId).messages
          : messagesRef.current;

      const updatedMessages = latestMessages.map((msg) => {
        if (msg.id !== assistantMsgId) return msg;
        const { versions: existingVersions } = getMessageVersionInfo(msg);
        const baseVersions =
          Array.isArray(existingVersions) && existingVersions.length > 0
            ? existingVersions
            : [msg.content || ''];
        const nextVersions = [...baseVersions, freshAnswer];
        const nextIndex = nextVersions.length - 1;

        return {
          ...msg,
          content: freshAnswer,
          versions: nextVersions,
          activeVersionIndex: nextIndex,
          documentIds: resolvedDocIds,
          userMessageId: originalUserMsg.id,
          regenerationError: '',
        };
      });

      if (targetChatId && !String(targetChatId).startsWith('temp-chat-')) {
        const persistedChat = await updateChatInBackend(targetChatId, {
          messages: updatedMessages,
        });

        if (
          controller.signal.aborted ||
          requestEpoch !== regenRequestIdRef.current ||
          activeChatIdRef.current !== targetChatId
        ) {
          return;
        }

        setChats((prev) =>
          prev.map((c) => (c.id === targetChatId ? persistedChat : c))
        );
        setMessages(persistedChat.messages);
      } else {
        setMessages(updatedMessages);
      }
    } catch (error) {
      if (
        error?.name === 'AbortError' ||
        requestEpoch !== regenRequestIdRef.current ||
        activeChatIdRef.current !== targetChatId
      ) {
        return;
      }

      console.error('Message regeneration error:', error);
      setAssistantRegenerationError(
        assistantMsgId,
        error.message || 'Failed to regenerate response. Please try again.'
      );
    } finally {
      if (requestEpoch === regenRequestIdRef.current) {
        regenAbortRef.current = null;
        setRegeneratingMessageId(null);
      }
    }
  };

  const handleSwitchMessageVersion = async (assistantMsgId, nextVersionIndex) => {
    if (isAsking || regeneratingMessageId) return;

    const targetChatId = activeChatIdRef.current;
    const currentMessages = messagesRef.current;
    const targetMsg = currentMessages.find(
      (msg) => msg.id === assistantMsgId && msg.role === 'assistant'
    );
    if (!targetMsg || !Array.isArray(targetMsg.versions)) return;
    if (nextVersionIndex < 0 || nextVersionIndex >= targetMsg.versions.length) {
      return;
    }

    const selectedContent = targetMsg.versions[nextVersionIndex];
    const updatedMessages = currentMessages.map((msg) =>
      msg.id === assistantMsgId
        ? {
            ...msg,
            content: selectedContent,
            activeVersionIndex: nextVersionIndex,
            regenerationError: '',
          }
        : msg
    );

    setMessages(updatedMessages);
    if (targetChatId) {
      setChats((prev) =>
        prev.map((c) =>
          c.id === targetChatId
            ? { ...c, messages: updatedMessages, preview: selectedContent }
            : c
        )
      );
    }

    if (targetChatId && !String(targetChatId).startsWith('temp-chat-')) {
      try {
        const persistedChat = await updateChatInBackend(targetChatId, {
          messages: updatedMessages,
        });
        setChats((prev) =>
          prev.map((c) => (c.id === targetChatId ? persistedChat : c))
        );
      } catch (error) {
        console.error('Failed to persist selected version:', error);
      }
    }
  };

  const handleSelectChat = (chatId) => {
    const targetChat = chats.find((c) => c.id === chatId);
    if (!targetChat) return;

    cancelActiveAsk();
    cancelRegeneration();
    setActiveChatId(targetChat.id);
    setSelectedDocumentIds(
      Array.isArray(targetChat.documentIds) ? targetChat.documentIds : []
    );
    setMessages(Array.isArray(targetChat.messages) ? targetChat.messages : []);
    navigate('/');
  };

  const handleNewChat = () => {
    cancelActiveAsk();
    cancelRegeneration();
    setMessages([]);
    setActiveChatId(null);
    setSelectedDocumentIds([]);
  };

  const handleSelectExistingDocument = (docId) => {
    setSelectedDocumentIds((prev) =>
      prev.includes(docId)
        ? prev.filter((id) => id !== docId)
        : [...prev, docId]
    );
  };

  const handleRemoveSelectedDocument = (docId) => {
    setSelectedDocumentIds((prev) => prev.filter((id) => id !== docId));
  };

  const handleStudyWithDoc = (doc) => {
    cancelActiveAsk();
    cancelRegeneration();
    setMessages([]);
    setActiveChatId(null);
    setSelectedDocumentIds([doc.id]);
    setDraftPrompt(`Help me understand key concepts from "${doc.name}": `);
    navigate('/');
  };

  const pageTitle = ROUTE_TITLES[location.pathname] ?? '';

  const handleCopyLatestResponse = useCallback(() => {
    const latestAssistant = [...messagesRef.current]
      .reverse()
      .find(
        (msg) =>
          msg.role === 'assistant' && !msg.isError && !msg.isStreaming
      );
    if (!latestAssistant) return;
    const { displayedContent } = getMessageVersionInfo(latestAssistant);
    const cleanText = getCleanResponseText(displayedContent);
    if (!cleanText.trim()) return;
    navigator.clipboard?.writeText?.(cleanText)?.catch?.(() => {});
  }, []);

  const handleRetryLatestResponse = useCallback(() => {
    if (isAsking || regeneratingMessageId) return;
    const latestAssistant = [...messagesRef.current]
      .reverse()
      .find(
        (msg) =>
          msg.role === 'assistant' && !msg.isError && !msg.isStreaming
      );
    if (!latestAssistant) return;
    handleRegenerateMessage(latestAssistant.id);
  }, [isAsking, regeneratingMessageId]);

  useKeyboardShortcuts({
    enabled: settings.shortcutsEnabled !== false,
    handlers: {
      onNewChat: () => {
        handleNewChat();
        navigate('/');
        requestAnimationFrame(() => homeActionsRef.current?.focusInput?.());
      },
      onToggleSidebar: () => setIsSidebarOpen((prev) => !prev),
      onOpenSearch: () => setIsSearchOpen(true),
      onOpenSettings: () => navigate('/settings'),
      onOpenShortcuts: () =>
        navigate('/settings?section=shortcuts', {
          state: { category: 'shortcuts', focusKey: Date.now() },
        }),
      onNavigateHome: () => navigate('/'),
      onNavigateDocuments: () => navigate('/documents'),
      onNavigateMaterials: () => navigate('/materials'),
      onNavigateHistory: () => navigate('/history'),
      onFocusInput: () => {
        if (location.pathname !== '/') {
          navigate('/');
        }
        requestAnimationFrame(() => homeActionsRef.current?.focusInput?.());
      },
      onCopyLatest: handleCopyLatestResponse,
      onRetryLatest: handleRetryLatestResponse,
      onStopGeneration: handleStopGenerating,
      onScrollLatest: () => homeActionsRef.current?.scrollToLatest?.(),
      onScrollFirst: () => homeActionsRef.current?.scrollToFirst?.(),
      onUploadPdf: () => {
        if (location.pathname !== '/') {
          navigate('/');
        }
        requestAnimationFrame(() =>
          homeActionsRef.current?.openDocumentPicker?.()
        );
      },
      onOpenLibrary: () => {
        if (location.pathname !== '/') {
          navigate('/');
        }
        requestAnimationFrame(() =>
          homeActionsRef.current?.openLibraryMenu?.()
        );
      },
      onZoomIn: handleZoomIn,
      onZoomOut: handleZoomOut,
      onZoomReset: handleZoomReset,
      onToggleFullscreen: () => {
        window.documindDesktop?.toggleFullscreen?.()?.catch?.(() => {});
      },
    },
  });

  return (
    <div
      className={`app-shell ${
        settings.compactLists ? 'app-shell--compact' : ''
      }`}
    >
      <Sidebar
        isOpen={isSidebarOpen}
        isMobile={isMobile}
        onClose={() => setIsSidebarOpen(false)}
        pinnedCount={pinnedCount}
        chats={chats}
        activeChatId={activeChatId}
        onSelectChat={handleSelectChat}
        onDeleteChat={handleDeleteChat}
        onGoHome={handleNewChat}
      />

      <div className="app-main">
        <TopBar
          isSidebarOpen={isSidebarOpen}
          onOpenSidebar={() => setIsSidebarOpen(true)}
          pageTitle={pageTitle}
          systemStatus={systemStatus}
          onRefreshStatus={fetchSystemHealth}
          onSignOut={handleSignOut}
          onOpenAvatarManager={handleOpenAvatarManager}
        />

        <main className="app-content">
          <Routes>
            <Route
              path="/"
              element={
                <HomePage
                  documents={documents}
                  selectedDocumentIds={selectedDocumentIds}
                  onSelectExistingDocument={handleSelectExistingDocument}
                  onRemoveSelectedDocument={handleRemoveSelectedDocument}
                  messages={messages}
                  draftPrompt={draftPrompt}
                  onDraftPromptChange={setDraftPrompt}
                  onSubmitStudyPrompt={handleSubmitStudyPrompt}
                  onRetryPrompt={handleRetryPrompt}
                  onRegenerateMessage={handleRegenerateMessage}
                  onSwitchMessageVersion={handleSwitchMessageVersion}
                  onStopGenerating={handleStopGenerating}
                  homeActionsRef={homeActionsRef}
                  activeChatId={activeChatId}
                  isAsking={isAsking}
                  askingHasDocs={askingHasDocs}
                  regeneratingMessageId={regeneratingMessageId}
                  loadingStage={loadingStage}
                  askingStartedAt={askingStartedAt}
                  reducedMotion={resolvedReducedMotion}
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
                  onDeleteDocument={handleDeleteDocument}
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
            <Route
              path="/materials"
              element={
                <StudyMaterialsPage
                  materials={studyMaterials}
                  chats={chats}
                  isLoading={isMaterialsLoading}
                  loadError={materialsLoadError}
                  onRefresh={() => fetchStudyMaterials()}
                  onDeleteMaterial={handleDeleteStudyMaterial}
                  onOpenChat={handleSelectChat}
                />
              }
            />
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
                  onClearChats={() => {
                    setChats([]);
                    setMessages([]);
                    setActiveChatId(null);
                  }}
                  onClearDocuments={() => {
                    setDocuments([]);
                    setSelectedDocumentIds([]);
                    setActiveDoc(null);
                  }}
                  onOpenAvatarManager={handleOpenAvatarManager}
                  zoomPercent={zoomPercent}
                  onZoomIn={handleZoomIn}
                  onZoomOut={handleZoomOut}
                  onZoomReset={handleZoomReset}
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

      <AvatarManager
        isOpen={avatarManagerState.open}
        anchorRect={avatarManagerState.anchorRect}
        onClose={handleCloseAvatarManager}
      />

      <ChatSearchModal
        isOpen={isSearchOpen}
        chats={chats}
        onSelectChat={handleSelectChat}
        onNewChat={() => {
          handleNewChat();
          navigate('/');
        }}
        onClose={() => setIsSearchOpen(false)}
      />

      {isElectronEnvironment() && (
        <ZoomIndicator
          visible={zoomIndicatorVisible}
          zoomPercent={zoomPercent}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onZoomReset={handleZoomReset}
        />
      )}
    </div>
  );
}

export default function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route
        element={
          <PublicOnlyRoute>
            <AuthLayout />
          </PublicOnlyRoute>
        }
      >
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
      </Route>
      <Route
        path="*"
        element={
          <ProtectedRoute>
            <WorkspaceShell key={user?.id || 'workspace'} />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}
