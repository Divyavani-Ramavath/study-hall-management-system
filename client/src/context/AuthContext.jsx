// Remembers who is logged in and shares it with every component.
// The token itself is in an httpOnly cookie, which JavaScript cannot see,
// so we ask the server "who am I?" each time the page loads.
import { createContext, useContext, useEffect, useState } from 'react';
import { api, postJson } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null); // { username } or null
  const [loading, setLoading] = useState(true); // true until the first check is done
  const [error, setError] = useState(''); // the check itself failed (server or database down)

  async function checkLogin() {
    setLoading(true);
    setError('');
    try {
      setAdmin(await api('/auth/me'));
    } catch (err) {
      // 401 just means "not logged in", so it is not an error to show
      if (err.status !== 401) setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function login(username, password) {
    setAdmin(await postJson('/auth/login', { username, password }));
    setError('');
  }

  async function logout() {
    try {
      await postJson('/auth/logout');
    } catch (err) {
      // 401: the session had already ended, so we are logged out anyway
      if (err.status !== 401) throw err;
    }
    setAdmin(null);
  }

  useEffect(() => {
    // api.js sends this event when any call returns 401
    const handleLoggedOut = () => setAdmin(null);
    window.addEventListener('logged-out', handleLoggedOut);
    checkLogin();
    return () => window.removeEventListener('logged-out', handleLoggedOut);
  }, []);

  return (
    <AuthContext.Provider value={{ admin, loading, error, checkLogin, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// Lets any component write: const { admin } = useAuth();
export function useAuth() {
  return useContext(AuthContext);
}
