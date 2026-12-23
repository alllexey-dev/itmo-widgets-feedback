import type { Kind, Platform } from "./api";

/**
 * What the app can pass in the link to the form, so users do not have to type it:
 * https://widgets.alllexey.dev/ideas/?kind=bug&platform=android&version=2.3.0&device=Pixel%207
 */
export type LaunchContext = { kind: Kind; platform: Platform; version: string; device: string };

const kinds: Kind[] = ["bug", "idea", "other"];
const platforms: Platform[] = ["android", "ios", "web"];

export function readLaunchContext(search: string): LaunchContext {
  const q = new URLSearchParams(search);
  const kind = q.get("kind") as Kind;
  const platform = (q.get("platform") ?? "").toLowerCase() as Platform;
  return {
    kind: kinds.includes(kind) ? kind : "bug",
    platform: platforms.includes(platform) ? platform : "",
    version: (q.get("version") ?? "").trim().slice(0, 40),
    device: (q.get("device") ?? "").trim().slice(0, 120),
  };
}
