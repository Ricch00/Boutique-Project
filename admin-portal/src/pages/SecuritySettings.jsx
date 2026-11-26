import { useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import securityService from '../services/securityService';

export default function SecuritySettings() {
  const { user } = useAuth();
  const [mfaEnabled, setMfaEnabled] = useState(Boolean(user?.mfaEnabled));
  const [mfaSetup, setMfaSetup] = useState(null);
  const [mfaCode, setMfaCode] = useState('');
  const [disablePassword, setDisablePassword] = useState('');
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    code: ''
  });
  const [saving, setSaving] = useState(false);

  async function startMfaSetup() {
    try {
      setSaving(true);
      const response = await securityService.startMfaSetup();
      setMfaSetup(response.data);
      toast.success('Use this key in your authenticator app, then verify it.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to start MFA setup.');
    } finally {
      setSaving(false);
    }
  }

  async function enableMfa(event) {
    event.preventDefault();
    try {
      setSaving(true);
      await securityService.enableMfa(mfaCode);
      setMfaEnabled(true);
      setMfaSetup(null);
      setMfaCode('');
      toast.success('Multi-factor authentication enabled.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to enable MFA.');
    } finally {
      setSaving(false);
    }
  }

  async function disableMfa(event) {
    event.preventDefault();
    try {
      setSaving(true);
      await securityService.disableMfa({
        password: disablePassword,
        code: mfaCode
      });
      setMfaEnabled(false);
      setDisablePassword('');
      setMfaCode('');
      toast.success('Multi-factor authentication disabled.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to disable MFA.');
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    try {
      setSaving(true);
      await securityService.changePassword(passwordForm);
      setPasswordForm({ currentPassword: '', newPassword: '', code: '' });
      toast.success('Password changed successfully.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to change password.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-security-page">
      <header className="admin-security-heading">
        <div>
          <h1>Security</h1>
          <p>Protect your staff account with a strong password and MFA.</p>
        </div>
      </header>

      <section className="admin-security-card">
        <div className="admin-security-card-heading">
          <KeyRound size={20} />
          <div>
            <h2>Change password</h2>
            <p>Use 12–128 characters with uppercase and lowercase letters, a number, and a symbol.</p>
          </div>
        </div>
        <form className="admin-security-form" onSubmit={changePassword}>
          <label>
            Current password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={passwordForm.currentPassword}
              onChange={(event) => setPasswordForm((form) => ({
                ...form,
                currentPassword: event.target.value
              }))}
            />
          </label>
          <label>
            New password
            <input
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              value={passwordForm.newPassword}
              onChange={(event) => setPasswordForm((form) => ({
                ...form,
                newPassword: event.target.value
              }))}
            />
          </label>
          {mfaEnabled && (
            <label>
              Authenticator code
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={passwordForm.code}
                onChange={(event) => setPasswordForm((form) => ({
                  ...form,
                  code: event.target.value
                }))}
              />
            </label>
          )}
          <button type="submit" disabled={saving}>Change password</button>
        </form>
      </section>

      <section className="admin-security-card">
        <div className="admin-security-card-heading">
          <ShieldCheck size={20} />
          <div>
            <h2>Multi-factor authentication</h2>
            <p>
              {mfaEnabled
                ? 'MFA is enabled for your next sign-in.'
                : 'Use a time-based authenticator app to add a second sign-in factor.'}
            </p>
          </div>
        </div>

        {!mfaEnabled && !mfaSetup && (
          <button type="button" disabled={saving} onClick={startMfaSetup}>
            Set up MFA
          </button>
        )}

        {!mfaEnabled && mfaSetup && (
          <form className="admin-security-form" onSubmit={enableMfa}>
            <p>Add this key to your authenticator app:</p>
            <code className="mfa-secret">{mfaSetup.secret}</code>
            <label>
              Six-digit authenticator code
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={mfaCode}
                onChange={(event) => setMfaCode(event.target.value)}
              />
            </label>
            <div className="admin-security-actions">
              <button type="submit" disabled={saving}>Verify and enable</button>
              <button
                type="button"
                className="admin-security-secondary"
                onClick={() => {
                  setMfaSetup(null);
                  setMfaCode('');
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {mfaEnabled && (
          <form className="admin-security-form" onSubmit={disableMfa}>
            <label>
              Current password
              <input
                type="password"
                autoComplete="current-password"
                required
                value={disablePassword}
                onChange={(event) => setDisablePassword(event.target.value)}
              />
            </label>
            <label>
              Authenticator code
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={mfaCode}
                onChange={(event) => setMfaCode(event.target.value)}
              />
            </label>
            <button type="submit" disabled={saving}>Disable MFA</button>
          </form>
        )}

        <p className="admin-security-help">
          If a staff member loses their authenticator, an administrator can reset MFA from Staff Management.
        </p>
      </section>
    </div>
  );
}
