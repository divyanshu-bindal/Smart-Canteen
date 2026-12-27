import { useState, type FormEvent } from 'react';
import { loginUser, registerStudent } from '../api/authApi';
import type { AuthUser } from '../types/auth';

interface LoginPageProps {
  onAuthenticated: (token: string, user: AuthUser) => void;
  onCancel?: () => void;
  notice?: string | null;
}

export function LoginPage({ onAuthenticated, onCancel, notice }: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [fullName, setFullName] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const result = await loginUser({
          identifier: identifier.trim(),
          password,
        });
        onAuthenticated(result.token, result.user);
      } else {
        const result = await registerStudent({
          fullName: fullName.trim(),
          collegeId: collegeId.trim().toUpperCase(),
          email: email.trim() || undefined,
          password,
        });
        onAuthenticated(result.token, result.user);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Authentication failed. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-card" aria-label="Account sign in">
      <div className="auth-header">
        <h2>{mode === 'login' ? 'Sign In' : 'Student Registration'}</h2>
        <p className="subtitle">
          {mode === 'login'
            ? 'Sign in with your college ID / username or email and password.'
            : 'Create a student account to order food and track your orders.'}
        </p>
      </div>

      {notice && (
        <div className="payment-warning-banner" role="status">
          {notice}
        </div>
      )}

      <div className="auth-mode-tabs">
        <button
          type="button"
          className={`nav-tab ${mode === 'login' ? 'nav-tab-active' : ''}`}
          disabled={submitting}
          onClick={() => {
            setMode('login');
            setError(null);
          }}
        >
          Login
        </button>
        <button
          type="button"
          className={`nav-tab ${mode === 'register' ? 'nav-tab-active' : ''}`}
          disabled={submitting}
          onClick={() => {
            setMode('register');
            setError(null);
          }}
        >
          Student Sign Up
        </button>
      </div>

      <form className="checkout-form" onSubmit={handleSubmit}>
        {mode === 'login' ? (
          <div className="form-field">
            <label htmlFor="login-identifier">College ID / Username / Email</label>
            <input
              id="login-identifier"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="e.g., 24EJICS001 or ADMIN01"
              disabled={submitting}
              required
            />
          </div>
        ) : (
          <>
            <div className="form-field">
              <label htmlFor="register-name">Full Name</label>
              <input
                id="register-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Rahul Sharma"
                maxLength={100}
                disabled={submitting}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="register-college-id">College ID / Roll No.</label>
              <input
                id="register-college-id"
                type="text"
                value={collegeId}
                onChange={(e) => setCollegeId(e.target.value)}
                placeholder="e.g., 24EJICS001"
                maxLength={30}
                disabled={submitting}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="register-email">Email (optional)</label>
              <input
                id="register-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g., rahul@jiet.ac.in"
                disabled={submitting}
              />
            </div>
          </>
        )}

        <div className="form-field">
          <label htmlFor="auth-password">Password</label>
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={
              mode === 'register' ? 'Minimum 6 characters' : 'Enter your password'
            }
            disabled={submitting}
            required
          />
        </div>

        {error && (
          <div className="inline-error" role="alert">
            {error}
          </div>
        )}

        <button
          type="submit"
          className="primary-button summary-checkout-btn"
          disabled={submitting}
        >
          {submitting
            ? mode === 'login'
              ? 'Signing In...'
              : 'Creating Account...'
            : mode === 'login'
              ? 'Sign In'
              : 'Create Student Account'}
        </button>

        {onCancel && (
          <button
            type="button"
            className="refresh-button"
            disabled={submitting}
            onClick={onCancel}
          >
            Back to Menu
          </button>
        )}
      </form>

      <p className="summary-note">
        Kitchen, pickup, and admin accounts cannot be publicly registered. Contact an administrator for staff access.
      </p>
    </section>
  );
}
