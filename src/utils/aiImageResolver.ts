import cdnMapRaw from '../data/aiImageCdnMap.json';

interface AiImageCdnEntry {
  uuid: string;
  url: string;
  localUrl: string;
}

const CDN_MAP = cdnMapRaw as Record<string, AiImageCdnEntry>;

function extractFilename(input: string): string {
  const clean = String(input || '').trim().split('?')[0];
  const parts = clean.split('/');
  return parts[parts.length - 1] || '';
}

/**
 * Resolves any AI-generated asset path or filename to its fast Uploadcare CDN photo storage URL
 * (served with auto WebP/AVIF & smart quality). Falls back to the optimized local progressive JPEG.
 */
export function resolveAiImage(pathOrFilename: string): string {
  const raw = String(pathOrFilename || '').trim();
  if (!raw) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  const filename = extractFilename(raw);
  const entry = CDN_MAP[filename];
  if (entry?.url) return entry.url;
  if (entry?.localUrl) return entry.localUrl;
  if (raw.startsWith('/src/assets/') || raw.startsWith('/images/')) return raw;
  return filename ? `/images/ai/${filename}` : raw;
}

/**
 * Returns the fast optimized local copy for any AI image (useful for instant onError fallback).
 */
export function resolveAiImageLocalFallback(pathOrFilename: string): string {
  const raw = String(pathOrFilename || '').trim();
  if (!raw) return '';
  const match = Object.values(CDN_MAP).find((e) => e.url === raw || e.localUrl === raw);
  if (match?.localUrl) return match.localUrl;
  const filename = extractFilename(raw);
  if (filename && CDN_MAP[filename]?.localUrl) return CDN_MAP[filename].localUrl;
  return raw;
}
