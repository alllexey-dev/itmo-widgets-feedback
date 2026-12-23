import type { NavService } from '@itmo-widgets/frame';

/** Where the site serves this service: `/ideas/`. The proxy strips it, so the server never sees it. */
export const BASE = import.meta.env.BASE_URL;

export const IDEAS: NavService = { id: 'ideas', name: 'Идеи', path: BASE };

/** An address of this service from its path: `/api/meta`, `/admin`. */
export const here = (path: string) => BASE + path.replace(/^\//, '');
