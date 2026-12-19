import { TimeRange } from '@grafana/data';
import { config, getBackendSrv, getPluginImportUtils, getTemplateSrv } from '@grafana/runtime';
import { lastValueFrom } from 'rxjs';
import { layout, Repeats } from './layout';
import { baseFc } from './tables';
import { PanelJson } from './types';
import { resolveVars } from './variables';

/** A line of the report: optional row title, panels side by side, page break before it. */
export interface Block {
  row: string | null;
  panels: PanelJson[];
  newPage: boolean;
}

export interface Report {
  dash: { title: string; [key: string]: any };
  labels: Array<[string, string]>;
  blocks: Block[];
  panelsById: Record<string, PanelJson>;
}

const text = (t?: string) => getTemplateSrv().replace(t || '', undefined, 'text');

// Tabs (v2 dashboards): ids of the visible panels, following at each level the tab chosen in the URL (dtab key,
// prefixed by the titles of the parent rows and tabs, like Grafana), else the first tab.
// All rows are kept. null: no tab or v2 API unavailable, the whole dashboard is exported.
// Limitation: repeated tabs are not handled.
async function visiblePanelIds(uid: string, q: URLSearchParams, sub: string): Promise<Record<string, boolean> | null> {
  const ns = (config as any).namespace || 'default';
  let d: any;
  try {
    d = await lastValueFrom(
      getBackendSrv().fetch({
        url: `${sub}/apis/dashboard.grafana.app/v2/namespaces/${ns}/dashboards/${encodeURIComponent(uid)}`,
        showErrorAlert: false,
      })
    ).then((r) => r.data);
  } catch {
    return null;
  }
  const slug = (t: string) => text(t).replace(/ +/g, '-');
  const legacy = (t: string) =>
    text(t)
      .toLowerCase()
      .replace(/[^\w ]+/g, '')
      .replace(/ +/g, '-');
  const slugs = (items: any[]) => {
    // Grafana's slugs, with __N for duplicate titles
    const seen: Record<string, number> = {};
    return items.map((it) => {
      const b = slug(it.spec.title);
      seen[b] = (seen[b] || 0) + 1;
      return seen[b] > 1 ? `${b}__${seen[b]}` : b;
    });
  };
  const els = d.spec.elements || {};
  const ids: Record<string, boolean> = {};
  let tabs = false;
  const walk = (lay: any, prefix: string) => {
    if (!lay) {
      return;
    }
    const sp = lay.spec || {};
    if (lay.kind === 'GridLayout' || lay.kind === 'AutoGridLayout') {
      for (const it of sp.items || []) {
        const el = it.spec.element && els[it.spec.element.name];
        if (el?.spec) {
          ids[el.spec.id] = true;
        }
      }
    } else if (lay.kind === 'RowsLayout') {
      const rs = slugs(sp.rows || []);
      (sp.rows || []).forEach((r: any, i: number) => walk(r.spec.layout, `${prefix}${rs[i]}-`));
    } else if (lay.kind === 'TabsLayout') {
      tabs = true;
      const list = sp.tabs || [];
      const ts = slugs(list);
      const want = q.get(`${prefix}dtab`);
      let i = want ? ts.indexOf(want) : 0;
      if (i < 0) {
        i = list.map((t: any) => legacy(t.spec.title)).indexOf(want);
      }
      if (i < 0) {
        i = 0;
      }
      if (list[i]) {
        walk(list[i].spec.layout, `${prefix}${ts[i]}-`);
      }
    }
  };
  walk(d.spec.layout, '');
  return tabs ? ids : null;
}

// Keeps the panels whose id is in ids (rows kept, emptied of their hidden panels).
function keepPanels(ps: PanelJson[], ids: Record<string, boolean>): PanelJson[] {
  return ps
    .filter((p) => p.type === 'row' || ids[p.id])
    .map((p) => (p.type === 'row' && p.panels ? { ...p, panels: keepPanels(p.panels, ids) } : p));
}

// Old (Angular) panel types and their replacement, like autoMigrateAngular in Grafana.
const LEGACY_TYPES: Record<string, string> = {
  graph: 'timeseries',
  'table-old': 'table',
  singlestat: 'stat',
  'grafana-singlestat-panel': 'stat',
  'grafana-piechart-panel': 'piechart',
  'grafana-worldmap-panel': 'geomap',
  'natel-discrete-panel': 'state-timeline',
};
// Panel properties that are not options (the rest, at the root, are the options of an Angular panel).
const PANEL_PROPS = new Set(
  (
    'id gridPos type title scopedVars repeat repeatDirection maxPerRow collapsed panels targets datasource ' +
    'timeFrom timeShift hideTimeOverride description links transparent pluginVersion transformations fieldConfig ' +
    'maxDataPoints interval libraryPanel options'
  ).split(' ')
);

// Like Grafana when loading a dashboard: an old type is replaced (options converted by onPanelTypeChanged of the
// new plugin), then the plugin migrates options saved by another version (onPanelMigration).
async function migratePanel(p: PanelJson): Promise<PanelJson> {
  if (p.type === 'row') {
    return p;
  }
  const from = p.type;
  let to: string | undefined = LEGACY_TYPES[from];
  if (from === 'graph' && p.xaxis?.mode === 'series') {
    to = p.legend?.values ? 'bargauge' : 'barchart';
  }
  if (from === 'graph' && p.xaxis?.mode === 'histogram') {
    to = 'histogram';
  }
  let plugin: any;
  try {
    plugin = await getPluginImportUtils().importPanelPlugin(to || from);
  } catch {
    return p; // missing plugin: PanelRenderer shows the error
  }
  const panel: PanelJson = { ...p, type: to || from, options: { ...p.options }, fieldConfig: baseFc(p) };
  if (!panel.targets && !plugin.meta.skipDataQuery) {
    panel.targets = [{ refId: 'A' }]; // default query, like Grafana
  }
  if (to && plugin.onPanelTypeChanged) {
    const angular: Record<string, any> = {};
    Object.keys(p).forEach((k) => {
      if (!PANEL_PROPS.has(k)) {
        angular[k] = p[k];
      }
    });
    Object.assign(panel.options!, plugin.onPanelTypeChanged(panel, from, { angular }, panel.fieldConfig));
  }
  let version = plugin.meta.info.version;
  if (!version || version === '%VERSION%') {
    version = config.buildInfo.version;
  }
  if (!plugin.onPanelMigration || (panel.pluginVersion === version && !plugin.shouldMigrate?.(panel))) {
    return panel;
  }
  return { ...panel, options: await plugin.onPanelMigration(panel), pluginVersion: version };
}

function migratePanels(ps: PanelJson[]): Promise<PanelJson[]> {
  return Promise.all(
    ps.map(async (p) => {
      const m = await migratePanel(p);
      return m.panels?.length ? { ...m, panels: await migratePanels(m.panels) } : m;
    })
  );
}

// Library panels: the model is loaded and merged (dashboard position and id kept).
function loadLibraryPanels(panels: PanelJson[], sub: string): Promise<PanelJson[]> {
  return Promise.all(
    panels.map(async (p) => {
      const kids = p.panels?.length ? await loadLibraryPanels(p.panels, sub) : p.panels;
      if (!p.libraryPanel || p.targets) {
        return { ...p, panels: kids };
      }
      const r = await getBackendSrv().get(`${sub}/api/library-elements/${p.libraryPanel.uid}`);
      return { ...r.result.model, id: p.id, gridPos: p.gridPos };
    })
  );
}

// Loads the dashboard and prepares the report: variables, library panels, displayed tab, repeats, then the blocks
// (one line of panels, with its row title) in order. Every row but the first starts a page.
export async function load(uid: string, q: URLSearchParams, range: TimeRange, sub: string): Promise<Report> {
  const r = await fetch(`${sub}/api/dashboards/uid/${encodeURIComponent(uid)}`, { credentials: 'same-origin' });
  if (!r.ok) {
    throw new Error(
      r.status === 403 || r.status === 404 ? 'Dashboard not found or access denied.' : `HTTP error ${r.status}`
    );
  }
  const dash = (await r.json()).dashboard;
  const vars = await resolveVars(dash.templating?.list || [], q, range);
  let panels = await migratePanels(await loadLibraryPanels(dash.panels || [], sub));
  const visible = await visiblePanelIds(uid, q, sub);
  if (visible) {
    panels = keepPanels(panels, visible);
  }

  const panelsById: Record<string, PanelJson> = {};
  const repeated: Repeats = {};
  const walk = (ps: PanelJson[]) =>
    ps.forEach((p) => {
      panelsById[p.id] = p;
      if (p.repeat) {
        repeated[p.repeat] = [];
      }
      walk(p.panels || []);
    });
  walk(panels);
  for (const name of Object.keys(repeated)) {
    repeated[name] = await vars.values(name);
  }

  let rows = 0;
  const blocks = layout(panels, repeated).map((b) => {
    b.panels.forEach((p) => (panelsById[p.id] = p)); // copies of repeated panels
    return {
      row: b.row ? getTemplateSrv().replace(b.row.title || '', b.row.scopedVars, 'text') : null,
      panels: b.panels,
      newPage: !!b.row && rows++ > 0,
    };
  });
  return { dash, labels: vars.labels, blocks, panelsById };
}
