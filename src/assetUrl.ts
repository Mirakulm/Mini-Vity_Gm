/**
 * Resolves asset paths cleanly across Vite dev/preview, GitHub Pages, and the optional
 * single-file portable HTML build (`scripts/standalone.mjs`), which supplies an in-memory Blob URL map.
 */
export function assetUrl(path: string): string {
  const map = (window as Window & { southwindAssets?: Record<string, string> }).southwindAssets;
  if (!map) return path;
  if (map[path]) return map[path];
  if (path.startsWith('./') && map[path.slice(2)]) return map[path.slice(2)];
  return path;
}
