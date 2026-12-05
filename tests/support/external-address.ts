const LOCAL_HOSTNAMES = ['localhost', '127.0.0.1', '[::1]'];
const VERCEL_TOOLBAR_HOSTNAMES = ['vercel.live', 'vercel.com', 'assets.vercel.com'];

const escapeForPattern = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const anyPort = (hostnames: readonly string[]) => `(?:${hostnames.map(escapeForPattern).join('|')})(?::\\d+)?`;

export function externalAddress(siteURL: URL | undefined): RegExp {
  const deployed = siteURL !== undefined && !LOCAL_HOSTNAMES.includes(siteURL.hostname);
  const allowed = [
    ...(siteURL ? [escapeForPattern(siteURL.host)] : []),
    anyPort(LOCAL_HOSTNAMES),
    ...(deployed ? [anyPort(VERCEL_TOOLBAR_HOSTNAMES)] : []),
  ];
  return new RegExp(`^https?://(?!(?:[^/?#@]*@)?(?:${allowed.join('|')})(?:[/?#]|$))`);
}

export const isExternal = (url: URL, siteURL: URL | undefined) => externalAddress(siteURL).test(url.href);
