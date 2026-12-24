import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, Loader2 } from 'lucide-react';
import { Check } from 'lucide-react';
import PasswordInput from '../components/auth/PasswordInput';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [formError, setFormError] = useState('');
  const [showRecoveryInfo, setShowRecoveryInfo] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { login, authNotice, clearAuthNotice } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const successMessage = location.state?.successMessage || '';
  const intendedDestination =
    typeof location.state?.from === 'string' &&
    location.state.from.startsWith('/') &&
    !location.state.from.startsWith('/login') &&
    !location.state.from.startsWith('/signup')
      ? location.state.from
      : '/';

  useEffect(() => {
    return () => {
      clearAuthNotice();
    };
  }, [clearAuthNotice]);

  const validateField = (name, value) => {
    if (name === 'login') {
      if (!value.trim()) return 'Username or email is required.';
      return '';
    }

    if (name === 'password') {
      if (!value) return 'Password is required.';
      return '';
    }

    return '';
  };

  const handleBlur = (field, value) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setErrors((prev) => ({ ...prev, [field]: validateField(field, value) }));
  };

  const handleLoginChange = (e) => {
    const next = e.target.value;
    setLoginIdentifier(next);
    setFormError('');
    if (authNotice) clearAuthNotice();
    if (touched.login) {
      setErrors((prev) => ({ ...prev, login: validateField('login', next) }));
    }
  };

  const handlePasswordChange = (e) => {
    const next = e.target.value;
    setPassword(next);
    setFormError('');
    if (authNotice) clearAuthNotice();
    if (touched.password) {
      setErrors((prev) => ({
        ...prev,
        password: validateField('password', next),
      }));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    setFormError('');

    const nextErrors = {
      login: validateField('login', loginIdentifier),
      password: validateField('password', password),
    };

    setTouched({ login: true, password: true });
    setErrors(nextErrors);

    if (nextErrors.login || nextErrors.password) {
      return;
    }

    setIsSubmitting(true);
    try {
      await login({
        login: loginIdentifier.trim(),
        password,
        keepSignedIn,
      });
      navigate(intendedDestination, { replace: true });
    } catch (error) {
      setFormError(
        error.message || 'Invalid username/email or password.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-form-stage">
      <div className="auth-form-header">
        <h2 className="auth-form-title">Welcome back</h2>
        <p className="auth-form-subtitle">
          Sign in to your DocuMind workspace.
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError && (
          <div className="auth-banner auth-banner--error" role="alert">
            <AlertCircle size={16} />
            <span>{formError}</span>
          </div>
        )}

        {!formError && authNotice && (
          <div className="auth-banner auth-banner--info" role="status">
            <Info size={16} />
            <span>{authNotice}</span>
          </div>
        )}

        {!formError && !authNotice && successMessage && (
          <div className="auth-banner auth-banner--success" role="status">
            <CheckCircle2 size={16} />
            <span>{successMessage}</span>
          </div>
        )}

        <div className="auth-field">
          <label htmlFor="login-identifier" className="auth-field__label">
            Username or email
          </label>
          <input
            id="login-identifier"
            type="text"
            value={loginIdentifier}
            onChange={handleLoginChange}
            onBlur={() => handleBlur('login', loginIdentifier)}
            placeholder="Enter username or email"
            autoComplete="username"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.login)}
            aria-describedby={errors.login ? 'login-identifier-error' : undefined}
            className={`auth-input ${errors.login ? 'is-invalid' : ''}`}
          />
          {errors.login && (
            <p
              id="login-identifier-error"
              className="auth-field__error"
              role="alert"
            >
              {errors.login}
            </p>
          )}
        </div>

        <PasswordInput
          id="login-password"
          label="Password"
          value={password}
          onChange={handlePasswordChange}
          onBlur={() => handleBlur('password', password)}
          placeholder="Enter your password"
          autoComplete="current-password"
          error={errors.password}
          disabled={isSubmitting}
        />

        <div className="auth-options-row">
          <label className="auth-checkbox">
            <input
              type="checkbox"
              className="auth-checkbox__input"
              checked={keepSignedIn}
              onChange={(e) => setKeepSignedIn(e.target.checked)}
              disabled={isSubmitting}
            />
            <span className="auth-checkbox__box" aria-hidden="true">
              {keepSignedIn && <Check size={12} strokeWidth={3} />}
            </span>
            <span>Keep me signed in</span>
          </label>

          <button
            type="button"
            className="auth-recovery-btn"
            onClick={() => setShowRecoveryInfo((prev) => !prev)}
            aria-expanded={showRecoveryInfo}
          >
            Forgot password?
          </button>
        </div>

        {showRecoveryInfo && (
          <div className="auth-banner auth-banner--info" role="status">
            <Info size={16} />
            <span>
              Offline recovery key password reset will be available in a future
              update.
            </span>
          </div>
        )}

        <button
          type="submit"
          className="auth-submit-btn"
          disabled={isSubmitting}
        >
          {isSubmitting && <Loader2 size={17} className="auth-spinner" />}
          <span>{isSubmitting ? 'Signing in...' : 'Sign in'}</span>
        </button>
      </form>

      <p className="auth-switch">
        Don&apos;t have an account?
        <Link to="/signup" className="auth-switch__link">
          Create account
        </Link>
      </p>
    </div>
  );
}
