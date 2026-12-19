import { AppPlugin } from '@grafana/data';
import { config, locationService } from '@grafana/runtime';
import { PLUGIN_ID } from './constants';
import { exportUrl } from './exportUrl';
import { enableReadySignal } from './readySignal';

// Tell the renderer as early as possible that the print page will signal when it is ready (see Report.tsx).
if (locationService.getLocation().pathname.includes(`/a/${PLUGIN_ID}/print`)) {
  enableReadySignal();
}

import PrintPage from './pages/PrintPage';

export const plugin = new AppPlugin<{}>().setRootPage(PrintPage).addLink({
  targets: 'grafana/dashboard/panel/menu',
  title: 'Export dashboard to PDF',
  description: 'A4 PDF of the dashboard (current time range and variables)',
  icon: 'file-alt',
  onClick: () => {
    const loc = locationService.getLocation();
    const url = exportUrl(loc.pathname, loc.search, config.appSubUrl || '');
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  },
});
