import { Button } from '@astryxdesign/core/Button';
import { HStack } from '@astryxdesign/core/Stack';
import { TopNav, TopNavHeading, TopNavItem } from '@astryxdesign/core/TopNav';
import type { ReactNode } from 'react';

import { DOWNLOAD, LANDING_SECTIONS, MAIN_SITE } from './links';

/**
 * The header of the main website's pages: the name links to its landing, `hasNav` adds the landing's
 * sections and the download button. `actions` go before the download button.
 */
export function SiteHeader({ hasNav, actions }: { hasNav: boolean; actions?: ReactNode }) {
  return (
    <header className="site-header">
      <TopNav
        label="Разделы сайта"
        heading={
          <TopNavHeading
            heading="ITMO.Widgets"
            headingHref={MAIN_SITE}
            logo={<img className="site-logo" src="/img/icon.webp" alt="" width={28} height={28} />}
          />
        }
        startContent={
          hasNav ? (
            <>
              {LANDING_SECTIONS.map((section) => (
                <TopNavItem key={section.href} className="site-nav-anchor" label={section.label} href={section.href} />
              ))}
            </>
          ) : undefined
        }
        endContent={
          hasNav || actions ? (
            <HStack gap={3} vAlign="center">
              {actions}
              {hasNav ? <Button className="site-nav-download" label="Скачать" variant="primary" href={DOWNLOAD} /> : null}
            </HStack>
          ) : undefined
        }
      />
    </header>
  );
}
