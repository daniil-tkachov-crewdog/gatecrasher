export const withScheme = (url: string): string => (/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);

export function validUrl(url: string): boolean {
  try {
    return new URL(withScheme(url)).hostname.includes('.');
  } catch {
    return false;
  }
}
