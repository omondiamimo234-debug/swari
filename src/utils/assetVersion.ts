export function withAssetVersion(url: string | undefined, version?: string): string {
  const clean = String(url || '').trim();
  if (!clean) return '';
  if (!version) return clean;
  if (clean.startsWith('data:') || clean.startsWith('blob:')) return clean;
  const ver = encodeURIComponent(version.replace(/[^a-zA-Z0-9_-]/g, ''));
  if (!ver) return clean;
  try {
    const u = new URL(clean, typeof window !== 'undefined' ? window.location.origin : 'https://swaribet.shop');
    u.searchParams.set('v', ver);
    return /^https?:\/\//i.test(clean) ? u.toString() : `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return `${clean}${clean.includes('?') ? '&' : '?'}v=${ver}`;
  }
}
