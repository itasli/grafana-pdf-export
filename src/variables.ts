import { DataQueryRequest, DataSourceApi, stringToJsRegex, TimeRange } from '@grafana/data';
import { getDataSourceSrv, getTemplateSrv } from '@grafana/runtime';
import { isObservable, lastValueFrom } from 'rxjs';
import { applyRegex, frameOptions, Option } from './variableValues';

/** A template variable of the dashboard JSON. */
export interface VariableJson {
  name: string;
  type: string;
  label?: string;
  hide?: number;
  multi?: boolean;
  query?: any;
  regex?: string;
  regexApplyTo?: 'value' | 'text';
  datasource?: any;
  allValue?: string;
  options?: Array<{ text: unknown; value: unknown }>;
  current?: { text?: unknown; value?: string | string[] };
  [key: string]: any;
}

/** Labels to display in the header, and the values of a variable (for repeats). */
export interface ResolvedVars {
  labels: Array<[string, string]>;
  values: (name: string) => Promise<string[]>;
}

function customOptions(v: VariableJson) {
  return String(v.query || '')
    .split(/(?<!\\),/)
    .map((s) => {
      const kv = s.trim().split(/\s+:\s+/);
      return { text: kv[0], value: kv.length > 1 ? kv[1] : kv[0] };
    })
    .filter((o) => o.value !== '');
}

// Options of a query variable, like Grafana's variable query runners, depending on the data source's variable
// support: standard (target from variables.toDataQuery, run by ds.query), custom (variables.query), datasource
// (ds.query) or none (legacy metricFindQuery).
async function queryOptions(ds: DataSourceApi, v: VariableJson, range: TimeRange): Promise<Option[]> {
  const vs: any = ds.variables;
  const type: string | undefined = vs?.getType?.();
  if (!type) {
    return ds.metricFindQuery ? ds.metricFindQuery(v.query, { range, variable: v }) : [];
  }
  // standard: the saved query as a data query (a string becomes { query }); otherwise the saved query as it is
  let target = v.query;
  if (type === 'standard') {
    const q = typeof v.query === 'string' ? { query: v.query } : { ...v.query };
    q.refId = q.refId || `variable-${v.name}`;
    target = vs.toDataQuery ? { refId: q.refId, ...vs.toDataQuery(q) } : q;
  }
  const req = {
    app: 'dashboard',
    requestId: `pdfx-var-${v.name}`,
    range,
    rangeRaw: range.raw,
    timezone: 'browser',
    interval: '1m',
    intervalMs: 60000,
    maxDataPoints: 1000,
    startTime: Date.now(),
    scopedVars: {},
    targets: [target],
  } as unknown as DataQueryRequest;
  const r =
    type === 'custom' || (type === 'standard' && typeof vs.query === 'function') ? vs.query(req) : ds.query(req);
  const res = isObservable(r) ? await lastValueFrom(r) : await r;
  return frameOptions(res?.data || []);
}

// Values of a variable for "All" (variables already resolved are known to templateSrv).
// Custom, saved options, and query variables (queryOptions, then the regex filter).
// Limitation: the variable's sort order is not applied.
async function allValues(v: VariableJson, range: TimeRange): Promise<string[]> {
  if (v.type === 'custom') {
    return customOptions(v).map((o) => o.value);
  }
  const saved = (v.options || []).filter((o) => o.value !== '$__all').map((o) => String(o.value));
  if (v.type !== 'query' || saved.length) {
    return saved;
  }
  const ds = await getDataSourceSrv().get(v.datasource);
  const items = await queryOptions(ds, v, range);
  const re = v.regex ? stringToJsRegex(getTemplateSrv().replace(v.regex, {}, 'regex')) : null;
  return applyRegex(items, re, v.regexApplyTo === 'text');
}

// Dashboard variables handed to templateSrv (init), as a dashboard does: Grafana applies the formats, "All"
// ($__all, allValue inserted raw) and chained variables itself. Value: URL (var-x), else the saved one.
// Resolved in order; templateSrv is updated after each one for the next ones.
export async function resolveVars(list: VariableJson[], q: URLSearchParams, range: TimeRange): Promise<ResolvedVars> {
  const models: VariableJson[] = [];
  const labels: Array<[string, string]> = [];
  const picked: Record<string, () => Promise<string[]>> = {};
  // init() is what a dashboard uses to load its variables; it is not in the public TemplateSrv type
  const tpl = getTemplateSrv() as unknown as { init: (vars: VariableJson[], range: TimeRange) => void };
  for (const v of list) {
    if (v.type === 'adhoc' || v.type === 'groupby') {
      continue;
    }
    let vals = q.getAll(`var-${v.name}`);
    if (!vals.length && v.current) {
      vals = v.current.value === undefined ? [] : ([] as string[]).concat(v.current.value);
    }
    const isAll = vals.includes('$__all');
    // values of a repeated variable ("All": every value, even with allValue)
    picked[v.name] = () => (isAll ? allValues(v, range) : Promise.resolve(vals));
    const add = (options: Option[], text: string) => {
      const value = isAll ? '$__all' : vals;
      models.push({
        ...v,
        current: { text, value: v.multi ? ([] as string[]).concat(value) : Array.isArray(value) ? value[0] : value },
        options: options as VariableJson['options'],
      });
      tpl.init(models, range);
      if (v.hide !== 2) {
        labels.push([v.label || v.name, text]);
      }
    };
    if (!isAll) {
      add(
        vals.map((x) => ({ text: x, value: x, selected: true })),
        vals.join(' + ')
      );
    } else if (v.allValue) {
      add([{ text: 'All', value: '$__all' }], 'All');
    } else {
      const all = await allValues(v, range);
      add([{ text: 'All', value: '$__all' }, ...all.map((x) => ({ text: x, value: x }))], 'All');
    }
  }
  return { labels, values: (n) => (picked[n] ? picked[n]() : Promise.resolve([])) };
}
