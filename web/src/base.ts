/** Where the service is served: `/`, or `/ideas/` in a build with `FEEDBACK_BASE=/ideas/`. */
export const BASE = import.meta.env.BASE_URL;

/** An address of this service from its path: `/api/meta`, `/admin`. */
export const here = (path: string) => BASE + path.replace(/^\//, '');
