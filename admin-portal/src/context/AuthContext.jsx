import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let active = true;

    api.get('/auth/me')
      .then((response) => {
        if (active) setUser(response.data.user);
      })
      .catch((error) => {
        if (!active) return;
        if (error.response?.status !== 401) {
          console.error('Unable to verify the current staff session:', error);
        }
        setUser(null);
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = user?.theme || 'emerald';
  }, [user?.theme]);

  useEffect(() => {
    document.documentElement.dataset.layout = user?.layout || 'classic';
  }, [user?.layout]);

  const login = useCallback(async (email, password) => {
    const response = await api.post('/auth/login', { email, password });
    if (!response.data.requiresMfa) {
      setUser(response.data.user);
      setAuthReady(true);
    }
    return response.data;
  }, []);

  const completeMfaLogin = useCallback(async (challengeToken, code) => {
    const response = await api.post('/auth/mfa/verify', {
      challengeToken,
      code
    });
    setUser(response.data.user);
    setAuthReady(true);
    return response.data;
  }, []);

  const updateTheme = useCallback(async (theme) => {
    if (!user) throw new Error('You must be signed in to change your theme.');

    const response = await api.put('/auth/theme', { theme });
    setUser((currentUser) => ({ ...currentUser, theme: response.data.theme }));
    return response.data.theme;
  }, [user]);

  const updateLayout = useCallback(async (layout) => {
    if (!user) throw new Error('You must be signed in to change your layout.');

    const response = await api.put('/auth/layout', { layout });
    setUser((currentUser) => ({ ...currentUser, layout: response.data.layout }));
    return response.data.layout;
  }, [user]);

  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    setUser(null);
    setAuthReady(true);
  }, []);

  const value = useMemo(
    () => ({
      user,
      authReady,
      isAuthenticated: Boolean(user),
      login,
      completeMfaLogin,
      updateTheme,
      updateLayout,
      logout
    }),
    [
      user,
      authReady,
      login,
      completeMfaLogin,
      updateTheme,
      updateLayout,
      logout
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// The provider and its context hook intentionally share this module.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}
