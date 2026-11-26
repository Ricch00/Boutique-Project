
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  Store,
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
  ArrowRight
} from 'lucide-react';
import toast from 'react-hot-toast';

import { useAuth } from '../../context/AuthContext';

export default function Login() {
  const navigate = useNavigate();
  const { login, isAuthenticated } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!email.trim() || !password) {
      toast.error('Enter your email and password.');
      return;
    }

    try {
      setLoading(true);

      await login(email.trim(), password);

      toast.success('Welcome to BoutiquePro!');
      navigate('/', { replace: true });
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        error.message ||
        'Login failed. Check your credentials.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-decoration">
        <div className="login-brand">
          <div className="login-brand-icon">
            <Store size={25} />
          </div>
          <span>BoutiquePro</span>
        </div>

        <div className="login-message">
          <p>SMART RETAIL MANAGEMENT</p>
          <h1>Manage your boutique. Grow your business.</h1>
          <span>
            A unified workspace for inventory, sales and business
            operations.
          </span>
        </div>

        <div className="login-decoration-footer">
          BoutiquePro Management System
        </div>
      </div>

      <div className="login-form-section">
        <div className="login-form-container">
          <div className="login-mobile-brand">
            <Store size={25} />
            <strong>BoutiquePro</strong>
          </div>

          <p className="eyebrow">ADMINISTRATOR ACCESS</p>
          <h2>Welcome back</h2>
          <p className="login-description">
            Sign in to access your BoutiquePro workspace.
          </p>

          <form onSubmit={handleSubmit}>
            <label htmlFor="email">Email address</label>

            <div className="login-input">
              <Mail size={18} />
              <input
                id="email"
                type="email"
                placeholder="admin@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                required
              />
            </div>

            <label htmlFor="password">Password</label>

            <div className="login-input">
              <LockKeyhole size={18} />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            <button
              type="submit"
              className="login-submit"
              disabled={loading}
            >
              {loading ? 'Signing in...' : 'Sign in to Dashboard'}
              {!loading && <ArrowRight size={18} />}
            </button>
          </form>

          <p className="login-security">
            <LockKeyhole size={14} />
            Secure administrator access
          </p>
        </div>
      </div>
    </div>
  );
}
