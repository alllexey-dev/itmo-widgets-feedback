/** True when the file matches an `accept` list like the file input's: "image/*,video/*,.heic". Empty accepts all. */
export function accepts(accept: string, file: { name: string; type: string }): boolean {
  const rules = accept
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
  if (rules.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith('.')) return name.endsWith(rule);
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

/** Video by type or, when the browser leaves the type empty, by extension. */
export function isVideo(file: { name: string; type: string }): boolean {
  return file.type.startsWith('video/') || /\.(mov|mp4|m4v|webm|mkv)$/i.test(file.name);
}

/** An image the browser can draw as a preview (HEIC is an image, but most browsers cannot show it). */
export function hasPreview(file: { name: string; type: string }): boolean {
  if (/\.(heic|heif)$/i.test(file.name) || /image\/hei[cf]/.test(file.type)) return false;
  return file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|avif)$/i.test(file.name);
}

const units = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'];

/** "1,5 МБ": binary units with a Russian decimal comma, for file sizes and limits. */
export function fileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Б';
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const scaled = bytes / 1024 ** exp;
  return `${scaled.toFixed(scaled >= 10 || exp === 0 ? 0 : 1).replace('.', ',')} ${units[exp]}`;
}

export type FileRules = { accept: string; maxFiles: number; maxSize: (file: File) => number };

/**
 * Adds picked, dropped or pasted files to the list. Files over the limits are left out; `problem` says
 * why (the last reason wins), so the form can show it under the picker.
 */
export function addFiles(current: File[], added: Iterable<File>, rules: FileRules): { files: File[]; problem: string } {
  let problem = '';
  const files = [...current];
  for (const f of added) {
    if (files.length >= rules.maxFiles) {
      problem = `Можно приложить не больше ${rules.maxFiles}`;
      break;
    }
    if (!accepts(rules.accept, f)) problem = `«${f.name}» — неподходящий тип файла`;
    else if (f.size > rules.maxSize(f)) problem = `«${f.name}» больше ${fileSize(rules.maxSize(f))}`;
    else files.push(f);
  }
  return { files, problem };
}
