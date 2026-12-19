import React, { useEffect, useRef, useState } from 'react';
import { FieldConfigSource } from '@grafana/data';
import { getTemplateSrv } from '@grafana/runtime';
import { CELL_PX, GAP_PX, GRID_PX, H2_PX, TITLE_PX } from '../constants';
import { panelData } from '../panelData';
import { Measure, Plan, TableMeasure } from '../paginate';
import { u } from '../styles';
import { sliceFrame } from '../tables';
import { Ctx, PanelJson, PanelResult } from '../types';
import { Panel, PanelProps } from './Panel';
import { useLatest } from './useLatest';

type Item = PanelProps & { key: string };

interface BlockProps {
  row: string | null;
  newPage: boolean;
  items: Item[];
  onHeight?: (h: number) => void;
}

// An unbreakable block: optional row title + one line of panels side by side (height = the tallest).
// onHeight(height of the block in virtual px, title and margin included).
function Block({ row, newPage, items, onHeight }: BlockProps) {
  const [heights, setHeights] = useState<Record<string, number>>({});
  // Line as tall as its tallest panel (enlarged table or legend); the others stretch to that height,
  // as in Grafana where the panels of a line have the same height.
  const lineH = Math.max(...items.map((it) => heights[it.key] || it.height));
  const total = (row ? H2_PX : 0) + lineH + GAP_PX;
  const onHeightRef = useLatest(onHeight);
  useEffect(() => onHeightRef.current?.(total), [total, onHeightRef]);
  return (
    <div className={'block' + (newPage ? ' newpage' : '')}>
      {row ? <h2>{row}</h2> : null}
      <div className="line" style={{ height: u(lineH.toFixed(1)) }}>
        <div className="grid">
          {items.map(({ key, ...it }) => (
            <Panel
              key={key}
              {...it}
              stretch={lineH}
              onSize={(v, w, fc) => {
                setHeights((o) => (o[key] === v ? o : { ...o, [key]: v }));
                it.onSize?.(v, w, fc);
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

interface LineProps {
  row: string | null;
  newPage: boolean;
  panels: PanelJson[];
  ctx: Ctx;
  /** Max height of a panel: a page minus the header. */
  pageCap: number;
  /** Parts of the split table, once the pagination is computed. */
  parts?: Plan['parts'][number];
  onMeasure: (m: Measure) => void;
}

// One line of the dashboard: loads its panels' data and shows them in a block. Reports its measure to the page
// (height; for a table alone on its line: row count, row height, adjusted width and fieldConfig).
// With parts (computed by the page), the table is split into successive blocks, one per page.
// Limitation: a table next to other panels is not split, it is capped to one page.
export function Line(props: LineProps) {
  const c = props.ctx;
  const [datas, setDatas] = useState<Record<string, PanelResult>>({});
  const meas = useRef<Measure>({}); // the line's measure, completed as panels report
  useEffect(() => {
    props.panels.forEach((p) => {
      const set = (v: PanelResult) => setDatas((o) => ({ ...o, [p.id]: v }));
      panelData(p.id, c).then(set, (e) => set({ err: e?.message || e?.data?.message || String(e) } as PanelResult));
    });
    // loaded once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const p0 = props.panels[0];
  const pd0 = datas[p0.id];
  const splittable = props.panels.length === 1 && p0.type === 'table' && !!pd0?.series?.length;
  // merges a measure (and a table measure) into the line's measure and reports it
  const report = (patch: Measure, table?: Partial<TableMeasure>) => {
    if (table?.rows && table.rows.join() === meas.current.table?.rows?.join()) {
      return; // same row heights: nothing new
    }
    Object.assign(meas.current, patch);
    if (table) {
      meas.current.table = { ...meas.current.table!, ...table };
    }
    props.onMeasure({ ...meas.current, table: splittable ? meas.current.table : null });
  };
  const reportRef = useLatest(report);
  const loaded = props.panels.every((p) => datas[p.id]);
  useEffect(() => {
    if (loaded) {
      reportRef.current({ loaded: true });
    }
  }, [loaded, reportRef]);

  const title = (p: PanelJson) => getTemplateSrv().replace(p.title || '', p.scopedVars, 'text');
  const item = (p: PanelJson, extra: Partial<Item> = {}): Item => {
    const slotH = p.gridPos.h * CELL_PX - 8;
    const table = p.type === 'table';
    return {
      key: String(p.id),
      panel: p,
      title: title(p),
      data: datas[p.id],
      timezone: c.timezone,
      left: (p.gridPos.x * GRID_PX) / 24,
      width: (p.gridPos.w * GRID_PX) / 24 - 8,
      // table: widened and enlarged until everything shows; the others keep their size (a scrolling legend stays cut)
      height: Math.min(slotH, props.pageCap),
      grow: table,
      fit: table,
      maxH: props.pageCap,
      ...extra,
    };
  };

  if (splittable && props.parts) {
    const t = props.parts.table;
    return (
      <>
        {props.parts.list.map((pt, i) => {
          const part = { ...pd0, series: [sliceFrame(pd0.series[0], pt.start, pt.end), ...pd0.series.slice(1)] };
          return (
            <Block
              key={i}
              row={i === 0 ? props.row : null}
              newPage={i === 0 ? props.newPage : true}
              items={[
                item(p0, {
                  key: `${p0.id}-${i}`,
                  data: part,
                  title: title(p0) + (i ? ' (continued)' : ''),
                  initW: t.w,
                  fieldConfig: t.fc,
                  fit: false,
                  exact: true,
                  height: pt.h,
                  maxH: pt.maxH,
                }),
              ]}
            />
          );
        })}
      </>
    );
  }
  // report() is only called back by the panels (effects and observers), never during render
  /* eslint-disable react-hooks/refs */
  return (
    <Block
      row={props.row}
      newPage={props.newPage}
      onHeight={(v) => report({ height: v })}
      items={props.panels.map((p) =>
        item(
          p,
          splittable
            ? {
                maxH: 50000,
                onSize: (v: number, w: number, fc: FieldConfigSource) => {
                  const n = pd0.series[0].length;
                  report(
                    {},
                    {
                      n,
                      rowH: (v - TITLE_PX) / (n + 1),
                      w,
                      fc,
                      scale: ((p0.gridPos.w * GRID_PX) / 24 - 8) / w,
                      shownH: v,
                    }
                  );
                },
                onRows: (r: number[]) => report({}, { rows: r }),
              }
            : {}
        )
      )}
    />
  );
  /* eslint-enable react-hooks/refs */
}
