import { DataFrame, DataQueryRequest, LoadingState, rangeUtil, toDataFrame, transformDataFrame } from '@grafana/data';
import { getDataSourceSrv } from '@grafana/runtime';
import { isObservable, lastValueFrom } from 'rxjs';
import { GRID_PX } from './constants';
import { Ctx, PanelJson, PanelResult } from './types';

// Data of a panel, once per panel (ctx.cache): a "-- Dashboard --" panel reuses another panel's data.
export function panelData(id: string | number, ctx: Ctx): Promise<PanelResult> {
  const p = ctx.panelsById[id];
  if (!p) {
    return Promise.reject(new Error(`Source panel ${id} not found`));
  }
  if (!ctx.cache[id]) {
    ctx.cache[id] = runPanel(p, ctx, (p.gridPos.w * GRID_PX) / 24);
  }
  return ctx.cache[id];
}

async function runPanel(panel: PanelJson, ctx: Ctx, widthPx: number): Promise<PanelResult> {
  const targets = (panel.targets || []).filter((t) => !t.hide);
  if (!targets.length) {
    return { state: LoadingState.Done, series: [], raw: [], timeRange: ctx.range };
  }
  const ref = panel.datasource || targets[0].datasource || null;
  const dsUid = ref && (ref.uid || ref); // old format: name or uid as a string
  const transform = (series: DataFrame[]) => {
    const tr = (panel.transformations || []).filter((t) => !t.disabled);
    return tr.length ? lastValueFrom(transformDataFrame(tr, series)) : Promise.resolve(series);
  };
  if (dsUid === '-- Dashboard --') {
    // Limitation: a single source query (the first), no ad hoc filter
    const src = await panelData(targets[0].panelId, ctx);
    const s = await transform(targets[0].withTransforms ? src.series : src.raw);
    return { ...src, series: s, raw: s };
  }
  const iv = rangeUtil.calculateInterval(ctx.range, Math.max(100, Math.round(widthPx)), panel.interval);
  const sv = {
    ...panel.scopedVars,
    __interval: { text: iv.interval, value: iv.interval },
    __interval_ms: { text: String(iv.intervalMs), value: iv.intervalMs },
  };
  const ds = await getDataSourceSrv().get(ref, sv);
  const r = ds.query({
    app: 'dashboard',
    requestId: `pdfx-${panel.id}`,
    panelId: panel.id,
    dashboardUID: ctx.uid,
    range: ctx.range,
    rangeRaw: ctx.range.raw,
    timezone: ctx.timezone,
    startTime: Date.now(),
    interval: iv.interval,
    intervalMs: iv.intervalMs,
    maxDataPoints: Math.round(widthPx),
    scopedVars: sv,
    targets,
  } as unknown as DataQueryRequest);
  const res = isObservable(r) ? await lastValueFrom(r) : await r;
  const series = (res.data || []).map((d: any) => toDataFrame(d));
  const s = await transform(series);
  return {
    state: res.errors?.length ? LoadingState.Error : LoadingState.Done,
    series: s,
    raw: series,
    errors: res.errors,
    error: res.error,
    timeRange: ctx.range,
  };
}
