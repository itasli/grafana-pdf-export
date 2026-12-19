import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createTheme, dateMath, DateTime, dateTime, ThemeContext, TimeRange } from '@grafana/data';
import { config, getTemplateSrv } from '@grafana/runtime';
import { GAP_PX, GRID_PX, H2_PX, MAX_PAGES } from '../constants';
import { load, Report as ReportData } from '../dashboard';
import { Measure, paginate, Plan } from '../paginate';
import { CSS } from '../styles';
import { Ctx } from '../types';
import { signalReady } from '../readySignal';
import { Line } from './Line';

const LIGHT = createTheme({ colors: { mode: 'light' } }); // panels always light, whatever the user's theme

const timeLabel = (t: DateTime) => t.format('YYYY-MM-DD HH:mm');

// Calls done() once the DOM under el has not changed for quiet ms (at most max ms).
function whenQuiet(el: Element, quiet: number, max: number, done: () => void) {
  let t: ReturnType<typeof setTimeout>;
  const fire = () => {
    mo.disconnect();
    clearTimeout(t);
    clearTimeout(end);
    done();
  };
  const arm = () => {
    clearTimeout(t);
    t = setTimeout(fire, quiet);
  };
  const end = setTimeout(fire, max);
  const mo = new MutationObserver(arm);
  mo.observe(el, { subtree: true, childList: true, attributes: true, characterData: true });
  arm();
}

type State = { error: string } | (ReportData & { ctx: Ctx });

// The report: header, then the lines of the dashboard; once every line is measured, the pagination is computed
// and the lines are drawn again with page breaks and split tables.
export function Report({ q }: { q: URLSearchParams }) {
  const sub = config.appSubUrl || '';
  const [state, setState] = useState<State | null>(() => (q.get('uid') ? null : { error: 'Missing uid parameter.' }));
  const [measures, setMeasures] = useState<Measure[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const headRef = useRef<HTMLElement>(null);
  const [headerH, setHeaderH] = useState(0); // header height (virtual px, margin included)

  useLayoutEffect(() => {
    const el = headRef.current;
    if (el && !headerH) {
      const parentW = (el.parentNode as HTMLElement).clientWidth;
      setHeaderH(
        ((el.getBoundingClientRect().height + parseFloat(getComputedStyle(el).marginBottom)) * GRID_PX) / parentW
      );
    }
  }, [state, headerH]);

  useEffect(() => {
    const uid = q.get('uid');
    if (!uid) {
      return;
    }
    const tz = q.get('timezone') || q.get('tz') || 'browser';
    const raw = { from: q.get('from') || 'now-6h', to: q.get('to') || 'now' };
    const range: TimeRange = { from: dateMath.parse(raw.from, false, tz)!, to: dateMath.parse(raw.to, true, tz)!, raw };
    load(uid, q, range, sub)
      .then((r) => {
        document.title = r.dash.title;
        setState({ ...r, ctx: { uid, range, timezone: tz, panelsById: r.panelsById, cache: {} } });
      })
      .catch((e) => setState({ error: e?.message || String(e) }));
  }, [q, sub]);

  // A4 landscape by default (pdf.landscape=false for portrait); page height in virtual px.
  const landscape = q.get('pdf.landscape') !== 'false';
  const pageH = GRID_PX * (landscape ? 190 / 277 : 277 / 190) - 6;

  // Once every line has reported its measure and nothing moves any more (300 ms), the pagination is computed.
  useEffect(() => {
    if (!state || 'error' in state || plan) {
      return;
    }
    const ready = state.blocks.every((b, i) => measures[i]?.height && measures[i]?.loaded);
    if (!ready) {
      return;
    }
    const tm = setTimeout(() => setPlan(paginate(state.blocks, measures, headerH, pageH)), 300);
    return () => clearTimeout(tm);
  }, [state, measures, plan, headerH, pageH]);

  useEffect(() => {
    if (state && 'error' in state) {
      signalReady();
    } else if (plan) {
      whenQuiet(document.querySelector('.pdfx')!, 400, 5000, signalReady);
    }
  }, [state, plan]);

  let content = null;
  if (state && 'error' in state) {
    content = <p className="err">{state.error}</p>;
  } else if (state) {
    const c = state.ctx;
    const limit = plan?.limit;
    let note = null;
    if (limit) {
      const rest = state.blocks.slice(limit.block + (limit.rows ? 1 : 0)).reduce((a, b) => a + b.panels.length, 0);
      const what: string[] = [];
      if (limit.rows) {
        const name = getTemplateSrv().replace(state.blocks[limit.block].panels[0].title || '', undefined, 'text');
        what.push(`${limit.rows} row${limit.rows > 1 ? 's' : ''} of "${name}"`);
      }
      if (rest) {
        what.push(`${rest} panel${rest > 1 ? 's' : ''}`);
      }
      note = (
        <p className="limit">
          Export limited to {MAX_PAGES} pages: {what.join(' and ')} not included. Narrow the time range or filter the
          variables.
        </p>
      );
    }
    content = (
      <>
        <header ref={headRef}>
          <div className="top">
            <h1>{state.dash.title}</h1>
            <div className="gen">Generated {timeLabel(dateTime())}</div>
          </div>
          <div className="facts">
            {[['Time range', `${timeLabel(c.range.from)} → ${timeLabel(c.range.to)}`], ...state.labels].map((r, i) => (
              <span key={i}>
                <i>{r[0]}</i>
                {r[1]}
              </span>
            ))}
          </div>
        </header>
        {/* Lines shown once the header is measured: a panel taller than a page is capped to the page minus the
            header, so that it also fits on the first one. */}
        {headerH
          ? state.blocks.map((b, i) =>
              limit && (i > limit.block || (i === limit.block && !limit.rows)) ? null : (
                <Line
                  key={i}
                  row={b.row}
                  newPage={b.newPage || !!plan?.breaks[i]}
                  panels={b.panels}
                  ctx={c}
                  pageCap={pageH - headerH - H2_PX - GAP_PX}
                  parts={plan?.parts[i]}
                  onMeasure={(m) =>
                    setMeasures((o) => {
                      const n = o.slice();
                      n[i] = m;
                      return n;
                    })
                  }
                />
              )
            )
          : null}
        {note}
      </>
    );
  }
  return (
    <ThemeContext.Provider value={LIGHT}>
      <div>
        <style>{`${CSS}\n@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 10mm; }`}</style>
        {content}
      </div>
    </ThemeContext.Provider>
  );
}
