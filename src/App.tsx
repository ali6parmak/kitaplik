import { lazy, Suspense, useEffect, useLayoutEffect } from 'react';
import {
  createBrowserRouter,
  createHashRouter,
  Outlet,
  RouterProvider,
  useLocation,
} from 'react-router-dom';
import { ToastProvider } from './hooks/useToast';
import LibraryPage from './pages/LibraryPage';
import NotFoundPage from './pages/NotFoundPage';
import { BrandMark } from './components/Brand';
import { ThemeAtmosphere } from './components/ThemeAtmosphere';
import { ThemeProvider } from './hooks/useTheme';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { UpdateBanner } from './components/UpdateBanner';
import { t } from './lib/i18n';
import { isLocalAppRuntime } from './lib/runtime';


// The editor and the PDF reader are only loaded when they are needed, so the
// library opens quickly.
const ReaderPage = lazy(() => import('./pages/ReaderPage'));
const WriterPage = lazy(() => import('./pages/WriterPage'));
const DocumentEditorPage = lazy(() => import('./pages/DocumentEditorPage'));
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
      <span>{t("Kitaplık hazırlanıyor…")}</span>
    </div>
  );
}

function AppShell() {
  const location = useLocation();

  return (
    <ThemeProvider>
      <ReaderSurface />
      <ThemeAtmosphere />
      <ToastProvider>
        <ScrollToTop />
        <UpdateBanner />
        <Suspense fallback={<RouteFallback />}>
          <AppErrorBoundary key={location.pathname}>
            <Outlet />
          </AppErrorBoundary>
        </Suspense>
      </ToastProvider>
    </ThemeProvider>
  );
}

const routes = [
  {
    element: <AppShell />,
    children: [
      { path: '/', element: <LibraryPage /> },
      { path: '/read/:id', element: <ReaderPage /> },
      { path: '/edit/:id', element: <DocumentEditorPage /> },
      { path: '/write', element: <WriterPage /> },
      { path: '/write/:id', element: <WriterPage /> },
      { path: '/print/:id', element: <PrintPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

// Tauri serves a static bundle without a history fallback. Hash routes keep
// reloads on reader/editor pages working in the desktop and mobile shells.
const router = isLocalAppRuntime()
  ? createHashRouter(routes)
  : createBrowserRouter(routes);

export default function App() {
  return <RouterProvider router={router} />;
}
