import { lazy, Suspense, useEffect, useLayoutEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { ToastProvider } from './hooks/useToast';
import LibraryPage from './pages/LibraryPage';
import NotFoundPage from './pages/NotFoundPage';
import { BrandMark } from './components/Brand';
import { ThemeAtmosphere } from './components/ThemeAtmosphere';
import { ThemeProvider } from './hooks/useTheme';

// The editor and the PDF reader are only loaded when they are needed, so the
// library opens quickly.
const ReaderPage = lazy(() => import('./pages/ReaderPage'));
const WriterPage = lazy(() => import('./pages/WriterPage'));
const PrintPage = lazy(() => import('./pages/PrintPage'));

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

function ReaderSurface() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    if (pathname.startsWith('/read/')) {
      document.body.dataset.surface = 'reader';
    } else {
      delete document.body.dataset.surface;
    }
    return () => {
      delete document.body.dataset.surface;
    };
  }, [pathname]);

  return null;
}

function RouteFallback() {
  return (
    <div className="route-fallback" role="status" aria-live="polite">
      <BrandMark size={42} />
      <span>Kitaplık hazırlanıyor…</span>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ReaderSurface />
      <ThemeAtmosphere />
      <ToastProvider>
        <ScrollToTop />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<LibraryPage />} />
            <Route path="/read/:id" element={<ReaderPage />} />
            <Route path="/write" element={<WriterPage />} />
            <Route path="/write/:id" element={<WriterPage />} />
            <Route path="/print/:id" element={<PrintPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </ToastProvider>
    </ThemeProvider>
  );
}
