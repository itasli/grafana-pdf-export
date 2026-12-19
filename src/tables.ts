import { DataFrame, FieldConfigSource } from '@grafana/data';
import { COL_MAX, GRID_SEL, MAX_W, ROW_MAX } from './constants';
import { PanelJson, PanelResult } from './types';

/** Wanted width of each column (px) and columns whose text wraps. */
export interface ColMeasure {
  w: Record<string, number>;
  wrap: Record<string, boolean>;
}

const scrolls = (cs: CSSStyleDeclaration) => cs.overflowY === 'auto' || cs.overflowY === 'scroll';

// Hidden height of the scrolling elements under el (computed styles and sizes only).
export function overflowY(el: HTMLElement) {
  let dy = 0;
  el.querySelectorAll<HTMLElement>('*').forEach((e) => {
    const cs = getComputedStyle(e);
    if (cs.visibility !== 'hidden' && scrolls(cs) && e.clientHeight > 30) {
      dy = Math.max(dy, e.scrollHeight - e.clientHeight);
    }
  });
  return dy > 2 ? dy : 0;
}

// Wanted width of each table column, from the rendering (ARIA roles columnheader / gridcell, aria-colindex;
// offsetWidth and scrollWidth do not depend on the page transform). prev: previous measure, extended.
// The original width of a column is read on the first pass only (before our overrides); afterwards only
// truncated cells count. Beyond COL_MAX, the column is capped and its text wraps.
// Returns null if nothing changed.
// Columns out of view are not in the DOM (virtualisation): their widths come from the grid's
// grid-template-columns, their names from the frame (names, in column order).
export function measureColumns(el: HTMLElement, prev: ColMeasure | null, names: string[]): ColMeasure | null {
  const grid = el.querySelector(GRID_SEL);
  const heads = el.querySelectorAll('[role="columnheader"]');
  if (!grid || !heads.length || !el.querySelector('[role="gridcell"]')) {
    return null;
  }
  const byIndex: Record<string, string> = {};
  const out: ColMeasure = prev ? { w: { ...prev.w }, wrap: { ...prev.wrap } } : { w: {}, wrap: {} };
  let changed = !prev;
  const tpl = getComputedStyle(grid).gridTemplateColumns.split(' ').map(parseFloat);
  if (names.length === tpl.length) {
    names.forEach((n, i) => (byIndex[i + 1] = n));
  }
  heads.forEach((c) => {
    const n = c.textContent?.trim();
    if (n) {
      byIndex[c.getAttribute('aria-colindex')!] = n;
    }
  });
  if (!prev) {
    tpl.forEach((w, i) => {
      if (byIndex[i + 1]) {
        out.w[byIndex[i + 1]] = w;
      }
    });
  }
  el.querySelectorAll<HTMLElement>('[role="gridcell"], [role="columnheader"]').forEach((c) => {
    const n = byIndex[c.getAttribute('aria-colindex')!];
    if (!n || out.wrap[n]) {
      return;
    }
    const w = c.clientWidth;
    let need = c.scrollWidth;
    c.querySelectorAll<HTMLElement>('*').forEach((e) => {
      if (e.clientWidth) {
        need = Math.max(need, e.scrollWidth + w - e.clientWidth);
      }
    });
    if (need <= w + 1) {
      return;
    }
    need += 8;
    if (need > COL_MAX) {
      out.wrap[n] = true;
      need = COL_MAX;
      changed = true;
    }
    if (need > (out.w[n] || 0)) {
      out.w[n] = need;
      changed = true;
    }
  });
  return changed ? out : null;
}

// Column names of a table in order: fields of the first frame, without the hidden ones (custom.hidden by default,
// in the frame or by a byName override). Limitation: other hiding matchers are ignored; if the count does not
// match the grid's columns, only the displayed columns are adjusted.
export function fieldNames(p: PanelJson, pd?: PanelResult): string[] {
  const f0 = pd?.series?.[0];
  if (!f0) {
    return [];
  }
  const fc = p.fieldConfig || {};
  const hidden: Record<string, boolean> = {};
  const rename: Record<string, string> = {};
  for (const o of fc.overrides || []) {
    if (o.matcher.id !== 'byName') {
      continue;
    }
    for (const pr of o.properties) {
      if (pr.id === 'custom.hidden' && pr.value) {
        hidden[o.matcher.options] = true;
      }
      if (pr.id === 'displayName') {
        rename[o.matcher.options] = pr.value;
      }
    }
  }
  const defHidden = fc.defaults?.custom?.hidden;
  return f0.fields
    .filter((f) => !hidden[f.name] && !f.config?.custom?.hidden && !defHidden)
    .map((f) => rename[f.name] || f.config?.displayName || f.name);
}

// Final widths: the table fills its slot (slotW px); if wider, the panel widens (at most MAX_W times) and the
// columns are brought back to the resulting width. sb: scrollbar width.
export function layoutColumns(m: ColMeasure, slotW: number, sb: number) {
  const names = Object.keys(m.w);
  const total = names.reduce((a, n) => a + m.w[n], 0);
  const panelW = Math.round(Math.min(MAX_W * slotW, Math.max(slotW, total + 2 + sb)));
  const k = (panelW - 2 - sb) / total;
  const w: Record<string, number> = {};
  names.forEach((n) => (w[n] = Math.floor(m.w[n] * k)));
  return { panelW, w };
}

// Complete fieldConfig (a saved panel may lack defaults or overrides: the table plugin crashes).
export function baseFc(p: PanelJson): FieldConfigSource {
  const fc = p.fieldConfig || {};
  return { ...fc, defaults: fc.defaults || {}, overrides: fc.overrides || [] };
}

// Adds a width per column and text wrapping to fieldConfig (byName matcher, after the dashboard's overrides).
export function withWidths(fc: FieldConfigSource, widths: Record<string, number>, wrap: Record<string, boolean>) {
  const names = Object.keys(widths);
  if (!names.length) {
    return fc;
  }
  return {
    ...fc,
    overrides: fc.overrides.concat(
      names.map((n) => ({
        matcher: { id: 'byName', options: n },
        properties: [
          { id: 'custom.width', value: widths[n] },
          ...(wrap[n] ? [{ id: 'custom.wrapText', value: true }] : []),
        ],
      }))
    ),
  };
}

// Table options for print: all rows (no pagination), capped row height.
export function tableOptions(o?: Record<string, any>) {
  return { ...o, enablePagination: false, maxRowHeight: o?.maxRowHeight || ROW_MAX };
}

// Scrolling legend (cut when printed): number of entries out of view (table rows or list items below the visible
// bottom of the scrolling element), reported through setN once the rendering is stable. Returns the cleanup.
export function watchLegend(el: HTMLElement, setN: (n: number) => void) {
  let t: ReturnType<typeof setTimeout>;
  const count = () => {
    let n = 0;
    el.querySelectorAll<HTMLElement>('*').forEach((e) => {
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || !scrolls(cs) || e.scrollHeight - e.clientHeight < 3) {
        return;
      }
      const bottom = e.getBoundingClientRect().bottom;
      let items: ArrayLike<Element> = e.querySelectorAll('tbody tr, li');
      if (!items.length) {
        items = e.firstElementChild ? e.firstElementChild.children : [];
      }
      const hid = Array.from(items).filter((it) => it.getBoundingClientRect().top >= bottom - 2).length;
      n = Math.max(n, hid);
    });
    setN(n);
  };
  const mo = new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(count, 100);
  });
  mo.observe(el, { subtree: true, childList: true });
  t = setTimeout(count, 100);
  return () => {
    mo.disconnect();
    clearTimeout(t);
  };
}

// Cuts a data frame to rows [start, end): used to split a long table over several pages.
export function sliceFrame(f: DataFrame, start: number, end: number): DataFrame {
  return {
    ...f,
    length: Math.max(0, Math.min(end, f.length) - start),
    fields: f.fields.map((fd) => ({ ...fd, values: fd.values.slice(start, end), state: undefined })),
  };
}
