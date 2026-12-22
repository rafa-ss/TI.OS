import axios from 'axios';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1', timeout: 30000 });

export function resolveSchoolPortalAssetUrl(url) {
  if (!url || /^(https?:|data:|blob:)/i.test(url)) return url || '';
  try { return new URL(url, api.defaults.baseURL || window.location.origin).toString(); }
  catch { return url; }
}
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('school_portal_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use((response) => response, (error) => {
  if (error.response?.status === 401) localStorage.removeItem('school_portal_token');
  return Promise.reject(error);
});
export default api;
