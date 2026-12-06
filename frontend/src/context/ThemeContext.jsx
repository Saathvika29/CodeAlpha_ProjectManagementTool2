/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext(null);

function resolveTheme(pref) {
  if (pref === 'system') {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  return pref === 'dark' ? 'dark' : 'light';
}

export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(
    () => localStorage.getItem('taskflow_theme') || 'light'
  );
  const [resolvedTheme, setResolvedTheme] = useState(() =>
    resolveTheme(localStorage.getItem('taskflow_theme') || 'light')
  );

  const applyTheme = useCallback((pref) => {
    const actual = resolveTheme(pref);
    setPreference(pref);
    setResolvedTheme(actual);
    localStorage.setItem('taskflow_theme', pref);
    document.documentElement.setAttribute('data-theme', actual);
  }, []);

  useEffect(() => {
    applyTheme(preference);
  }, [preference, applyTheme]);

  const toggleTheme = useCallback(() => {
    applyTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, applyTheme]);

  return (
    <ThemeContext.Provider
      value={{
        theme: resolvedTheme,
        preference,
        setThemePreference: applyTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
