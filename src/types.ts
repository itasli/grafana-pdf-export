import type { DataFrame, DataQueryError, FieldConfigSource, LoadingState, ScopedVars, TimeRange } from '@grafana/data';

export interface GridPos {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A panel or row of the dashboard JSON (classic schema). Angular panels keep their options at the root. */
export interface PanelJson {
  id: number | string;
  type: string;
  title?: string;
  gridPos: GridPos;
  repeat?: string;
  repeatDirection?: 'h' | 'v';
  maxPerRow?: number;
  collapsed?: boolean;
  panels?: PanelJson[];
  scopedVars?: ScopedVars;
  targets?: any[];
  datasource?: any;
  transformations?: any[];
  fieldConfig?: Partial<FieldConfigSource>;
  options?: Record<string, any>;
  interval?: string;
  pluginVersion?: string;
  libraryPanel?: { uid: string };
  [key: string]: any;
}

/** Data of a panel: transformed series, raw series (for "-- Dashboard --" panels) or a loading error (err). */
export interface PanelResult {
  state: LoadingState;
  series: DataFrame[];
  raw: DataFrame[];
  timeRange: TimeRange;
  errors?: DataQueryError[];
  error?: DataQueryError;
  err?: string;
}

/** Shared by all the panels of a report. cache: data of each panel, loaded once. */
export interface Ctx {
  uid: string;
  range: TimeRange;
  timezone: string;
  panelsById: Record<string, PanelJson>;
  cache: Record<string, Promise<PanelResult>>;
}
