import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  APP_THEMES,
  DEFAULT_THEME_ID,
  getTheme,
  isThemeId,
  type AppTheme,
} from '../lib/themes';

const THEME_STORAGE_KEY = 'kitaplik.theme';
const MOTION_STORAGE_KEY = 'kitaplik.themeMotion';

interface ThemeContextValue {
  theme: AppTheme;
  themes: AppTheme[];
  setThemeId: (id: string) => void;
  motionEnabled: boolean;
  setMotionEnabled: (enabled: boolean) => void;
  prefersReducedMotion: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredThemeId(): string {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored && isThemeId(stored) ? stored : DEFAULT_THEME_ID;
  } catch {
    return DEFAULT_THEME_ID;
  }
}

function readStoredMotion(): boolean | null {
  try {
    const stored = window.localStorage.getItem(MOTION_STORAGE_KEY);
    if (stored === '0') return false;
    if (stored === '1') return true;
  } catch {
    // Storage may be unavailable (private mode); use the default.
  }
  return null;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeId, setThemeIdState] = useState<string>(readStoredThemeId);
  const [storedMotion, setStoredMotion] = useState<boolean | null>(readStoredMotion);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() =>
    typeof window === 'undefined'
      ? false
      : window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const theme = useMemo(() => getTheme(themeId), [themeId]);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setPrefersReducedMotion(query.matches);
    handleChange();
    query.addEventListener('change', handleChange);
    return () => query.removeEventListener('change', handleChange);
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme.id;
    root.style.colorScheme = theme.colorScheme;
    for (const [name, value] of Object.entries(theme.tokens)) {
      root.style.setProperty(name, value);
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme.tokens['--bg']);
  }, [theme]);

  const setThemeId = useCallback((id: string) => {
    const next = getTheme(id);
    setThemeIdState(next.id);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next.id);
    } catch {
      // Theme still changes for this session if storage is unavailable.
    }
  }, []);

  const setMotionEnabled = useCallback((enabled: boolean) => {
    setStoredMotion(enabled);
    try {
      window.localStorage.setItem(MOTION_STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // The toggle still works for this session if storage is unavailable.
    }
  }, []);

  const motionEnabled = !prefersReducedMotion && (storedMotion ?? true);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      themes: APP_THEMES,
      setThemeId,
      motionEnabled,
      setMotionEnabled,
      prefersReducedMotion,
    }),
    [theme, setThemeId, motionEnabled, setMotionEnabled, prefersReducedMotion],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useAppTheme, ThemeProvider içinde kullanılmalıdır.');
  return value;
}
