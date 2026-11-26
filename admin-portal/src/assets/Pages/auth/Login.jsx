import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../../context/AuthContext';

export default function Login() {
  const { user, authReady, login, completeMfaLogin } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('admin@boutiquepro.local');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [challengeToken, setChallengeToken] = useState('');
  const [verificationCode, setVerificationCode] = useState('');

  if (!authReady) {
    return <div role="status">Checking your session...</div>;
  }

  if (user) {
    return <Navigate to={location.state?.from?.pathname || '/'} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const result = await login(email, password);
      if (result.requiresMfa) {
        setChallengeToken(result.challengeToken);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMfaSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await completeMfaLogin(challengeToken, verificationCode);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to verify your code.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <aside className="login-decoration">
        <div className="login-brand">
          <span className="login-brand-icon">BP</span>
          <span>BoutiquePro</span>
        </div>

        <div className="login-message">
          <p>RETAIL MANAGEMENT</p>
          <h1>Welcome to your boutique workspace.</h1>
          <span>Manage inventory, sales, staff, and store activity from one place.</span>
        </div>

        <p className="login-decoration-footer">BoutiquePro &copy; 2026</p>
      </aside>

      <section className="login-form-section">
        <div className="login-form-container">
          <div className="login-mobile-brand">
            <span className="login-brand-icon">BP</span>
            <span>BoutiquePro</span>
          </div>
          <h2>{challengeToken ? 'Verify your identity' : 'Sign in'}</h2>
          <p className="login-description">
            {challengeToken
              ? 'Enter the six-digit code from your authenticator app.'
              : 'Enter your administrator credentials to continue.'}
          </p>

          <form onSubmit={challengeToken ? handleMfaSubmit : handleSubmit}>
            {challengeToken ? (
              <>
                <label htmlFor="mfa-code">Authenticator code</label>
                <div className="login-input">
                  <input
                    id="mfa-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={verificationCode}
                    onChange={(event) => setVerificationCode(event.target.value)}
                    required
                  />
                </div>
              </>
            ) : (
              <>
                <label htmlFor="email">Email</label>
                <div className="login-input">
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                  />
                </div>

                <label htmlFor="password">Password</label>
                <div className="login-input">
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                  />
                </div>
              </>
            )}

            <button className="login-submit" type="submit" disabled={submitting}>
              {submitting ? 'Verifying...' : challengeToken ? 'Verify code' : 'Sign in'}
            </button>
            {challengeToken && (
              <button
                type="button"
                className="login-submit"
                onClick={() => {
                  setChallengeToken('');
                  setVerificationCode('');
                }}
              >
                Back to sign in
              </button>
            )}
          </form>
        </div>
      </section>
    </main>
  );
}
