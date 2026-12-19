import type { FieldConfigSource } from '@grafana/data';
import { GAP_PX, H2_PX, MAX_PAGES, NOTE_PX, SPILL_ROWS, TITLE_PX } from './constants';

/** Measure of a table alone on its line: row count, heights (header then rows), adjusted width and fieldConfig. */
export interface TableMeasure {
  n: number;
  rowH: number;
  rows?: number[];
  scale: number;
  w?: number;
  fc?: FieldConfigSource;
  shownH?: number;
}

/** Measure of a line of the report, in virtual px. */
export interface Measure {
  height?: number;
  loaded?: boolean;
  table?: TableMeasure | null;
}

/** A part of a split table: rows [start, end), panel height h, at most maxH. */
export interface Part {
  start: number;
  end: number;
  h: number;
  maxH: number;
}

export interface Plan {
  parts: Record<number, { table: TableMeasure; list: Part[] }>;
  /** Blocks that start a page. Printed with a forced page break: Chromium may otherwise fit a block on the previous
   * page (it drops the margin at the bottom of a page), and the rest of the document would no longer match the plan. */
  breaks: Record<number, boolean>;
  /** Where the export stops after MAX_PAGES pages: first block not printed, or rows of a table left out. */
  limit?: { block: number; rows?: number };
}

// Pagination simulated in virtual px: each block follows on the current page if it fits, else on the next page;
// a row starts a page. A splittable table taller than the remaining room is cut into parts (header repeated);
// what follows is placed after its last part. At most MAX_PAGES pages: the rest is cut (plan.limit).
export function paginate(
  blocks: Array<{ newPage?: boolean; row?: unknown }>,
  measures: Measure[],
  headerH: number,
  pageH: number
): Plan {
  let y = headerH; // current position
  let top = headerH; // start of the free area of the page (below the header on page 1)
  let page = 1;
  const out: Plan = { parts: {}, breaks: {} };
  let broke = false; // a page break was made before the current block
  const brk = () => {
    y = top = 0;
    page++;
    broke = true;
  };
  const room = () => pageH - (page === MAX_PAGES ? NOTE_PX : 0) - y; // remaining room
  // a block fits without its bottom margin: Chromium drops the margin at the bottom of a page (CSS fragmentation)
  const fits = (h: number) => h - GAP_PX <= room();
  blocks.some((b, i) => {
    const m = measures[i] || {};
    const h0 = m.height || 0;
    broke = false;
    if (b.newPage) {
      brk();
    }
    const t = m.table;
    if (page > MAX_PAGES) {
      out.limit = { block: i };
      return true;
    }
    if (!t) {
      if (y > top && !fits(h0)) {
        brk();
      }
      if (page > MAX_PAGES) {
        out.limit = { block: i };
        return true;
      }
      out.breaks[i] = broke;
      y += h0;
      return false;
    }
    // measured heights (header, then each row, wrapping included); otherwise the estimated average
    const exact = t.rows && t.rows.length === t.n + 1;
    const headH = exact ? t.rows![0] : 1.5 * t.rowH;
    const rowAt = (r: number) => (exact ? t.rows![r + 1] : t.rowH);
    // fixed height of a part: row title (first part), panel title, column header, borders, margin
    const fixed = (first: boolean) => (first && b.row ? H2_PX : 0) + TITLE_PX + GAP_PX + headH + 4;
    const fitCount = (budget: number) => {
      let used = 0;
      let end = 0;
      while (end < t.n && used + rowAt(end) <= budget) {
        used += rowAt(end++);
      }
      return end;
    };
    // Does not fit in the rest of the page: page break only if it avoids any split, i.e. if the table fits whole
    // on a fresh page and fewer than SPILL_ROWS rows would overflow here (or if no row fits here).
    // If it would be split even on a fresh page, the break is useless: it starts here and continues "(continued)".
    if (!fits(h0) && y > top) {
      const fitsHere = fitCount(room() - fixed(true));
      const fitsFresh = fitCount(pageH - fixed(true)) >= t.n;
      if (!fitsHere || (fitsFresh && t.n - fitsHere < SPILL_ROWS)) {
        brk();
      }
    }
    if (page > MAX_PAGES) {
      out.limit = { block: i };
      return true;
    }
    out.breaks[i] = broke;
    if (fits(h0)) {
      y += h0;
      return false;
    }
    const list: Part[] = [];
    let start = 0;
    let first = true;
    while (start < t.n) {
      const avail = room();
      const budget = avail - fixed(first);
      let used = 0;
      let end = start;
      while (end < t.n && used + rowAt(end) <= budget) {
        used += rowAt(end++);
      }
      if (end === start) {
        used = rowAt(end++);
      }
      list.push({
        start,
        end,
        h: TITLE_PX + (headH + used) / t.scale + 4,
        maxH: avail - (first && b.row ? H2_PX : 0) - GAP_PX,
      });
      y += fixed(first) + used;
      start = end;
      first = false;
      if (start < t.n) {
        brk();
      }
      if (start < t.n && page > MAX_PAGES) {
        out.limit = { block: i, rows: t.n - start };
        break;
      }
    }
    out.parts[i] = { table: t, list };
    return !!out.limit;
  });
  return out;
}
