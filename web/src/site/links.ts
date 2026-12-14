/** Addresses of the main website and the project; the feedback site links back to them as plain links. */
export const MAIN_SITE = 'https://widgets.alllexey.dev';
export const PRIVACY = `${MAIN_SITE}/privacy.html`;
export const DELETE_ACCOUNT = `${MAIN_SITE}/delete-account`;
export const GITHUB = 'https://github.com/alllexey-dev/ITMO.Widgets';
export const TELEGRAM = 'https://t.me/itmowidgets';

/** Sections of the main website's landing, as its own pages link to them. */
export const LANDING_SECTIONS = [
  { label: 'Возможности', href: `${MAIN_SITE}/#features` },
  { label: 'Агент и MCP', href: `${MAIN_SITE}/#tools` },
  { label: 'Данные', href: `${MAIN_SITE}/#privacy` },
  { label: 'Скачать', href: `${MAIN_SITE}/#download` },
] as const;
export const DOWNLOAD = `${MAIN_SITE}/#download`;
