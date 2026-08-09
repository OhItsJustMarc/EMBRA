/**
 * Browser capabilities are optional in embedded and restricted web views. The HMI must retain
 * its offline baseline when a presentation-only capability, such as media queries, is absent.
 */
export function getMediaQueryList(query: string): MediaQueryList | undefined {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return undefined;
  }

  try {
    return window.matchMedia(query);
  } catch {
    return undefined;
  }
}

export function mediaQueryMatches(query: string): boolean {
  return getMediaQueryList(query)?.matches ?? false;
}
