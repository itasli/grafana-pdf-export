import pluginJson from './plugin.json';

export const PLUGIN_ID = pluginJson.id;

export const GRID_PX = 1200; // virtual page width (24 columns): every size is in virtual px
export const TITLE_PX = 30; // panel title
export const H2_PX = 50; // row title, margin included
export const GAP_PX = 8; // space below a line of panels
export const CELL_PX = 38; // height of a Grafana grid cell (30 px + 8 px margin)
export const NOTE_PX = 40; // "Export limited" note, reserved on the last page
export const MAX_W = 1.5; // max widening of a table (then scaled down to its slot)
export const COL_MAX = 300; // max width of a content-fitted column; beyond it, text wraps
export const ROW_MAX = 160; // max height of a wrapped table row (very long text is cut)
export const MAX_PAGES = 50; // beyond it, the rest is not printed (note at the end of the document)
export const SPILL_ROWS = 10; // below this, a table that fits on one page is not split
// table (treegrid: expandable rows); aria-hidden: hidden measuring grids (recent react-data-grid, Grafana 13.4)
export const GRID_SEL = '[role="grid"]:not([aria-hidden="true"]), [role="treegrid"]:not([aria-hidden="true"])';
