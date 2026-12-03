import { AnimatePresence, motion } from 'motion/react';
import React, { useCallback, useEffect, useState } from 'react';
import { OwnerAuthScreen } from './components/owner/OwnerAuthScreen';
import { OwnerDashboard } from './components/owner/OwnerDashboard';
import { PublicPortfolio } from './components/PublicPortfolio';
import { ThemeProvider } from './context/ThemeContext';
import { DEFAULT_PORTFOLIO } from './data/defaultPortfolio';
import type { OwnerAuthStatus, PortfolioData } from './types/portfolio';

function isOwnerUrl(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.hash === '#/owner' ||
    window.location.pathname === '/owner' ||
    window.location.pathname.endsWith('/owner')
  );
}

function PortfolioShell() {
  const [route, setRoute] = useState<'public' | 'owner'>(() => (isOwnerUrl() ? 'owner' : 'public'));
  const [portfolio, setPortfolio] = useState<PortfolioData>(DEFAULT_PORTFOLIO);
  const [hasBackendApi, setHasBackendApi] = useState(true);
  const [loadingPortfolio, setLoadingPortfolio] = useState(true);
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<OwnerAuthStatus>({
    authenticated: false,
    setupRequired: false,
    envManaged: false,
    ownerEmail: 'rakesh45khs@gmail.com',
  });

  const navigate = useCallback(
    (nextRoute: 'public' | 'owner') => {
      setRoute(nextRoute);
      if (!hasBackendApi || import.meta.env.BASE_URL === './') {
        const nextHash = nextRoute === 'owner' ? '#/owner' : '#home';
        if (window.location.hash !== nextHash) {
          window.location.hash = nextHash;
        }
        return;
      }
      const targetPath = nextRoute === 'owner' ? '/owner' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
    },
    [hasBackendApi],
  );

  useEffect(() => {
    const onRouteChange = () => {
      setRoute(isOwnerUrl() ? 'owner' : 'public');
    };
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
    return () => {
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, []);

  const fetchPublicPortfolio = useCallback(async () => {
    try {
      const res = await fetch('/api/portfolio');
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as PortfolioData;
        setPortfolio(data);
        setHasBackendApi(true);
      } else {
        setHasBackendApi(false);
      }
    } catch {
      // Fallback to default seed data on static hosting (e.g. GitHub Pages)
      setHasBackendApi(false);
    } finally {
      setLoadingPortfolio(false);
    }
  }, []);

  const fetchOwnerAuthStatus = useCallback(async (token: string | null) => {
    try {
      const res = await fetch('/api/owner/auth-status', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as OwnerAuthStatus;
        setAuthStatus(data);
        setHasBackendApi(true);
        if (!data.authenticated && token) {
          setOwnerToken(null);
        }
      } else {
        setHasBackendApi(false);
      }
    } catch {
      setHasBackendApi(false);
    }
  }, []);

  useEffect(() => {
    fetchPublicPortfolio();
  }, [fetchPublicPortfolio]);

  useEffect(() => {
    if (route === 'owner') {
      fetchOwnerAuthStatus(ownerToken);
    }
  }, [route, ownerToken, fetchOwnerAuthStatus]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        navigate('owner');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate]);

  return (
    <>
      <AnimatePresence>
        {loadingPortfolio && (
          <motion.div
            key="loader"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white dark:bg-zinc-950"
          >
            <motion.div
              animate={{ scale: [0.96, 1.04, 0.96] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white"
            >
              Rakesh D K
            </motion.div>
            <div className="mt-4 h-0.5 w-28 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <motion.div
                animate={{ x: ['-100%', '100%'] }}
                transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                className="h-full w-1/2 rounded-full bg-rose-600"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {route === 'owner' ? (
        ownerToken && authStatus.authenticated ? (
          <OwnerDashboard
            token={ownerToken}
            ownerEmail={authStatus.ownerEmail}
            envManaged={authStatus.envManaged}
            onLogout={() => {
              setOwnerToken(null);
              setAuthStatus((prev) => ({ ...prev, authenticated: false }));
            }}
            onExitToPublic={() => {
              fetchPublicPortfolio();
              navigate('public');
            }}
            onPublishedUpdate={(published) => setPortfolio(published)}
          />
        ) : (
          <OwnerAuthScreen
            authStatus={authStatus}
            hasBackendApi={hasBackendApi}
            onAuthenticated={(tok) => {
              setOwnerToken(tok);
              setAuthStatus((prev) => ({ ...prev, authenticated: true, setupRequired: false }));
            }}
            onBackToPortfolio={() => navigate('public')}
          />
        )
      ) : (
        <PublicPortfolio
          portfolio={portfolio}
          hasBackendApi={hasBackendApi}
          isAuthenticatedOwner={Boolean(ownerToken && authStatus.authenticated)}
          onOpenOwner={() => navigate('owner')}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <PortfolioShell />
    </ThemeProvider>
  );
}
