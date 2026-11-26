
import {
  createContext,
  useContext,
  useState
} from 'react';

import authService from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(
    () => localStorage.getItem('boutiquepro_token')
  );

  const [user, setUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('boutiquepro_user');
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });

  async function login(email, password) {
    const data = await authService.login({ email, password });

    const accessToken = data.token || data.accessToken;

    if (!accessToken) {
      throw new Error(
        'Login response did not contain an authentication token.'
      );
    }

    const loggedInUser = data.user || data.data?.user || null;

    localStorage.setItem('boutiquepro_token', accessToken);

    if (loggedInUser) {
      localStorage.setItem(
        'boutiquepro_user',
        JSON.stringify(loggedInUser)
      );
    }

    setToken(accessToken);
    setUser(loggedInUser);

    return loggedInUser;
  }

  function logout() {
    localStorage.removeItem('boutiquepro_token');
    localStorage.removeItem('boutiquepro_user');

    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(token),
        login,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }

  return context;
}
