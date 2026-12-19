/** Nur die zwei Dateien, die der H5P-Import liest (`h5p.json`, `content/content.json`), und höchstens 20 MB entpackt (WEB-K-3). */
export function h5pFilter(): (file: { name: string; originalSize: number }) => boolean {
  let total = 0;
  return (file) => {
    if (file.name !== 'h5p.json' && file.name !== 'content/content.json') return false;
    total += file.originalSize;
    if (total > 20 * 1024 * 1024) throw new Error('H5P-Paket entpackt zu groß');
    return file.originalSize <= 20 * 1024 * 1024;
  };
}
