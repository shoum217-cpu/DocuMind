import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  CalendarDays,
  CodeXml,
  FileText,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  ListChecks,
  RotateCcw,
} from 'lucide-react';
import logoImg from '../../logo.png';
import {
  GENERAL_SUGGESTED_ACTIONS,
  SUGGESTED_STUDY_ACTIONS,
} from '../config/studyActions';
import AskInputBox from '../components/AskInputBox';
import MarkdownMessage from '../components/MarkdownMessage';
import AuthenticatedChatImage from '../components/chat/AuthenticatedChatImage';
import ImagePreviewModal from '../components/chat/ImagePreviewModal';
import MessageActions, {
  getCleanResponseText,
  getMessageVersionInfo,
} from '../components/chat/MessageActions';
import './HomePage.css';

const SUGGESTION_ICONS = {
  lightbulb: Lightbulb,
  codeXml: CodeXml,
  calendarDays: CalendarDays,
  listChecks: ListChecks,
  fileText: FileText,
  layers: Layers,
};

function AiLoadingStatus({ stage, startedAt, hasDocumentContext = true }) {
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    startedAt ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0
  );

  useEffect(() => {
    if (!startedAt) {
      setElapsedSeconds(0);
      return undefined;
    }

    setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    const timerId = setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    }, 1000);

    return () => clearInterval(timerId);
  }, [startedAt]);

  let stageLabel = hasDocumentContext
    ? 'Searching your document...'
    : 'Thinking...';
  if (stage === 'preparing') {
    stageLabel = 'Preparing your study session...';
  } else if (stage === 'uploading') {
    stageLabel = 'Uploading and indexing PDF...';
  } else if (stage === 'searching') {
    stageLabel = 'Searching your document...';
  } else if (stage === 'reading') {
    stageLabel = 'Reading relevant sections...';
  } else if (stage === 'writing') {
    stageLabel = 'Writing your answer...';
  } else if (stage === 'preparing_image') {
    stageLabel = 'Preparing image...';
  } else if (stage === 'analyzing_image') {
    stageLabel = 'Analyzing image...';
  } else if (stage === 'thinking') {
    stageLabel = 'Thinking...';
  } else if (stage === 'requesting') {
    if (!hasDocumentContext) {
      stageLabel = elapsedSeconds >= 3 ? 'Writing your answer...' : 'Thinking...';
    } else if (elapsedSeconds >= 5) {
      stageLabel = 'Writing your answer...';
    } else if (elapsedSeconds >= 2) {
      stageLabel = 'Reading relevant sections...';
    } else {
      stageLabel = 'Searching your document...';
    }
  }

  return (
    <div className="chat-thinking" aria-label="Generating response">
      <span className="chat-thinking__dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span className="chat-thinking__text">{stageLabel}</span>
      <span className="chat-thinking__timer">{elapsedSeconds}s</span>
    </div>
  );
}

const ChatMessageItem = memo(function ChatMessageItem({
  msg,
  isBusy,
  isRegenerating,
  isMenuOpen,
  onRetryPrompt,
  onRegenerateMessage,
  onSwitchMessageVersion,
  onToggleMenu,
  onCloseMenu,
  onPreviewImage,
}) {
  if (msg.role === 'user') {
    const imageAttachments = (msg.attachments || []).filter(
      (file) => file.kind === 'image'
    );
    const docAttachments = (msg.attachments || []).filter(
      (file) => file.kind !== 'image'
    );

    return (
      <div className="chat-msg chat-msg--user">
        <div className="chat-bubble chat-bubble--user">
          {imageAttachments.length > 0 && (
            <div className="chat-images">
              {imageAttachments.map((file, idx) => (
                <AuthenticatedChatImage
                  key={`${file.imageId || file.name}-${idx}`}
                  attachment={file}
                  onPreview={onPreviewImage}
                />
              ))}
            </div>
          )}
          {docAttachments.length > 0 && (
            <div className="chat-attachments">
              {docAttachments.map((file, idx) => (
                <span
                  key={`${file.name}-${idx}`}
                  className="chat-attachment-pill"
                >
                  <FileText size={13} />
                  <span>{file.name}</span>
                </span>
              ))}
            </div>
          )}
          {msg.content && <p className="chat-user-text">{msg.content}</p>}
        </div>
      </div>
    );
  }

  const { displayedContent } = getMessageVersionInfo(msg);
  const hasVisibleContent = Boolean(
    getCleanResponseText(displayedContent).trim()
  );

  return (
    <div className="chat-msg chat-msg--assistant">
      <div className="chat-assistant-head">
        <img
          src={logoImg}
          alt="DocuMind"
          className="chat-assistant-avatar"
        />
        <span className="chat-assistant-name">DocuMind</span>
      </div>

      {msg.isError ? (
        <div className="chat-error" role="alert">
          <div className="chat-error__body">
            <AlertCircle size={16} className="chat-error__icon" />
            <span>{msg.content}</span>
          </div>
          {msg.retryQuestion && (
            <button
              type="button"
              className="chat-error__retry"
              onClick={() =>
                onRetryPrompt(
                  msg.id,
                  msg.retryQuestion,
                  msg.retryHistory,
                  msg.studyAction || null,
                  msg.retrySourceMessageId || null
                )
              }
              disabled={isBusy}
            >
              <RotateCcw size={13} />
              <span>Retry</span>
            </button>
          )}
        </div>
      ) : (
        <div className="chat-assistant-body">
          <MarkdownMessage
            content={displayedContent}
            isStreaming={Boolean(msg.isStreaming)}
          />
          {!msg.isStreaming && hasVisibleContent && (
            <MessageActions
              message={msg}
              onRetry={onRegenerateMessage}
              onVersionChange={onSwitchMessageVersion}
              isRegenerating={isRegenerating}
              isBusy={isBusy}
              isMenuOpen={isMenuOpen}
              onToggleMenu={onToggleMenu}
              onCloseMenu={onCloseMenu}
            />
          )}
        </div>
      )}
    </div>
  );
});

export default function HomePage({
  documents = [],
  selectedDocumentIds = [],
  onSelectExistingDocument,
  onRemoveSelectedDocument,
  messages,
  draftPrompt,
  onDraftPromptChange,
  onSubmitStudyPrompt,
  onRetryPrompt,
  onRegenerateMessage,
  onSwitchMessageVersion,
  onStopGenerating,
  homeActionsRef,
  activeChatId,
  isAsking,
  askingHasDocs = false,
  regeneratingMessageId = null,
  loadingStage,
  askingStartedAt,
  reducedMotion,
}) {
  const [pendingAction, setPendingAction] = useState(null);
  const [openActionMenuMsgId, setOpenActionMenuMsgId] = useState(null);
  const [localAttachments, setLocalAttachments] = useState([]);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);

  const inputRef = useRef(null);
  const composerRef = useRef(null);
  const threadRef = useRef(null);
  const threadEndRef = useRef(null);
  const isNearBottomRef = useRef(true);

  const hasConversation = messages.length > 0 || isAsking;
  const hasStreamingMessage = messages.some((msg) => msg.isStreaming);
  const isBusy = isAsking || Boolean(regeneratingMessageId);

  const selectedDocuments = documents.filter((doc) =>
    selectedDocumentIds.includes(doc.id)
  );
  const hasPdfContext =
    selectedDocuments.length > 0 ||
    localAttachments.some((item) => item.kind !== 'image');

  const activeSuggestions = hasPdfContext
    ? SUGGESTED_STUDY_ACTIONS
    : GENERAL_SUGGESTED_ACTIONS;

  const handleToggleMenu = useCallback((id) => {
    setOpenActionMenuMsgId((prev) => (prev === id ? null : id));
  }, []);

  const handleCloseMenu = useCallback(() => {
    setOpenActionMenuMsgId(null);
  }, []);

  const handleThreadScroll = useCallback(() => {
    const el = threadRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distance < 120;
    isNearBottomRef.current = nearBottom;
    setShowScrollButton(!nearBottom);
  }, []);

  const scrollToBottom = useCallback(
    (forceSmooth = false) => {
      const behavior = reducedMotion
        ? 'auto'
        : forceSmooth
          ? 'smooth'
          : 'auto';
      threadEndRef.current?.scrollIntoView({ behavior, block: 'end' });
      isNearBottomRef.current = true;
      setShowScrollButton(false);
    },
    [reducedMotion]
  );

  // Close open message action menu when switching conversations or clearing chat
  useEffect(() => {
    setOpenActionMenuMsgId(null);
    isNearBottomRef.current = true;
    setShowScrollButton(false);
  }, [activeChatId, hasConversation]);

  // Expose imperative actions to the centralized keyboard shortcut hook
  useEffect(() => {
    if (!homeActionsRef) return undefined;
    homeActionsRef.current = {
      focusInput: () => {
        inputRef.current?.focus();
      },
      openDocumentPicker: () => {
        composerRef.current?.openDocumentPicker?.();
      },
      openLibraryMenu: () => {
        composerRef.current?.openLibraryMenu?.();
      },
      scrollToLatest: () => {
        scrollToBottom(false);
      },
      scrollToFirst: () => {
        if (threadRef.current) {
          threadRef.current.scrollTo({
            top: 0,
            behavior: reducedMotion ? 'auto' : 'smooth',
          });
          isNearBottomRef.current = false;
          setShowScrollButton(true);
        }
      },
    };
    return () => {
      if (homeActionsRef.current) {
        homeActionsRef.current = null;
      }
    };
  }, [homeActionsRef, scrollToBottom, reducedMotion]);

  // Auto-scroll only when the user is near the bottom
  const lastMsgContentLen =
    messages.length > 0
      ? (messages[messages.length - 1].content || '').length
      : 0;

  useEffect(() => {
    if (!hasConversation || !isNearBottomRef.current) return;
    if (regeneratingMessageId) return;
    threadEndRef.current?.scrollIntoView({
      behavior: hasStreamingMessage || reducedMotion ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [
    messages.length,
    lastMsgContentLen,
    isAsking,
    hasConversation,
    hasStreamingMessage,
    regeneratingMessageId,
    reducedMotion,
  ]);

  // Clear pending suggested action if the input is emptied or mode switches
  useEffect(() => {
    if (!draftPrompt.trim() && pendingAction) {
      setPendingAction(null);
    }
  }, [draftPrompt, pendingAction]);

  useEffect(() => {
    if (
      pendingAction &&
      !activeSuggestions.some((action) => action.id === pendingAction.id)
    ) {
      setPendingAction(null);
    }
  }, [hasPdfContext, pendingAction, activeSuggestions]);

  const handleComposerSubmit = (payload) => {
    const actionToSend = payload.studyAction || pendingAction || null;
    const result = onSubmitStudyPrompt({
      ...payload,
      studyAction: actionToSend,
      onAccepted: () => {
        setPendingAction(null);
        payload.onAccepted?.();
      },
    });
    return result;
  };

  const handleSuggestedActionClick = (action) => {
    if (isBusy) return;

    if (
      action.mode !== 'prefill' &&
      composerRef.current?.hasDocumentContext()
    ) {
      setPendingAction(null);
      composerRef.current.submitPreset(action.prompt, action);
      return;
    }

    setPendingAction(action);
    onDraftPromptChange(action.prompt);
    const inputEl = inputRef.current;
    if (inputEl) {
      inputEl.focus();
      requestAnimationFrame(() => {
        const end = action.prompt.length;
        inputEl.setSelectionRange?.(end, end);
      });
    }
  };

  if (!hasConversation) {
    return (
      <div className="home home--welcome">
        <div className="home__container">
          <section className="home__welcome" aria-labelledby="home-heading">
            <h1 id="home-heading" className="home__heading">
              Your study space.
            </h1>
            <p className="home__subheading">
              Understand better. Learn smarter. Prepare confidently.
            </p>
            <p className="home__description">
              Ask questions, explore concepts, or attach a PDF to generate
              summaries, flashcards and quizzes. Everything runs locally on your
              device.
            </p>
          </section>

          <div className="home__composer">
            <AskInputBox
              value={draftPrompt}
              onChange={onDraftPromptChange}
              onSubmitPrompt={handleComposerSubmit}
              inputRef={inputRef}
              composerRef={composerRef}
              isSubmitting={isBusy}
              availableDocuments={documents}
              selectedDocuments={selectedDocuments}
              onSelectExistingDocument={onSelectExistingDocument}
              onRemoveSelectedDocument={onRemoveSelectedDocument}
              onLocalAttachmentsChange={setLocalAttachments}
              onPreviewImage={setPreviewImage}
            />

            <div
              className="home__suggestions"
              aria-label="Suggested study prompts"
            >
              {activeSuggestions.map((action) => {
                const isSelected = pendingAction?.id === action.id;
                const Icon = SUGGESTION_ICONS[action.icon] || Lightbulb;
                return (
                  <button
                    key={action.id}
                    type="button"
                    className={`home__suggestion-chip ${
                      isSelected ? 'is-selected' : ''
                    }`}
                    onClick={() => handleSuggestedActionClick(action)}
                    disabled={isBusy}
                  >
                    <Icon size={15} strokeWidth={1.85} aria-hidden="true" />
                    <span>{action.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <ImagePreviewModal
          image={previewImage}
          onClose={() => setPreviewImage(null)}
        />
      </div>
    );
  }

  return (
    <div className="home home--chat">
      <div
        ref={threadRef}
        onScroll={handleThreadScroll}
        className="home__thread"
        role="log"
        aria-label="Conversation messages"
        aria-live="polite"
      >
        <div className="home__messages">
          {messages.map((msg) => (
            <ChatMessageItem
              key={msg.id}
              msg={msg}
              isBusy={isBusy}
              isRegenerating={regeneratingMessageId === msg.id}
              isMenuOpen={openActionMenuMsgId === msg.id}
              onRetryPrompt={onRetryPrompt}
              onRegenerateMessage={onRegenerateMessage}
              onSwitchMessageVersion={onSwitchMessageVersion}
              onToggleMenu={handleToggleMenu}
              onCloseMenu={handleCloseMenu}
              onPreviewImage={setPreviewImage}
            />
          ))}

          {isAsking && !hasStreamingMessage && (
            <div className="chat-msg chat-msg--assistant">
              <div className="chat-assistant-head">
                <img
                  src={logoImg}
                  alt="DocuMind"
                  className="chat-assistant-avatar"
                />
                <span className="chat-assistant-name">DocuMind</span>
              </div>
              <AiLoadingStatus
                stage={loadingStage}
                startedAt={askingStartedAt}
                hasDocumentContext={askingHasDocs}
              />
            </div>
          )}

          <div ref={threadEndRef} className="home__scroll-anchor" />
        </div>
      </div>

      {showScrollButton && (
        <button
          type="button"
          className="home__scroll-bottom-btn"
          onClick={() => scrollToBottom(true)}
          aria-label="Scroll to bottom"
          title="Scroll to bottom"
        >
          <ArrowDown size={16} />
        </button>
      )}

      <div className="home__composer-dock">
        <div className="home__composer-dock-inner">
          <AskInputBox
            value={draftPrompt}
            onChange={onDraftPromptChange}
            onSubmitPrompt={handleComposerSubmit}
            inputRef={inputRef}
            composerRef={composerRef}
            isSubmitting={isBusy}
            canStop={isBusy}
            onStop={onStopGenerating}
            availableDocuments={documents}
            selectedDocuments={selectedDocuments}
            onSelectExistingDocument={onSelectExistingDocument}
            onRemoveSelectedDocument={onRemoveSelectedDocument}
            onPreviewImage={setPreviewImage}
          />
        </div>
      </div>

      <ImagePreviewModal
        image={previewImage}
        onClose={() => setPreviewImage(null)}
      />
    </div>
  );
}
