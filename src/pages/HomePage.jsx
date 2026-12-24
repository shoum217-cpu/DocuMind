import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  FileText,
  Image as ImageIcon,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import logoImg from '../../logo.png';
import { SUGGESTED_STUDY_ACTIONS } from '../config/studyActions';
import AskInputBox from '../components/AskInputBox';
import MarkdownMessage from '../components/MarkdownMessage';
import MessageActions, {
  getCleanResponseText,
  getMessageVersionInfo,
} from '../components/chat/MessageActions';
import './HomePage.css';

function AiLoadingStatus({ stage, startedAt }) {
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

  let stageLabel = 'Searching your document...';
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
  } else if (stage === 'requesting') {
    if (elapsedSeconds >= 5) {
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
  activeChatId,
  isAsking,
  regeneratingMessageId = null,
  loadingStage,
  askingStartedAt,
  reducedMotion,
}) {
  const [pendingAction, setPendingAction] = useState(null);
  const [openActionMenuMsgId, setOpenActionMenuMsgId] = useState(null);
  const inputRef = useRef(null);
  const composerRef = useRef(null);
  const threadEndRef = useRef(null);

  const hasConversation = messages.length > 0 || isAsking;
  const isBusy = isAsking || Boolean(regeneratingMessageId);

  const selectedDocuments = documents.filter((doc) =>
    selectedDocumentIds.includes(doc.id)
  );

  // Close open message action menu when switching conversations or clearing chat
  useEffect(() => {
    setOpenActionMenuMsgId(null);
  }, [activeChatId, hasConversation]);

  useEffect(() => {
    if (!hasConversation) return;
    threadEndRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages.length, isAsking, hasConversation, reducedMotion]);

  // Clear pending suggested action if the input is emptied
  useEffect(() => {
    if (!draftPrompt.trim() && pendingAction) {
      setPendingAction(null);
    }
  }, [draftPrompt, pendingAction]);

  const handleComposerSubmit = (payload) => {
    const actionToSend = payload.studyAction || pendingAction || null;
    setPendingAction(null);
    onSubmitStudyPrompt({
      ...payload,
      studyAction: actionToSend,
    });
  };

  const handleSuggestedActionClick = (action) => {
    if (isBusy) return;

    if (composerRef.current?.hasDocumentContext()) {
      setPendingAction(null);
      composerRef.current.submitPreset(action.prompt, action);
      return;
    }

    setPendingAction(action);
    onDraftPromptChange(action.prompt);
    inputRef.current?.focus();
  };

  if (!hasConversation) {
    return (
      <div className="home">
        <div className="home__container">
          <section className="home__welcome" aria-labelledby="home-heading">
            <h1 id="home-heading" className="home__heading">
              Your study space.
            </h1>
            <p className="home__subheading">
              Understand better. Learn smarter. Prepare confidently.
            </p>
            <p className="home__description">
              Attach a PDF using the + button to summarize chapters, generate
              quizzes and flashcards, or clarify difficult concepts locally.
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
            />

            <div
              className="home__suggestions"
              aria-label="Suggested study prompts"
            >
              {SUGGESTED_STUDY_ACTIONS.map((action) => {
                const isSelected = pendingAction?.id === action.id;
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
                    <Sparkles size={12} aria-hidden="true" />
                    <span>{action.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="home home--chat">
      <div
        className="home__thread"
        role="log"
        aria-label="Conversation messages"
        aria-live="polite"
      >
        <div className="home__messages">
          {messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="chat-msg chat-msg--user">
                  <div className="chat-bubble chat-bubble--user">
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="chat-attachments">
                        {msg.attachments.map((file, idx) => (
                          <span
                            key={`${file.name}-${idx}`}
                            className="chat-attachment-pill"
                          >
                            {file.kind === 'image' ? (
                              <ImageIcon size={13} />
                            ) : (
                              <FileText size={13} />
                            )}
                            <span>{file.name}</span>
                          </span>
                        ))}
                      </div>
                    )}
                    {msg.content && (
                      <p className="chat-user-text">{msg.content}</p>
                    )}
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className="chat-msg chat-msg--assistant">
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
                    {(() => {
                      const { displayedContent } = getMessageVersionInfo(msg);
                      const hasVisibleContent = Boolean(
                        getCleanResponseText(displayedContent).trim()
                      );

                      return (
                        <>
                          <MarkdownMessage content={displayedContent} />
                          {hasVisibleContent && (
                            <MessageActions
                              message={msg}
                              onRetry={onRegenerateMessage}
                              onVersionChange={onSwitchMessageVersion}
                              isRegenerating={regeneratingMessageId === msg.id}
                              isBusy={isBusy}
                              isMenuOpen={openActionMenuMsgId === msg.id}
                              onToggleMenu={(id) =>
                                setOpenActionMenuMsgId((prev) =>
                                  prev === id ? null : id
                                )
                              }
                              onCloseMenu={() => setOpenActionMenuMsgId(null)}
                            />
                          )}
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}

          {isAsking && (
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
              />
            </div>
          )}

          <div ref={threadEndRef} className="home__scroll-anchor" />
        </div>
      </div>

      <div className="home__composer-dock">
        <div className="home__composer-dock-inner">
          <AskInputBox
            value={draftPrompt}
            onChange={onDraftPromptChange}
            onSubmitPrompt={handleComposerSubmit}
            inputRef={inputRef}
            isSubmitting={isBusy}
            availableDocuments={documents}
            selectedDocuments={[]}
            onSelectExistingDocument={onSelectExistingDocument}
          />
        </div>
      </div>
    </div>
  );
}
