import { PLUGIN_ID } from './constants';

// Export link: current dashboard URL (time range, timezone, variables, tab) to /render/.../print as an A4 PDF.
// Limitation: panel menu entry, the top bar is not open to third-party plugins in Grafana 13.1.
export function exportUrl(pathname: string, search: string, sub: string): string | null {
  const m = pathname.slice(sub.length).match(/^\/d\/([^/]+)/);
  if (!m) {
    return null;
  }
  const q = new URLSearchParams(search);
  ['kiosk', 'viewPanel', 'editPanel', 'editview', 'inspect', 'shareView'].forEach((k) => q.delete(k));
  q.set('uid', m[1]);
  q.set('theme', 'light');
  q.set('encoding', 'pdf');
  q.set('pdf.format', 'A4');
  q.set('kiosk', 'true');
  return `${sub}/render/a/${PLUGIN_ID}/print?${q.toString()}`;
}
