# Contributing

Bugs and ideas: [open an issue](https://github.com/itasli/grafana-pdf-export/issues). Pull requests are welcome; the CI
must pass.

## Install a build from GitHub

1. Download the zip of the [latest release](https://github.com/itasli/grafana-pdf-export/releases/latest) and unzip
   it into Grafana's plugin directory, or let the Grafana CLI do it:

   ```sh
   grafana cli --pluginUrl https://github.com/itasli/grafana-pdf-export/releases/download/v0.1.2/itasli-pdfexport-app-0.1.2.zip \
     plugins install itasli-pdfexport-app
   ```

   The zip contains an `itasli-pdfexport-app` folder, which ends up as `/var/lib/grafana/plugins/itasli-pdfexport-app`.

2. The plugin is not signed yet, so allow it in `grafana.ini`:

   ```ini
   [plugins]
   allow_loading_unsigned_plugins = itasli-pdfexport-app
   ```

3. Restart Grafana and enable the app (see the README). When you upgrade the plugin, restart Grafana so that browsers
   load the new version.

## Development

The plugin was scaffolded with [`@grafana/create-plugin`](https://grafana.com/developers/plugin-tools/): TypeScript and
React, built by webpack into `dist/`. It uses the libraries that Grafana shares with plugins (`react`, `react-dom`,
`rxjs`, `@grafana/data`, `@grafana/runtime`); their types are pinned to Grafana 13.1, the oldest supported version.

```sh
npm install
npm run dev          # build into dist/ and rebuild on change
npm run test:ci      # unit tests (pagination, repeats, variables, export link)
npm run typecheck && npm run lint
npm run server       # Docker: Grafana with the plugin, the image renderer and a demo dashboard on http://localhost:3000
npm run e2e          # Playwright test of the print page, against the server above
```

The demo dashboard (`provisioning/dashboards/demo.json`) uses the TestData data source. Its PDF is at
http://localhost:3000/render/a/itasli-pdfexport-app/print?uid=pdfexport-demo&encoding=pdf&pdf.format=A4.

| Path                     | Role                                                                          |
| ------------------------ | ----------------------------------------------------------------------------- |
| `src/module.tsx`         | Plugin entry: print page and panel menu entry                                 |
| `src/dashboard.ts`       | Loads the dashboard: library panels, panel migrations, tabs, repeats          |
| `src/variables.ts`       | Resolves the template variables through Grafana's template service           |
| `src/panelData.ts`       | Runs the queries and transformations of a panel                               |
| `src/layout.ts`          | Lines of panels, repeated panels and rows                                     |
| `src/paginate.ts`        | A4 pagination, split tables                                                   |
| `src/tables.ts`          | Measures tables in the page: column widths, row heights                       |
| `src/components/`        | Report, lines and panels (drawn by `PanelRenderer`)                           |

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request: type check, lint, unit tests, build, then the e2e tests
against every Grafana release allowed by `grafanaDependency` (latest patch of each minor version from 13.1): the
print page, and the PDF printed by the image renderer.
`.github/workflows/grafana-release.yml` checks the releases of Grafana every 6 hours and runs the CI when a new one is
out, so new Grafana versions are tested even when the plugin does not change. If that run fails, it opens an issue
(GitHub notifies the repository's watchers).

## Releases

Pushing a tag `vX.Y.Z` that matches `version` in `package.json` runs `.github/workflows/release.yml`: it builds and
tests the plugin, then publishes a GitHub release with the zip and its sha1, notes taken from `CHANGELOG.md`.
Dependabot opens one grouped pull request a month (minor and patch updates), merged automatically when the CI
passes; major updates of the development tools are ignored.

```sh
npm version 0.2.0 --no-git-tag-version   # then add a "## 0.2.0" section to CHANGELOG.md
git commit -am "Release 0.2.0" && git tag v0.2.0 && git push --follow-tags
```
