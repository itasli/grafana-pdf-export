import { expandPanels } from './layout';
import { Measure, paginate } from './paginate';
import { PanelJson } from './types';
import { applyRegex, frameOptions } from './variableValues';
import { exportUrl } from './exportUrl';

describe('table pagination', () => {
  const PAGE = 800;
  const ROW = 20;
  const HEAD = 30;
  // Height of a table of n rows (title 30 + margin 8 + header + borders 4): like fixed() in paginate.
  const tableH = (n: number) => 30 + 8 + HEAD + 4 + n * ROW;
  const table = (n: number): Measure => ({
    height: tableH(n),
    table: { n, rowH: ROW, rows: [HEAD, ...Array(n).fill(ROW)], scale: 1 },
  });
  const panel = (h: number): Measure => ({ height: h });
  // A block of height `before`, then the table; returns the table's parts [start, end] (null: not split).
  const run = (before: number, n: number) => {
    const out = paginate([{}, {}], [panel(before), table(n)], 0, PAGE);
    return out.parts[1] ? out.parts[1].list.map((p) => [p.start, p.end]) : null;
  };
  const perPage = Math.floor((PAGE - tableH(0)) / ROW); // rows on a fresh page: 36

  it('leaves a table that fits in the remaining room', () => expect(run(100, 10)).toBeNull());
  it('moves a table to the next page if it fits there and fewer than 10 rows would overflow', () =>
    expect(run(500, 15)).toBeNull());
  it('splits a table here if 10 rows or more would overflow', () =>
    expect(run(500, 30)).toEqual([
      [0, 11],
      [11, 30],
    ]));
  it('does not break the page if the table would be split on a fresh page anyway', () =>
    expect(run(500, perPage + 5)).toEqual([
      [0, 11],
      [11, perPage + 5],
    ]));
  it('splits a table taller than a page', () =>
    expect(run(500, 80)).toEqual([
      [0, 11],
      [11, 11 + perPage],
      [11 + perPage, 80],
    ]));
  it('starts on the next page when no row fits', () =>
    expect(run(PAGE - 50, 80)).toEqual([
      [0, perPage],
      [perPage, 2 * perPage],
      [2 * perPage, 80],
    ]));
  it('stops a table at page 50 and says how many rows are missing', () => {
    const out = paginate([{}, {}, {}], [panel(100), table(3000), panel(100)], 0, PAGE);
    const parts = out.parts[1].list;
    expect(parts).toHaveLength(50);
    expect(out.limit).toEqual({ block: 1, rows: 3000 - parts[parts.length - 1].end });
  });
  it('fits a block whose bottom margin falls past the end of the page', () =>
    expect(paginate([{}, {}], [panel(500), panel(PAGE - 500 + 8)], 0, PAGE).breaks).toEqual({ 0: false, 1: false }));
  it('records the blocks that start a page', () => {
    const out = paginate([{}, {}, {}, { newPage: true }], [panel(500), panel(250), panel(300), panel(100)], 0, PAGE);
    expect(out.breaks).toEqual({ 0: false, 1: false, 2: true, 3: true });
  });
  it('stops after page 50 at the first block not printed', () => {
    const blocks = Array(60).fill({ newPage: true });
    expect(
      paginate(
        blocks,
        blocks.map(() => panel(100)),
        0,
        PAGE
      ).limit
    ).toEqual({ block: 49 });
  });
});

describe('repeated panels (as laid out by Grafana 13.1)', () => {
  const pos = (ps: PanelJson[]) =>
    ps.map((p) => [
      p.title + (p.scopedVars ? ':' + Object.values(p.scopedVars)[0]!.value : ''),
      p.gridPos.x,
      p.gridPos.y,
      p.gridPos.w,
    ]);
  const P = (title: string, x: number, y: number, w: number, extra: Partial<PanelJson> = {}): PanelJson => ({
    id: title,
    type: 'stat',
    title,
    gridPos: { x, y, w, h: 4 },
    ...extra,
  });

  it('spreads a horizontal repeat over the full width and pushes its neighbour below', () =>
    expect(
      pos(
        expandPanels([P('R', 0, 0, 12, { repeat: 'v', maxPerRow: 2 }), P('N', 12, 0, 12), P('B', 0, 6, 24)], {
          v: ['a', 'b', 'c'],
        })
      )
    ).toEqual([
      ['R:a', 0, 0, 12],
      ['R:b', 12, 0, 12],
      ['R:c', 0, 0.01, 12],
      ['N', 12, 0.02, 12],
      ['B', 0, 6, 24],
    ]));
  it('stacks a vertical repeat and keeps its neighbour next to the first copy', () =>
    expect(
      pos(expandPanels([P('R', 0, 0, 8, { repeat: 'v', repeatDirection: 'v' }), P('N', 8, 0, 16)], { v: ['a', 'b'] }))
    ).toEqual([
      ['R:a', 0, 0, 8],
      ['N', 8, 0, 16],
      ['R:b', 0, 0.01, 8],
    ]));
});

describe('variable regex (as metricNamesToVariableValues)', () => {
  const items = (...v: string[]) => v.map((text) => ({ text }));
  it('keeps the matches', () => expect(applyRegex(items('A', 'B', 'C'), /[AB]/)).toEqual(['A', 'B']));
  it('uses the first group', () =>
    expect(applyRegex(items('srv-1.lan', 'srv-2.lan', 'db'), /srv-(\d)/)).toEqual(['1', '2']));
  it('uses the named group and removes duplicates', () =>
    expect(applyRegex(items('a=1', 'b=2', 'c=1'), /=(?<value>\d)/)).toEqual(['1', '2']));
  it('can match the text', () =>
    expect(
      applyRegex(
        [
          { text: 'Paris', value: 7 },
          { text: 'Lyon', value: 8 },
        ],
        /^P/,
        true
      )
    ).toEqual(['7']));
  it('keeps everything without regex', () => expect(applyRegex(items('x', 'y'), null)).toEqual(['x', 'y']));
});

describe('variable query results', () => {
  it('reads the first string field', () =>
    expect(
      frameOptions([
        {
          length: 2,
          fields: [
            { name: 'n', type: 'number', config: {}, values: [1] },
            { name: 'host', type: 'string', config: {}, values: ['a', 'b'] },
          ],
        },
      ] as any)
    ).toEqual([
      { text: 'a', value: 'a' },
      { text: 'b', value: 'b' },
    ]));
  it('reads __text / __value and keeps plain items', () =>
    expect(
      frameOptions([
        {
          length: 1,
          fields: [
            { name: '__text', type: 'string', config: {}, values: ['Paris'] },
            { name: '__value', type: 'number', config: {}, values: [7] },
          ],
        },
        { text: 'x', value: 'y' },
      ] as any)
    ).toEqual([
      { text: 'Paris', value: 7 },
      { text: 'x', value: 'y' },
    ]));
});

describe('export link', () => {
  it('keeps time range and variables, drops view state', () =>
    expect(exportUrl('/grafana/d/abc/my-dash', '?from=now-1h&to=now&var-x=1&viewPanel=3', '/grafana')).toBe(
      '/grafana/render/a/itasli-pdfexport-app/print?from=now-1h&to=now&var-x=1&uid=abc&theme=light&encoding=pdf&pdf.format=A4&kiosk=true'
    ));
  it('is null outside a dashboard', () => expect(exportUrl('/explore', '', '')).toBeNull());
});
