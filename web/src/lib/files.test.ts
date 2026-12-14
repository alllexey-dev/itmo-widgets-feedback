import { describe, expect, it } from 'vitest';
import { addFiles, fileSize, hasPreview, isVideo } from './files';

const file = (name: string, type: string, size: number) => new File([new Uint8Array(size)], name, { type });
const rules = { accept: 'image/*,video/*,.heic,.heif,.mov', maxFiles: 2, maxSize: (f: File) => (isVideo(f) ? 100 : 10) };

describe('fileSize', () => {
  it.each([
    [0, '0 Б'],
    [512, '512 Б'],
    [1536, '1,5 КБ'],
    [15 * 1024 * 1024, '15 МБ'],
  ])('%i -> %s', (bytes, text) => {
    expect(fileSize(bytes)).toBe(text);
  });
});

describe('addFiles', () => {
  it('keeps files within the limits', () => {
    const { files, problem } = addFiles([], [file('a.png', 'image/png', 5), file('b.mov', '', 50)], rules);
    expect(files.map((f) => f.name)).toEqual(['a.png', 'b.mov']);
    expect(problem).toBe('');
  });

  it('refuses a file over its own limit', () => {
    const { files, problem } = addFiles([], [file('a.png', 'image/png', 50)], rules);
    expect(files).toEqual([]);
    expect(problem).toBe('«a.png» больше 10 Б');
  });

  it('refuses another type and more files than allowed', () => {
    expect(addFiles([], [file('a.pdf', 'application/pdf', 1)], rules).problem).toBe('«a.pdf» — неподходящий тип файла');
    const full = [file('a.png', 'image/png', 1), file('b.png', 'image/png', 1)];
    expect(addFiles(full, [file('c.png', 'image/png', 1)], rules)).toMatchObject({ files: full, problem: 'Можно приложить не больше 2' });
  });

  it('shows no preview for HEIC', () => {
    expect(hasPreview(file('a.heic', 'image/heic', 1))).toBe(false);
    expect(hasPreview(file('a.jpg', 'image/jpeg', 1))).toBe(true);
  });
});
