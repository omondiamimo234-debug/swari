function isImmutableCdnUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    // Uploadcare UUID URLs are content-addressed and served with max-age=31556926, immutable
    if (host.endsWith('.ucarecd.net') || host === 'ucarecdn.com' || host.endsWith('.ucarecdn.com')) {
      return true;
    }
    // Firebase Storage download URLs with access token are versioned per upload
    if (host === 'firebasestorage.googleapis.com' && u.searchParams.has('token')) {
      return true;
    }
    // Cloudinary versioned URLs (/v1234567890/) are immutable
    if (host === 'res.cloudinary.com' && /\/v\d+\//.test(u.pathname)) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function withAssetVersion(url: string | undefined, version?: string): string {
  const clean = String(url || '').trim();
  if (!clean) return '';
  if (!version) return clean;
  if (clean.startsWith('data:') || clean.startsWith('blob:')) return clean;
  if (isImmutableCdnUrl(clean)) return clean;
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
