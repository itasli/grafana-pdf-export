import { GAP_PX, GRID_PX, H2_PX, TITLE_PX } from './constants';

// u(n): n virtual px in CSS. 100cqw = width of .pdfx (container), resolved at print time: Chromium lays out the
// print on a width that depends on the content (1047 to 1300 px for 277 mm), so everything follows that width and
// pagination is computed in virtual px (Chromium >= 140 to divide two lengths).
export function u(n: number | string) {
  return `calc(${n} * 100cqw / ${GRID_PX})`;
}

export const CSS = `
html.pdfx-on, html.pdfx-on body { height: auto !important; overflow: visible !important; background: #fff !important; color-scheme: light !important; }
html.pdfx-on body > :not(.pdfx) { display: none !important; }
.pdfx { background: #fff; color: #1d2129; font-family: Inter, Helvetica, Arial, sans-serif; container-type: inline-size; }
.pdfx header { margin-bottom: ${u(24)}; padding-bottom: ${u(14)}; border-bottom: ${u(2)} solid #1d2129; }
.pdfx .top { display: flex; align-items: baseline; justify-content: space-between; gap: ${u(30)}; }
.pdfx h1 { font-size: ${u(30)}; font-weight: 700; margin: 0; line-height: 1.2; letter-spacing: -.01em; }
.pdfx .gen { font-size: ${u(13)}; color: #8a909b; white-space: nowrap; }
.pdfx .facts { margin-top: ${u(6)}; font-size: ${u(15)}; color: #1d2129; }
.pdfx .facts span + span { margin-left: ${u(28)}; }
.pdfx .facts span { white-space: nowrap; display: inline-block; }
.pdfx .facts i { font-style: normal; color: #8a909b; margin-right: ${u(6)}; }
.pdfx .block { break-inside: avoid; page-break-inside: avoid; }
.pdfx .newpage { break-before: page; page-break-before: always; }
.pdfx h2 { box-sizing: border-box; height: ${u(H2_PX - 12)}; line-height: ${u(H2_PX - 16)}; margin: 0 0 ${u(12)}; font-size: ${u(20)}; font-weight: 600; color: #1d2129; border-bottom: 1px solid #c9ced6; overflow: hidden; }
.pdfx .line { position: relative; margin-bottom: ${u(GAP_PX)}; overflow: hidden; }
.pdfx .grid { position: absolute; top: 0; left: 0; width: ${GRID_PX}px; transform-origin: 0 0; transform: scale(calc(100cqw / ${GRID_PX}px)); }
.pdfx .panel { position: absolute; top: 0; box-sizing: border-box; border: 1px solid #dfe3e8; border-radius: 6px; overflow: hidden; background: #fff; }
.pdfx .panel h3 { box-sizing: border-box; height: ${TITLE_PX}px; line-height: ${TITLE_PX - 1}px; margin: 0; padding: 0 10px; font-size: 13px; font-weight: 600; color: #1d2129; background: #f7f8fa; border-bottom: 1px solid #eceef1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.pdfx .viz { transform-origin: 0 0; }
.pdfx .panel h3 .more { float: right; font-size: 11px; font-weight: 400; color: #8a909b; }
/* cell borders always visible (empty or coloured cells included): ARIA roles, no Grafana class */
.pdfx [role="gridcell"], .pdfx [role="columnheader"] { box-shadow: inset -1px -1px 0 rgba(0, 0, 0, .13); }
.pdfx .err { color: #b00; padding: 8px; }
.pdfx .limit { font-size: ${u(15)}; color: #6e7480; border-top: 1px solid #c9ced6; padding-top: ${u(8)}; break-inside: avoid; }
`;
