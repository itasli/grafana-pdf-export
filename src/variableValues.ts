import type { DataFrame, MetricFindValue } from '@grafana/data';

export interface Option {
  text?: unknown;
  value?: unknown;
}

// Regex filter of a query variable, like Grafana (metricNamesToVariableValues): items without a match are dropped;
// the named groups "value"/"text", or else the first group, replace the value. Applied to the value, or to the
// text if onText. Duplicates removed. Returns the values.
export function applyRegex(items: Option[], re: RegExp | null, onText?: boolean): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const o of items) {
    let value = String(o.value ?? o.text);
    const text = String(o.text ?? value);
    if (re) {
      re.lastIndex = 0;
      const m = re.exec(onText ? text : value);
      if (!m) {
        continue;
      }
      if (m.groups && (m.groups.value || m.groups.text)) {
        value = m.groups.value || m.groups.text;
      } else if (m.length > 1 && m[1] !== undefined && m[1] !== '') {
        value = m[1];
      }
    }
    if (!seen.has(value)) {
      seen.add(value);
      out.push(value);
    }
  }
  return out;
}

// Rows of data frames as { text, value }, like Grafana's toMetricFindValues: fields named text / value (or __text /
// __value), else the first string field (or the first field). Items that are not frames are kept as they are.
export function frameOptions(list: Array<DataFrame | MetricFindValue>): Option[] {
  const out: Option[] = [];
  for (const f of list) {
    if (!('fields' in f)) {
      out.push(f);
      continue;
    }
    const named = (n: string) =>
      f.fields.find((x) => {
        const k = String(x.name).toLowerCase();
        return k === n || k === '__' + n;
      });
    let tf = named('text');
    const vf = named('value');
    if (!tf && !vf) {
      tf = f.fields.find((x) => x.type === 'string') || f.fields[0];
    }
    if (!tf && !vf) {
      continue;
    }
    const texts = Array.from((tf || vf)!.values);
    const values = Array.from((vf || tf)!.values);
    texts.forEach((t, i) => out.push({ text: t, value: values[i] }));
  }
  return out;
}
