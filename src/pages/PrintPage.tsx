import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { locationService } from '@grafana/runtime';
import { Report } from '../components/Report';

// Page /a/itasli-pdfexport-app/print?uid=...&from=...&to=...&var-x=...: A4 layout of a dashboard.
// The report is drawn in a container appended to <body>; every other element of the page is hidden, so that only
// the report is printed (by /render/a/itasli-pdfexport-app/print?...&encoding=pdf).
export default function PrintPage() {
  const [el] = useState(() => {
    const d = document.createElement('div');
    d.className = 'pdfx';
    return d;
  });
  const [q] = useState(() => new URLSearchParams(locationService.getLocation().search));
  useEffect(() => {
    document.body.appendChild(el);
    document.documentElement.classList.add('pdfx-on');
    return () => {
      document.documentElement.classList.remove('pdfx-on');
      el.remove();
    };
  }, [el]);
  return createPortal(<Report q={q} />, el);
}
