import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, X } from 'lucide-react';
import AskInputBox from '../components/AskInputBox';
import StudyShortcuts from '../components/StudyShortcuts';
import RecentlyStudied from '../components/RecentlyStudied';
import './HomePage.css';

export default function HomePage({
  documents,
  draftPrompt,
  onDraftPromptChange,
  onOpenDocument,
  onSubmitStudyPrompt,
  latestAnswer,
  isAsking,
}) {
  const [lastSubmission, setLastSubmission] = useState(null);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  const handleSubmit = (payload) => {
    setLastSubmission({
      text: payload.text,
      attachments: payload.attachments,
      timestamp: 'Just now',
    });
    onSubmitStudyPrompt(payload);
  };

  const handleSelectShortcut = (shortcut) => {
    if (shortcut.id === 'explain') {
      onDraftPromptChange(shortcut.promptPrefix);
      inputRef.current?.focus();
      return;
    }
    navigate(`/materials?tool=${shortcut.section}`);
  };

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
            onSubmitPrompt={handleSubmit}
            inputRef={inputRef}
          />

          {isAsking && (
            <div className="home__answer">
              <h3>DocuMind is thinking...</h3>
            </div>
          )}

          {latestAnswer && (
            <div className="home__answer">
              <h3>DocuMind</h3>
              <div className="home__answer-content">
                {latestAnswer}
              </div>
            </div>
          )}

          {lastSubmission && (
            <div
              className="home__submission-note"
              role="status"
              aria-live="polite"
            >
              <div className="home__submission-body">
                <CheckCircle2 size={16} className="home__submission-icon" />
                <div className="home__submission-text">
                  <p className="home__submission-title">
                    Study prompt queued (frontend preview)
                  </p>
                  <p className="home__submission-detail">
                    {lastSubmission.text
                      ? `"${lastSubmission.text}"`
                      : 'Files ready for analysis'}
                    {lastSubmission.attachments.length > 0 &&
                      ` · ${lastSubmission.attachments
                        .map((f) => f.name)
                        .join(', ')}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="home__submission-close"
                onClick={() => setLastSubmission(null)}
                aria-label="Dismiss notification"
              >
                <X size={15} />
              </button>
            </div>
          )}
        </div>

        <StudyShortcuts onSelectShortcut={handleSelectShortcut} />

        <RecentlyStudied
          documents={documents}
          onOpenDocument={onOpenDocument}
        />
      </div>
    </div>
  );
}
