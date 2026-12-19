# Dashboard PDF Export for Grafana OSS

Export a Grafana dashboard to a clean A4 PDF from a menu entry, without a Grafana Enterprise license.

Grafana's "Export as PDF" is an Enterprise and Cloud feature. With the open-source image renderer you can print
`/render/d/<uid>?encoding=pdf`, but you get the screen as it is: page breaks cut through panels, tables show only the
rows that fit on screen, and panels that are off screen can come out empty. This plugin lays the dashboard out again
for paper, then the official renderer prints that layout.

![First two pages of the PDF of the demo dashboard](https://raw.githubusercontent.com/itasli/grafana-pdf-export/main/src/img/screenshot.png)

Example: [the full PDF of the demo dashboard](https://github.com/itasli/grafana-pdf-export/blob/main/docs/example.pdf) (5 pages, a 60-row table split over four of them).

- A4, landscape by default (portrait optional), with a header: dashboard title, time range, variables and generation date.
- No panel is cut by a page break. Each row of the dashboard, from the second one, starts on a new page.
- Tables are printed in full. A long table goes on over several pages, with the column header repeated and
  "(continued)" in the title. Columns are widened to fit their content and long text wraps.
- Panels are drawn by Grafana's own panel plugins (time series, stat, gauge, bar gauge, pie chart, state timeline,
  table, text, …) with their options and overrides. The PDF is always in the light theme.
- The export uses the current time range, timezone, variables and tab of the dashboard.
- Template variables are supported, including "All", custom all values, chained variables and regex filters. So are
  repeated panels and rows, collapsed rows, library panels, the `-- Dashboard --` data source, transformations and
  old (Angular) panel types, which are migrated as Grafana does.
- Permissions are respected: the PDF is rendered with the session of the user who clicks. There is no service
  account and no token.
- It is frontend-only: no backend binary, nothing to configure.

## Requirements

- Grafana OSS **13.1 or later**. Tested with 13.1, 13.2, 13.3 and 13.4.
- The official [Grafana Image Renderer](https://github.com/grafana/grafana-image-renderer), configured in Grafana
  (`[rendering] server_url`, `callback_url`, and `renderer_token` from Grafana 13.4). Its embedded Chromium must be
  version 140 or later, as in recent renderer releases.

## Installation

1. Download the zip of the [latest release](https://github.com/itasli/grafana-pdf-export/releases/latest) and unzip
   it into Grafana's plugin directory, or let the Grafana CLI do it:

   ```sh
   grafana cli --pluginUrl https://github.com/itasli/grafana-pdf-export/releases/download/v0.1.0/itasli-pdfexport-app-0.1.0.zip \
     plugins install itasli-pdfexport-app
   ```

   The zip contains an `itasli-pdfexport-app` folder, which ends up as `/var/lib/grafana/plugins/itasli-pdfexport-app`.

2. The plugin is not signed yet, so allow it in `grafana.ini`:

   ```ini
   [plugins]
   allow_loading_unsigned_plugins = itasli-pdfexport-app
   ```

3. Restart Grafana. Then enable the app in **Administration → Plugins and data → Plugins → Dashboard PDF Export →
   Enable**, or with provisioning (`/etc/grafana/provisioning/plugins/pdfexport.yaml`):

   ```yaml
   apiVersion: 1
   apps:
     - type: itasli-pdfexport-app
       org_id: 1
       enabled: true
   ```

When you upgrade the plugin, restart Grafana so that browsers load the new version.

## Usage

Open a dashboard, open the menu of any panel and choose **Extensions → Export dashboard to PDF**. The PDF opens in a
new tab, after about 3 seconds for a typical dashboard.

The PDF has a direct URL, so you can link to it:

```
/render/a/itasli-pdfexport-app/print?uid=<dashboard uid>&from=now-24h&to=now&var-host=web1&encoding=pdf&pdf.format=A4
```

| Parameter                     | Meaning                                                             |
| ----------------------------- | ------------------------------------------------------------------- |
| `uid`                         | Dashboard UID (required)                                            |
| `from`, `to`                  | Time range, as in a dashboard URL (default `now-6h` → `now`)        |
| `timezone`                    | `browser` (default), `utc` or an IANA name                          |
| `var-<name>`                  | Variable values, as in a dashboard URL (repeat for several values)  |
| `dtab`                        | Tab to export, for dashboards with tabs (default: the first tab)    |
| `pdf.landscape=false`         | Portrait instead of landscape                                       |

Without `encoding=pdf` and the `/render` prefix, `/a/itasli-pdfexport-app/print?uid=…` shows the print layout in the
browser, which helps when you check a layout.

## How it works

The plugin is a Grafana app with one page, `/a/itasli-pdfexport-app/print`. The page loads the dashboard JSON and
resolves its variables through Grafana's template service. It then runs each panel's queries and transformations
and draws each panel with `PanelRenderer`, the component Grafana uses for panels. It measures the result, computes
the A4 page breaks and tells the renderer that the page is ready. The menu entry opens the same page through
`/render/…?encoding=pdf`, which prints it with Chromium.

## Limitations

- A PDF has at most 50 pages. Beyond that, a note at the end says how many table rows or panels are missing.
- Only the displayed tab of a dashboard with tabs is exported. Repeated tabs are not supported.
- A legend that scrolls on screen stays cut. The panel title then says how many series are not shown.
- A table next to other panels on the same line is not split over pages. It is capped to one page.
- Three or more wide tables side by side stay narrow, and their column headers can be truncated.
- The sort order of query variables is not applied to "All": repeated panels follow the data source's order.
- Ad hoc filters and group-by variables are ignored.
- Grafana 13.1 does not let third-party plugins add a button to the dashboard top bar, so the entry is in the panel
  menu.

## Feedback and contributing

Bugs, questions and ideas: [open an issue](https://github.com/itasli/grafana-pdf-export/issues). To build the plugin
or contribute, see [CONTRIBUTING.md](https://github.com/itasli/grafana-pdf-export/blob/main/CONTRIBUTING.md).

## License

Copyright (C) 2026 itasli

This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General
Public License as published by the Free Software Foundation, version 3. It is distributed in the hope that it will be
useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR
PURPOSE. See the [GNU Affero General Public License](https://github.com/itasli/grafana-pdf-export/blob/main/LICENSE)
for more details.

In short: you may use this plugin freely, including in a company. If you modify it and let others use the modified
version (directly or over a network), you must publish your changes under the same license.
