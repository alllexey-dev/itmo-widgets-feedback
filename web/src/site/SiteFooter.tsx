import { Link } from '@astryxdesign/core/Link';
import { HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';

import { BrandIcon } from './BrandIcon';
import { DELETE_ACCOUNT, GITHUB, MAIN_SITE, PRIVACY, TELEGRAM } from './links';

/** The footer of the main website's pages, with a link back to the site in place of this form. */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-wrap site-footer-inner">
        <HStack as="nav" aria-label="Ссылки" gap={5} wrap="wrap" vAlign="center">
          <Link href={MAIN_SITE} isStandalone color="secondary">
            Сайт ITMO.Widgets
          </Link>
          <Link href={PRIVACY} isStandalone color="secondary">
            Политика конфиденциальности
          </Link>
          <Link href={DELETE_ACCOUNT} isStandalone color="secondary">
            Удаление аккаунта
          </Link>
          <Link href={GITHUB} isStandalone color="secondary" target="_blank" rel="noreferrer">
            <BrandIcon className="site-brand-icon" brand="github" />
            GitHub
          </Link>
          <Link href={TELEGRAM} isStandalone color="secondary" target="_blank" rel="noreferrer">
            <BrandIcon className="site-brand-icon" brand="telegram" />
            Telegram
          </Link>
        </HStack>
        <Text type="supporting" color="secondary">
          © 2026 alllexey · Неофициальное приложение. Не связано с Университетом ИТМО.
        </Text>
      </div>
    </footer>
  );
}
