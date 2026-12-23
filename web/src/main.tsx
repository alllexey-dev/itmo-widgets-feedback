import '@itmo-widgets/frame/styles.css';

import { Center } from '@astryxdesign/core/Center';
import { Spinner } from '@astryxdesign/core/Spinner';
import { FrameProviders, Missing, start } from '@itmo-widgets/frame';
import { lazy, StrictMode, Suspense } from 'react';

import { here, IDEAS } from './base';
import { PublicPage } from './public/PublicPage';

const AdminPage = lazy(() => import('./admin/AdminPage'));

// Two pages, no router: the form and the moderation. The server answers 404 to any other address.
const path = location.pathname.replace(/\/$/, '');
const isAdmin = path === here('/admin');
const isForm = `${path}/` === here('/');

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
      ) : isForm ? (
        <PublicPage />
      ) : (
        <Missing current={IDEAS} />
      )}
    </FrameProviders>
  </StrictMode>,
);
