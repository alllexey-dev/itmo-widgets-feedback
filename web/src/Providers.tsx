import { InternationalizationProvider } from '@astryxdesign/core/i18n';
import ruRU from '@astryxdesign/core/locales/ru-RU.generated.js';
import { Theme } from '@astryxdesign/core/theme';
import { ToastViewport } from '@astryxdesign/core/Toast';
import type { ReactNode } from 'react';

import { widgetsTheme } from './theme/widgets.js';

// The Russian catalog of Astryx 0.7.16 has no tooltip for the clear button of a field: without this
// line it says "Clear" (the same fix as on the main website).
const MESSAGES = { 'ru-RU': { ...ruRU, '@astryx.inputClearButton.tooltip': 'Очистить' } };

/**
 * The theme of the main website in the system's colour scheme (as its public pages), Astryx in Russian
 * and toasts.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <Theme theme={widgetsTheme} mode="system">
      <InternationalizationProvider locale="ru-RU" messages={MESSAGES}>
        <ToastViewport>{children}</ToastViewport>
      </InternationalizationProvider>
    </Theme>
  );
}
