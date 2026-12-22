import { AppShell } from '@astryxdesign/core/AppShell';
import { Header } from '@itmo-widgets/frame';
import type { ReactNode } from 'react';

import { SiteFooter } from './SiteFooter';

import './site.css';

const IDEAS = { id: 'ideas', name: 'Идеи', path: '/ideas/' };

/** The frame of the service: the header of the site, the content and the footer. */
export function SitePage({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
  return (
    <AppShell contentPadding={0} variant="section" topNav={<Header current={IDEAS} end={actions} />}>
      <div className="site">
        <div className="site-main">{children}</div>
        <SiteFooter />
      </div>
    </AppShell>
  );
}
