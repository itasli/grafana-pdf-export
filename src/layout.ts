import { GridPos, PanelJson } from './types';

/** Values of each repeated variable. */
export type Repeats = Record<string, string[]>;

/** An unbreakable block: optional row + one line of panels with the same Y. */
export interface RawBlock {
  row: PanelJson | null;
  panels: PanelJson[];
}

export function byPos(ps: PanelJson[]) {
  return ps.slice().sort((a, b) => a.gridPos.y - b.gridPos.y || a.gridPos.x - b.gridPos.x);
}

// Copy of a panel or row for one value of a repeated variable (scopedVars, like Grafana).
function withVar(p: PanelJson, name: string, value: string, i: number, gridPos?: GridPos): PanelJson {
  return {
    ...p,
    id: i ? `${p.id}-r${i}` : p.id,
    repeat: p.repeat === name ? undefined : p.repeat,
    gridPos: gridPos || p.gridPos,
    scopedVars: { ...p.scopedVars, [name]: { text: value, value } },
  };
}

// Repeated panels: one copy per value. Horizontal: maxPerRow per line (4 by default) over the full width, like
// Grafana; vertical: copies stacked, same x and width. Added lines keep the original Y + i/100 (order preserved).
// As in Grafana, a horizontal repeat pushes the panels next to it (same Y) below its copies; a vertical one does not.
export function expandPanels(ps: PanelJson[], rep: Repeats): PanelJson[] {
  const out: PanelJson[] = [];
  const shift: Record<number, number> = {}; // Y of a horizontal repeat -> number of lines of copies
  const repeated = (p: PanelJson) => !!(p.repeat && rep[p.repeat]?.length);
  for (const p of ps) {
    if (!repeated(p)) {
      continue;
    }
    const vals = rep[p.repeat!];
    const g = p.gridPos;
    const vertical = p.repeatDirection === 'v';
    const per = vertical ? 1 : Math.min(vals.length, p.maxPerRow || 4);
    const w = vertical ? g.w : Math.floor(24 / per);
    vals.forEach((v, i) => {
      const line = vertical ? i : Math.floor(i / per);
      out.push(withVar(p, p.repeat!, v, i, { x: vertical ? g.x : (i % per) * w, y: g.y + line / 100, w, h: g.h }));
    });
    if (!vertical) {
      shift[g.y] = Math.max(shift[g.y] || 0, Math.ceil(vals.length / per));
    }
  }
  for (const p of ps) {
    if (repeated(p)) {
      continue;
    }
    const s = shift[p.gridPos.y];
    out.push(s ? { ...p, gridPos: { ...p.gridPos, y: p.gridPos.y + s / 100 } } : p);
  }
  return byPos(out);
}

// Unbreakable blocks: [optional row title + ] one line of panels with the same Y. Collapsed rows are expanded,
// repeated rows and panels (rep: { variable: [values] }) are unrolled.
// Limitation: grouping by exact Y.
export function layout(top: PanelJson[], rep: Repeats): RawBlock[] {
  const sections: RawBlock[] = [{ row: null, panels: [] }];
  for (const p of byPos(top)) {
    if (p.type === 'row') {
      sections.push({ row: p, panels: p.collapsed ? byPos(p.panels || []) : [] });
    } else {
      sections[sections.length - 1].panels.push(p);
    }
  }
  const blocks: RawBlock[] = [];
  for (const sec of sections) {
    const vals = sec.row?.repeat ? rep[sec.row.repeat] : undefined;
    const copies = vals?.length
      ? vals.map((v, i) => ({
          row: withVar(sec.row!, sec.row!.repeat!, v, i),
          panels: sec.panels.map((p) => withVar(p, sec.row!.repeat!, v, i)),
        }))
      : [sec];
    for (const c of copies) {
      let row = c.row;
      let prev: PanelJson | null = null;
      for (const p of expandPanels(c.panels, rep)) {
        if (prev && prev.gridPos.y === p.gridPos.y) {
          blocks[blocks.length - 1].panels.push(p);
        } else {
          blocks.push({ row, panels: [p] });
          row = null;
        }
        prev = p;
      }
      if (row) {
        blocks.push({ row, panels: [] }); // row without panels
      }
    }
  }
  return blocks.filter((b) => b.panels.length);
}
