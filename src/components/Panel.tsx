import React, { useEffect, useRef, useState } from 'react';
import { FieldConfigSource, PanelData } from '@grafana/data';
import { PanelRenderer } from '@grafana/runtime';
import { GRID_SEL, TITLE_PX } from '../constants';
import {
  baseFc,
  ColMeasure,
  fieldNames,
  layoutColumns,
  measureColumns,
  overflowY,
  tableOptions,
  watchLegend,
  withWidths,
} from '../tables';
import { PanelJson, PanelResult } from '../types';
import { useLatest } from './useLatest';

export interface PanelProps {
  panel: PanelJson;
  title: string;
  data?: PanelResult;
  timezone: string;
  /** Position and size of the slot, in virtual px. */
  left: number;
  width: number;
  height: number;
  /** Max height (virtual px). */
  maxH: number;
  /** Enlarged until it no longer scrolls (tables). */
  grow?: boolean;
  /** Columns widened to their content (tables). */
  fit?: boolean;
  /** Part of a split table: exact height of its content. */
  exact?: boolean;
  /** Height of the line, to stretch to. */
  stretch?: number;
  initW?: number;
  fieldConfig?: FieldConfigSource;
  onSize?: (shownH: number, w: number, fc: FieldConfigSource) => void;
  onRows?: (rows: number[]) => void;
}

// One panel: title + PanelRenderer, data already loaded.
// Table (fit): columns widened to their content, then the panel grows until it no longer scrolls (width at most
// MAX_W times the slot, then scaled down to the slot; height at most maxH). onSize(shown height, width, fieldConfig).
export function Panel(props: PanelProps) {
  const { panel: p, width: slotW, data: pd } = props;
  const [size, setSize] = useState({ w: props.initW || slotW, h: props.height - TITLE_PX });
  const [fc, setFc] = useState<FieldConfigSource>(props.fieldConfig || baseFc(p));
  const [hiddenSeries, setHiddenSeries] = useState(0);
  const cols = useRef<ColMeasure | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const scale = slotW / size.w;
  const shownH = TITLE_PX + size.h * scale; // height wanted by the panel, reported to its line
  const innerH = Math.max(size.h, ((props.stretch || 0) - TITLE_PX) / scale); // stretched to the line's height
  // latest values, read by the observers below
  const inner = useLatest(innerH);
  const scaleRef = useLatest(scale);
  const propsRef = useLatest(props);

  useEffect(() => {
    propsRef.current.onSize?.(shownH, size.w, fc);
  }, [shownH, size.w, fc, propsRef]);

  useEffect(() => {
    const el = box.current;
    if (!pd || pd.err || !el) {
      return;
    }
    const { grow, fit, exact, maxH } = propsRef.current;
    if (!grow) {
      return watchLegend(el, setHiddenSeries);
    }
    let pending = false;
    const check = () => {
      pending = false;
      if (document.fonts.status !== 'loaded') {
        document.fonts.ready.then(check); // stable measures
        return;
      }
      if (fit) {
        const m = measureColumns(el, cols.current, fieldNames(p, pd));
        if (m) {
          cols.current = m;
          const grid = el.querySelector<HTMLElement>(GRID_SEL);
          const lay = layoutColumns(m, slotW, grid ? Math.max(0, grid.offsetWidth - grid.clientWidth) : 0);
          setFc(withWidths(baseFc(p), lay.w, m.wrap));
          setSize((s) => (s.w === lay.panelW ? s : { w: lay.panelW, h: (s.h * lay.panelW) / s.w }));
          return;
        }
      }
      const g = el.querySelector<HTMLElement>(GRID_SEL);
      if (exact) {
        // part of a split table: exact height of its content (at most maxH)
        if (!g || !g.offsetHeight) {
          return;
        }
        const k = g.getBoundingClientRect().height / g.offsetHeight; // display scale (transforms)
        const top = (g.getBoundingClientRect().top - el.getBoundingClientRect().top) / k;
        // height of every row, including those out of view (virtualised): the grid's grid-template-rows
        const rowsH = getComputedStyle(g)
          .gridTemplateRows.split(' ')
          .reduce((a, x) => a + (parseFloat(x) || 0), 0);
        if (!rowsH) {
          return;
        }
        const need = Math.min(
          (maxH - TITLE_PX) / scaleRef.current,
          Math.ceil(top + rowsH + g.offsetHeight - g.clientHeight + 2)
        );
        setSize((s) => (Math.abs(need - s.h) > 1 ? { w: s.w, h: need } : s));
        return;
      }
      if (g && propsRef.current.onRows) {
        // displayed heights of the header and of each row (all of them, via grid-template-rows)
        propsRef.current.onRows(
          getComputedStyle(g)
            .gridTemplateRows.split(' ')
            .map((x) => (parseFloat(x) || 0) * scaleRef.current)
        );
      }
      const dy = overflowY(el); // table still scrolling: panel enlarged (at most maxH)
      if (!dy) {
        return;
      }
      setSize((s) => {
        const hh = Math.max(s.h, Math.min((maxH - TITLE_PX) / scaleRef.current, inner.current + dy));
        return hh === s.h ? s : { w: s.w, h: hh };
      });
    };
    const mo = new MutationObserver(() => {
      if (!pending) {
        pending = true;
        requestAnimationFrame(check);
      }
    });
    mo.observe(el, { subtree: true, childList: true, attributes: true });
    check();
    return () => mo.disconnect();
    // runs once per data: sizes are read through refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pd]);

  let body = null;
  if (pd?.err) {
    body = <div className="err">{pd.err}</div>;
  } else if (pd?.state === 'Error') {
    body = <div className="err">{(pd.errors || [pd.error]).map((e) => e?.message).join(' ; ')}</div>;
  } else if (pd) {
    body = (
      <div className="viz" ref={box} style={{ width: size.w, height: innerH, transform: `scale(${scale})` }}>
        <PanelRenderer
          title={props.title}
          pluginId={p.type}
          width={size.w}
          height={innerH}
          data={pd as PanelData}
          options={p.type === 'table' ? tableOptions(p.options) : p.options || {}}
          fieldConfig={fc}
          timeZone={props.timezone}
          onOptionsChange={() => {}}
          onFieldConfigChange={() => {}}
        />
      </div>
    );
  }
  return (
    <div className="panel" style={{ left: props.left, width: slotW, height: TITLE_PX + innerH * scale }}>
      <h3>
        {props.title}
        {hiddenSeries ? <span className="more">+ {hiddenSeries} more series</span> : null}
      </h3>
      {body}
    </div>
  );
}
