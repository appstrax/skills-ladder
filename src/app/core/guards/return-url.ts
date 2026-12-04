/**
 * Where to go after signing in. Only same-app paths are allowed, so a crafted link cannot send
 * someone off-site, and the auth pages are refused so signing in cannot loop back to itself.
 */
export function safeReturnUrl(url: string | null): string {
  const ok =
    !!url &&
    url.startsWith('/') &&
    !url.startsWith('//') &&
    !url.includes('\\') &&
    !/^\/(signin|signup)(\/|\?|#|$)/.test(url);
  return ok ? url : '/dashboard';
}
