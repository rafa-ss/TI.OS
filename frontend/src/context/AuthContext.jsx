import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);
const ROOT_EMAIL = 'rafasantos.tec@gmail.com';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [permissions, setPermissions] = useState({});
  const [loading, setLoading] = useState(true);

  const loadPermissions = useCallback(async (currentUser) => {
    if (!currentUser) { setPermissions({}); return; }
    if (currentUser.email?.toLowerCase() === ROOT_EMAIL || currentUser.role === 'superadmin') {
      setPermissions({});
      return;
    }
    try {
      const { data } = await api.get('/users/me/permissions', { params: { _t: Date.now() } });
      setPermissions(data.permissions || {});
    } catch { setPermissions({}); }
  }, []);

  const loadMe = useCallback(async () => {
    const token = localStorage.getItem('os_token');
    if (!token) { setLoading(false); return; }
    try {
      const { data } = await api.get('/auth/me', {
        params: { _t: Date.now() },
        headers: { 'Cache-Control': 'no-cache' },
      });
      setUser(data.user);
      await loadPermissions(data.user);
    } catch {
      localStorage.removeItem('os_token');
      setUser(null);
      setPermissions({});
    } finally { setLoading(false); }
  }, [loadPermissions]);

  useEffect(() => { loadMe(); }, [loadMe]);

  async function login(email, password) {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('os_token', data.token);
    await loadPermissions(data.user);
    setUser(data.user);
    return data.user;
  }

  function logout() {
    localStorage.removeItem('os_token');
    setUser(null);
    setPermissions({});
    window.location.href = '/login';
  }

  const hasRole = (...roles) => {
    if (!user) return false;
    if (user.email?.toLowerCase() === ROOT_EMAIL || user.role === 'superadmin') return roles.includes('superadmin') || roles.includes('admin');
    return roles.includes(user.role);
  };
  const hasPermission = (module, action = 'access') => {
    if (!user) return false;
    if (user.email?.toLowerCase() === ROOT_EMAIL || user.role === 'superadmin') return true;
    return permissions?.[module]?.[action] === true;
  };

  function updateUser(partial) { setUser((u) => (u ? { ...u, ...partial } : u)); }

  return (
    <AuthContext.Provider value={{ user, permissions, loading, login, logout, hasRole, hasPermission, reload: loadMe, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
