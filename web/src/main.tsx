import './styles';

import { Center } from '@astryxdesign/core/Center';
import { Spinner } from '@astryxdesign/core/Spinner';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';

import { Providers } from './Providers';
import { PublicPage } from './public/PublicPage';

const AdminPage = lazy(() => import('./admin/AdminPage'));

// Two pages, no router: Caddy puts /admin behind Authelia, everything else is the public form.
const isAdmin = location.pathname === '/admin' || location.pathname.startsWith('/admin/');

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <Providers>
      {isAdmin ? (
        <Suspense
          fallback={
            <Center minHeight="100dvh">
              <Spinner size="lg" aria-label="Загружаем" />
            </Center>
          }
        >
          <AdminPage />
        </Suspense>
      ) : (
        <PublicPage />
      )}
    </Providers>
  </StrictMode>,
);
