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
    lastActivityAt: activitySource ? new Date(activitySource).getTime() : Date.now(),
    messageCount: msgs.length,
    pinned: Boolean(chat.pinned),
    preview: getChatPreview(msgs, chat.title),
    messages: msgs,
  };
}

function toPersistableMessages(msgs) {
  return msgs
    .filter((msg) => !msg.isError)
    .map(({ id, role, content, attachments, timestamp }) => ({
      id,
      role,
      content: content || '',
      ...(attachments && attachments.length > 0 ? { attachments } : {}),
      timestamp: timestamp || 'Just now',
    }));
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

  const [messages, setMessages] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [selectedDocumentIds, setSelectedDocumentIds] = useState([]);
  const [isAsking, setIsAsking] = useState(false);
  const [loadingStage, setLoadingStage] = useState(null);
  const [askingStartedAt, setAskingStartedAt] = useState(null);
  const [isQuickUploading, setIsQuickUploading] = useState(false);
  const [systemStatus, setSystemStatus] = useState({
    checking: true,
    backend: false,
    database: 'disconnected',
    ollama: 'disconnected',
    model: null,
  });
  const activeRequestIdRef = useRef(0);
  const activeChatIdRef = useRef(null);
  activeChatIdRef.current = activeChatId;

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

  // Fetch persistent conversations from backend
  useEffect(() => {
    const fetchChats = async () => {
      try {
        const response = await fetch('http://localhost:5000/api/chats');
        if (!response.ok) {
          throw new Error('Failed to fetch conversations');
        }

        const data = await response.json();
        const formattedChats = (data.chats || []).map(formatChatRecord);
        setChats(formattedChats);
      } catch (error) {
        console.error('Error fetching chats:', error);
      }
    };

    fetchChats();
  }, []);

  const fetchSystemHealth = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:5000/api/health', {
        signal: AbortSignal.timeout(3500),
      });
      if (!response.ok) {
        throw new Error('Health check failed');
      }
      const data = await response.json();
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
      const response = await fetch(`http://localhost:5000/api/chats/${chatId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinned: nextPinned }),
      });

      if (!response.ok) {
        throw new Error('Failed to update pinned state.');
      }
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
    const response = await fetch(`http://localhost:5000/api/chats/${chatId}`, {
      method: 'DELETE',
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || 'Failed to delete conversation.');
    }

    setChats((prev) => prev.filter((chat) => chat.id !== chatId));

    if (activeChatIdRef.current === chatId) {
      activeRequestIdRef.current += 1;
      setIsAsking(false);
      setMessages([]);
      setActiveChatId(null);
      navigate('/');
    }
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

  const handleDeleteDocument = async (docId) => {
    const response = await fetch(
      `http://localhost:5000/api/documents/${docId}`,
      {
        method: 'DELETE',
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || 'Failed to delete document.');
    }

    setDocuments((prev) => prev.filter((doc) => doc.id !== docId));
    setSelectedDocumentIds((prev) => prev.filter((id) => id !== docId));
    setActiveDoc((prev) => (prev && prev.id === docId ? null : prev));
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
    const response = await fetch('http://localhost:5000/api/chats', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title,
        documentName,
        messages: toPersistableMessages(msgs),
        documentIds,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.chat) {
      throw new Error(data.message || 'Failed to save conversation.');
    }

    return formatChatRecord(data.chat);
  };

  const updateChatInBackend = async (
    chatId,
    { messages: msgs, documentName, documentIds }
  ) => {
    const response = await fetch(`http://localhost:5000/api/chats/${chatId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...(msgs !== undefined
          ? { messages: toPersistableMessages(msgs) }
          : {}),
        ...(documentName ? { documentName } : {}),
        ...(documentIds !== undefined ? { documentIds } : {}),
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.chat) {
      throw new Error(data.message || 'Failed to update conversation.');
    }

    return formatChatRecord(data.chat);
  };


  const requestRagAnswer = async (question, historyForRequest, documentIds = []) => {
    const response = await fetch('http://localhost:5000/api/ai/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        question,
        history: historyForRequest,
        documentIds,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'AI request failed.');
    }

    return data.answer;
  };

const handleSubmitStudyPrompt = async ({ text, attachments }) => {
    const trimmedText = (text || '').trim();
    if (!trimmedText && attachments.length === 0) return;

    const attachmentMeta = attachments.map((item) => ({
      name: item.name,
      size: item.size,
      kind: item.kind,
    }));

    const historyForRequest = messages
      .filter((msg) => !msg.isError && msg.content.trim().length > 0)
      .map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

    const userMessage = {
      id: `msg-user-${Date.now()}`,
      role: 'user',
      content: trimmedText,
      attachments: attachmentMeta,
      timestamp: 'Just now',
    };

    const messagesWithUser = [...messages, userMessage];

    const fallbackTitle =
      trimmedText ||
      (attachmentMeta.length > 0
        ? `Uploaded ${attachmentMeta.map((f) => f.name).join(', ')}`
        : 'Study conversation');

    const docLabel =
      attachmentMeta.length > 0
        ? attachmentMeta[0].name
        : 'General Study Workspace';

    const requestId = ++activeRequestIdRef.current;
    const existingChatId = activeChatId;
    const existingChat = chats.find((c) => c.id === existingChatId);

    const tempChatId = existingChatId || `temp-chat-${Date.now()}`;
    let persistedChatId = existingChatId;

    // Preserve documents already associated with this conversation or pre-selected on Home
    const existingDocumentIds = existingChat
      ? existingChat.documentIds || []
      : selectedDocumentIds;

    setMessages(messagesWithUser);
    setIsAsking(true);
    setAskingStartedAt(Date.now());
    setLoadingStage('preparing');

    if (!existingChatId) {
      setActiveChatId(tempChatId);

      setChats((prev) => [
        {
          id: tempChatId,
          title: fallbackTitle,
          documentName: docLabel,
          documentIds: [],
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
      // Create a new chat or save the latest user message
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

      // Upload newly attached PDFs
      let uploadedDocuments = [];

      if (attachments.length > 0) {
        if (requestId === activeRequestIdRef.current) {
          setLoadingStage('uploading');
        }
        uploadedDocuments = await handleUploadDocuments(
          attachments.map((item) => item.file),
          { skipPostUploadAction: true, throwOnError: true }
        );
      }

      // Combine previously saved IDs with newly uploaded PDF IDs
      const documentIds = [
        ...new Set([
          ...existingDocumentIds,
          ...uploadedDocuments.map((doc) => doc.id),
        ]),
      ];

      if (requestId === activeRequestIdRef.current) {
        setSelectedDocumentIds(documentIds);
      }

      // Persist the complete document list for this conversation
      const chatWithDocuments = await updateChatInBackend(persistedChatId, {
        documentIds,
      });

      setChats((prev) =>
        prev.map((c) =>
          c.id === persistedChatId ? chatWithDocuments : c
        )
      );

      if (!trimmedText) return;

      if (requestId === activeRequestIdRef.current) {
        setLoadingStage('requesting');
      }

      // Ask using all PDFs associated with this conversation
      const answer = await requestRagAnswer(
        trimmedText,
        historyForRequest,
        documentIds
      );

      const assistantMessage = {
        id: `msg-assistant-${Date.now()}`,
        role: 'assistant',
        content: answer,
        timestamp: 'Just now',
      };

      const completedMessages = [...messagesWithUser, assistantMessage];

      const updatedChat = await updateChatInBackend(persistedChatId, {
        messages: completedMessages,
      });

      setChats((prev) =>
        prev.map((c) => (c.id === persistedChatId ? updatedChat : c))
      );

      if (requestId === activeRequestIdRef.current) {
        setMessages(completedMessages);
      }
    } catch (error) {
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
        timestamp: 'Just now',
      };

      const messagesWithError = [...messagesWithUser, errorMessage];

      if (requestId === activeRequestIdRef.current) {
        setMessages(messagesWithError);
      }
    } finally {
      if (requestId === activeRequestIdRef.current) {
        setIsAsking(false);
        setLoadingStage(null);
        setAskingStartedAt(null);
      }
    }
};

  const handleRetryPrompt = async (errorMsgId, question, historyForRequest) => {
    if (!question || isAsking) return;

    const baseMessages = messages.filter((msg) => msg.id !== errorMsgId);
    const requestId = ++activeRequestIdRef.current;
    let targetChatId = activeChatId;
    const currentChat = chats.find((c) => c.id === targetChatId);
    const retryDocumentIds = currentChat?.documentIds || selectedDocumentIds;

    setMessages(baseMessages);
    setIsAsking(true);
    setAskingStartedAt(Date.now());
    setLoadingStage('requesting');

    try {
      if (!targetChatId || String(targetChatId).startsWith('temp-chat-')) {
        const savedChat = await createChatInBackend({
          title: question,
          documentName: 'General Study Workspace',
          messages: baseMessages,
          documentIds: retryDocumentIds,
        });
        targetChatId = savedChat.id;
        setChats((prev) => [savedChat, ...prev]);
        if (requestId === activeRequestIdRef.current) {
          setActiveChatId(savedChat.id);
        }
      }

      const answer = await requestRagAnswer(
        question,
        historyForRequest || [],
        retryDocumentIds
      );
      const assistantMessage = {
        id: `msg-assistant-${Date.now()}`,
        role: 'assistant',
        content: answer,
        timestamp: 'Just now',
      };
      const completedMessages = [...baseMessages, assistantMessage];

      const updatedChat = await updateChatInBackend(targetChatId, {
        messages: completedMessages,
      });
      setChats((prev) =>
        prev.map((c) => (c.id === targetChatId ? updatedChat : c))
      );

      if (requestId === activeRequestIdRef.current) {
        setMessages(completedMessages);
      }
    } catch (error) {
      console.error('AI retry error:', error);
      const errorMessage = {
        id: `msg-error-${Date.now()}`,
        role: 'assistant',
        content:
          error.message || 'Something went wrong while contacting DocuMind.',
        isError: true,
        retryQuestion: question,
        retryHistory: historyForRequest || [],
        timestamp: 'Just now',
      };
      const messagesWithError = [...baseMessages, errorMessage];
      if (requestId === activeRequestIdRef.current) {
        setMessages(messagesWithError);
      }
    } finally {
      if (requestId === activeRequestIdRef.current) {
        setIsAsking(false);
        setLoadingStage(null);
        setAskingStartedAt(null);
      }
    }
  };

  const handleSelectChat = (chatId) => {
    const targetChat = chats.find((c) => c.id === chatId);
    if (!targetChat) return;

    activeRequestIdRef.current += 1;
    setIsAsking(false);
    setLoadingStage(null);
    setAskingStartedAt(null);
    setActiveChatId(targetChat.id);
    setSelectedDocumentIds(
      Array.isArray(targetChat.documentIds) ? targetChat.documentIds : []
    );
    setMessages(Array.isArray(targetChat.messages) ? targetChat.messages : []);
    navigate('/');
  };

  const handleNewChat = () => {
    activeRequestIdRef.current += 1;
    setIsAsking(false);
    setLoadingStage(null);
    setAskingStartedAt(null);
    setMessages([]);
    setActiveChatId(null);
    setSelectedDocumentIds([]);
  };

  const handleQuickUploadToHome = async (files) => {
    if (!files || files.length === 0 || isQuickUploading) return;
    setIsQuickUploading(true);
    try {
      const uploaded = await handleUploadDocuments(files, {
        skipPostUploadAction: true,
        throwOnError: false,
      });
      if (uploaded.length > 0) {
        setSelectedDocumentIds((prev) => [
          ...new Set([...prev, ...uploaded.map((d) => d.id)]),
        ]);
      }
    } finally {
      setIsQuickUploading(false);
    }
  };

  const handleStudyWithDoc = (doc) => {
    activeRequestIdRef.current += 1;
    setIsAsking(false);
    setLoadingStage(null);
    setAskingStartedAt(null);
    setMessages([]);
    setActiveChatId(null);
    setSelectedDocumentIds([doc.id]);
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
          displayName={settings.displayName}
          systemStatus={systemStatus}
          onRefreshStatus={fetchSystemHealth}
        />

        <main className="app-content">
          <Routes>
            <Route
              path="/"
              element={
                <HomePage
                  documents={documents}
                  selectedDocumentIds={selectedDocumentIds}
                  onSelectDocumentIds={setSelectedDocumentIds}
                  onQuickUpload={handleQuickUploadToHome}
                  isQuickUploading={isQuickUploading}
                  messages={messages}
                  draftPrompt={draftPrompt}
                  onDraftPromptChange={setDraftPrompt}
                  onSubmitStudyPrompt={handleSubmitStudyPrompt}
                  onRetryPrompt={handleRetryPrompt}
                  isAsking={isAsking}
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
                  onClearChats={() => {
                    setChats([]);
                    setMessages([]);
                    setActiveChatId(null);
                  }}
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
