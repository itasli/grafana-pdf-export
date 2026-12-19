# Changelog

## 0.1.3 (2026-12-19)

### Bug Fixes

- The PDF tab is opened with `noopener,noreferrer`.
- The URL is read through Grafana's `locationService` instead of `window.location`.

## 0.1.2 (2026-12-19)

### Chores

- Dependencies: TypeScript 5.9.3, Grafana plugin actions (build-plugin 2.0.3, is-compatible 1.1.1), fetch-metadata 3.
- Dependabot: one grouped pull request a month, merged automatically when the CI passes.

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
