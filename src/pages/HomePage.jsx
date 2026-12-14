import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  FileText,
  Image as ImageIcon,
  RotateCcw,
} from 'lucide-react';
import logoImg from '../../logo.png';
import AskInputBox from '../components/AskInputBox';
import StudyShortcuts from '../components/StudyShortcuts';
import MarkdownMessage from '../components/MarkdownMessage';
import './HomePage.css';

export default function HomePage({
  messages,
  draftPrompt,
  onDraftPromptChange,
  onSubmitStudyPrompt,
  onRetryPrompt,
  isAsking,
  reducedMotion,
}) {
  const inputRef = useRef(null);
  const threadEndRef = useRef(null);
  const navigate = useNavigate();

  const hasConversation = messages.length > 0 || isAsking;

  useEffect(() => {
    if (!hasConversation) return;
    threadEndRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages.length, isAsking, hasConversation, reducedMotion]);

  const handleSelectShortcut = (shortcut) => {
    if (shortcut.id === 'explain') {
      onDraftPromptChange(shortcut.promptPrefix);
      inputRef.current?.focus();
      return;
    }
    navigate(`/materials?tool=${shortcut.section}`);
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
          </section>

          <div className="home__composer">
            <AskInputBox
              value={draftPrompt}
              onChange={onDraftPromptChange}
              onSubmitPrompt={onSubmitStudyPrompt}
              inputRef={inputRef}
              isSubmitting={isAsking}
            />
          </div>

          <StudyShortcuts onSelectShortcut={handleSelectShortcut} />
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
                            msg.retryHistory
                          )
                        }
                        disabled={isAsking}
                      >
                        <RotateCcw size={13} />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="chat-assistant-body">
                    <MarkdownMessage content={msg.content} />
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
              <div className="chat-thinking" aria-label="Generating response">
                <span className="chat-thinking__dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span className="chat-thinking__text">
                  Reviewing your study materials...
                </span>
              </div>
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
            onSubmitPrompt={onSubmitStudyPrompt}
            inputRef={inputRef}
            isSubmitting={isAsking}
          />
        </div>
      </div>
    </div>
  );
}
