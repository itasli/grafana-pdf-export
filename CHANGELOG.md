# Changelog

## 0.1.1 (2026-12-19)

### Chores

- Release notes taken from this changelog, provenance attestation of the zip.
- README ready for the Grafana plugin catalog: build and manual installation moved to CONTRIBUTING.md.

## 0.1.0 (2026-12-19)

First release.

### Features

- Export a dashboard to an A4 PDF from the panel menu (Extensions → Export dashboard to PDF), with the official image renderer.
- No panel cut by a page break; tables printed in full and split over pages with their header repeated.
- Time range, timezone, variables (including "All", chained variables and regex filters) and the displayed tab of the dashboard.
- Repeated panels and rows, collapsed rows, library panels, `-- Dashboard --` data source, transformations, old (Angular) panel types.
- Tested with Grafana 13.1, 13.2, 13.3 and 13.4.
