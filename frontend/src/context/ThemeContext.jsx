import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => localStorage.getItem('os_theme_override') || 'light');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const setTheme = useCallback((next) => {
    const resolved = typeof next === 'function' ? next(theme) : next;
    localStorage.setItem('os_theme_override', resolved);
    setThemeState(resolved);
  }, [theme]);

  // Aplica o padrão global sem gravá-lo como preferência pessoal do usuário.
  const setPlatformTheme = useCallback((next) => setThemeState(next), []);
  const toggle = useCallback(() => {
    setTheme((current) => current === 'dark' ? 'light' : 'dark');
  }, [setTheme]);

  return <ThemeContext.Provider value={{ theme, toggle, setTheme, setPlatformTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
