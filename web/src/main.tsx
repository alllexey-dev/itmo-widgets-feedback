import '@itmo-widgets/frame/styles.css';

import { Center } from '@astryxdesign/core/Center';
import { Spinner } from '@astryxdesign/core/Spinner';
import { configureSite, FrameProviders, start } from '@itmo-widgets/frame';
import { lazy, StrictMode, Suspense } from 'react';

import { BASE, here } from './base';
import { PublicPage } from './public/PublicPage';
import { MAIN_SITE } from './site/links';

const AdminPage = lazy(() => import('./admin/AdminPage'));

// On its own domain the service cannot ask the site who the visitor is: the header only links there.
if (BASE === '/') configureSite(MAIN_SITE);

// Two pages, no router: /admin is behind Authelia, everything else is the public form.
const isAdmin = location.pathname === here('/admin') || location.pathname.startsWith(here('/admin/'));

start(
  <StrictMode>
    <FrameProviders>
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
    </FrameProviders>
  </StrictMode>,
);
