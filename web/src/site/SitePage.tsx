import type { ReactNode } from 'react';

import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

import './site.css';

/** The frame of the main website's public pages: header, content, footer. */
export function SitePage({
  hasNav = true,
  actions,
  className,
  children,
}: {
  hasNav?: boolean;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className ? `site ${className}` : 'site'}>
      <SiteHeader hasNav={hasNav} actions={actions} />
      <main className="site-main">{children}</main>
      <SiteFooter />
    </div>
  );
}
