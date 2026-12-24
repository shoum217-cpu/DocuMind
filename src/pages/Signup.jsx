import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import PasswordInput from '../components/auth/PasswordInput';
import { useAuth } from '../context/AuthContext';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;

function getPasswordStrength(password) {
  if (!password) {
    return { level: 0, label: '', tone: '' };
  }

  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^a-zA-Z0-9]/.test(password)) score += 1;

  if (password.length < 8 || score <= 1) {
    return { level: 1, label: 'Weak', tone: 'is-weak' };
  }
  if (score === 2) {
    return { level: 2, label: 'Fair', tone: 'is-fair' };
  }
  if (score === 3) {
    return { level: 3, label: 'Good', tone: 'is-good' };
  }
  return { level: 4, label: 'Strong', tone: 'is-strong' };
}

export default function Signup() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { register } = useAuth();
  const navigate = useNavigate();

  const strength = getPasswordStrength(password);

  const validateField = (name, value, currentPassword = password) => {
    if (name === 'username') {
      const trimmed = value.trim();
      if (!trimmed) return 'Username is required.';
      if (trimmed.length < 3) {
        return 'Username must be at least 3 characters.';
      }
      if (!USERNAME_PATTERN.test(trimmed)) {
        return 'Use only letters, numbers, dots, underscores, or hyphens.';
      }
      return '';
    }

    if (name === 'email') {
      const trimmed = value.trim();
      if (trimmed && !EMAIL_PATTERN.test(trimmed)) {
        return 'Enter a valid email address.';
      }
      return '';
    }

    if (name === 'password') {
      if (!value) return 'Password is required.';
      if (value.length < 8) {
        return 'Password must be at least 8 characters long.';
      }
      return '';
    }

    if (name === 'confirmPassword') {
      if (!value) return 'Please confirm your password.';
      if (value !== currentPassword) {
        return 'Passwords do not match.';
      }
      return '';
    }

    return '';
  };

  const handleBlur = (field, value) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setErrors((prev) => ({ ...prev, [field]: validateField(field, value) }));
  };

  const handleUsernameChange = (e) => {
    const next = e.target.value;
    setUsername(next);
    setFormError('');
    if (touched.username) {
      setErrors((prev) => ({
        ...prev,
        username: validateField('username', next),
      }));
    }
  };

  const handleEmailChange = (e) => {
    const next = e.target.value;
    setEmail(next);
    setFormError('');
    if (touched.email) {
      setErrors((prev) => ({ ...prev, email: validateField('email', next) }));
    }
  };

  const handlePasswordChange = (e) => {
    const next = e.target.value;
    setPassword(next);
    setFormError('');
    if (touched.password || touched.confirmPassword) {
      setErrors((prev) => ({
        ...prev,
        ...(touched.password
          ? { password: validateField('password', next, next) }
          : {}),
        ...(touched.confirmPassword
          ? {
              confirmPassword: validateField(
                'confirmPassword',
                confirmPassword,
                next
              ),
            }
          : {}),
      }));
    }
  };

  const handleConfirmChange = (e) => {
    const next = e.target.value;
    setConfirmPassword(next);
    setFormError('');
    if (touched.confirmPassword) {
      setErrors((prev) => ({
        ...prev,
        confirmPassword: validateField('confirmPassword', next),
      }));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    setFormError('');

    const nextErrors = {
      username: validateField('username', username),
      email: validateField('email', email),
      password: validateField('password', password),
      confirmPassword: validateField('confirmPassword', confirmPassword),
    };

    setTouched({
      username: true,
      email: true,
      password: true,
      confirmPassword: true,
    });
    setErrors(nextErrors);

    if (
      nextErrors.username ||
      nextErrors.email ||
      nextErrors.password ||
      nextErrors.confirmPassword
    ) {
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await register({
        username: username.trim(),
        email: email.trim(),
        password,
      });

      if (result?.authenticated) {
        navigate('/', { replace: true });
      } else {
        navigate('/login', {
          replace: true,
          state: {
            successMessage:
              'Account created successfully. Please sign in to continue.',
          },
        });
      }
    } catch (error) {
      setFormError(
        error.message || 'Unable to create account. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-form-stage">
      <div className="auth-form-header">
        <h2 className="auth-form-title">Create your account</h2>
        <p className="auth-form-subtitle">
          Set up your personal study workspace.
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError && (
          <div className="auth-banner auth-banner--error" role="alert">
            <AlertCircle size={16} />
            <span>{formError}</span>
          </div>
        )}

        <div className="auth-field">
          <label htmlFor="signup-username" className="auth-field__label">
            Username
          </label>
          <input
            id="signup-username"
            type="text"
            value={username}
            onChange={handleUsernameChange}
            onBlur={() => handleBlur('username', username)}
            placeholder="Choose a username"
            autoComplete="username"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.username)}
            aria-describedby={
              errors.username ? 'signup-username-error' : undefined
            }
            className={`auth-input ${errors.username ? 'is-invalid' : ''}`}
          />
          {errors.username && (
            <p
              id="signup-username-error"
              className="auth-field__error"
              role="alert"
            >
              {errors.username}
            </p>
          )}
        </div>

        <div className="auth-field">
          <div className="auth-field__label-row">
            <label htmlFor="signup-email" className="auth-field__label">
              Email address
            </label>
            <span className="auth-field__optional">Optional</span>
          </div>
          <input
            id="signup-email"
            type="email"
            value={email}
            onChange={handleEmailChange}
            onBlur={() => handleBlur('email', email)}
            placeholder="you@example.com"
            autoComplete="email"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'signup-email-error' : undefined}
            className={`auth-input ${errors.email ? 'is-invalid' : ''}`}
          />
          {errors.email && (
            <p
              id="signup-email-error"
              className="auth-field__error"
              role="alert"
            >
              {errors.email}
            </p>
          )}
        </div>

        <div className="auth-field">
          <PasswordInput
            id="signup-password"
            label="Password"
            value={password}
            onChange={handlePasswordChange}
            onBlur={() => handleBlur('password', password)}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            error={errors.password}
            disabled={isSubmitting}
          />

          {password.length > 0 && (
            <div
              className="auth-strength"
              aria-label={`Password strength: ${strength.label}`}
            >
              <div className="auth-strength__bars" aria-hidden="true">
                {[1, 2, 3, 4].map((step) => (
                  <span
                    key={step}
                    className={`auth-strength__seg ${
                      step <= strength.level ? strength.tone : ''
                    }`}
                  />
                ))}
              </div>
              <span className="auth-strength__label">{strength.label}</span>
            </div>
          )}
        </div>

        <PasswordInput
          id="signup-confirm-password"
          label="Confirm password"
          value={confirmPassword}
          onChange={handleConfirmChange}
          onBlur={() => handleBlur('confirmPassword', confirmPassword)}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          error={errors.confirmPassword}
          disabled={isSubmitting}
        />

        <button
          type="submit"
          className="auth-submit-btn"
          disabled={isSubmitting}
        >
          {isSubmitting && <Loader2 size={17} className="auth-spinner" />}
          <span>{isSubmitting ? 'Creating account...' : 'Create account'}</span>
        </button>
      </form>

      <p className="auth-switch">
        Already have an account?
        <Link to="/login" className="auth-switch__link">
          Sign in
        </Link>
      </p>
    </div>
  );
}
