import { expect, test } from '@grafana/plugin-e2e';

// The print page of the provisioned demo dashboard (provisioning/dashboards/demo.json).
test('lays out the demo dashboard for print', async ({ page }) => {
  await page.goto('/a/itasli-pdfexport-app/print?uid=pdfexport-demo&var-server=$__all');
  const report = page.locator('.pdfx');
  await expect(report.getByRole('heading', { name: 'PDF export demo' })).toBeVisible();
  // repeated panel, values filtered by the variable's regex /[AB]/ (TestData returns A, B and C)
  await expect(report.getByRole('heading', { name: 'Server A' })).toBeVisible();
  await expect(report.getByRole('heading', { name: 'Server B' })).toBeVisible();
  await expect(report.getByRole('heading', { name: 'Server C' })).toHaveCount(0);
  // row title, and the table drawn by Grafana's table plugin
  await expect(report.getByRole('heading', { name: 'Details' })).toBeVisible();
  await expect(report.getByRole('grid').first()).toBeVisible();
});

// The PDF itself, printed by the image renderer (renderer service of docker-compose.yaml).
test('prints the demo dashboard to a PDF', async ({ page }) => {
  test.setTimeout(150_000);
  const res = await page.request.get(
    '/render/a/itasli-pdfexport-app/print?uid=pdfexport-demo&var-server=$__all&encoding=pdf&pdf.format=A4&pdf.landscape=true&kiosk=true',
    { timeout: 120_000 }
  );
  expect(res.ok()).toBe(true);
  const pdf = (await res.body()).toString('latin1');
  expect(pdf.startsWith('%PDF')).toBe(true);
  // the demo spans several pages (its 60-row table is split), so a blank or one-page PDF fails
  expect(pdf.match(/\/Type \/Page\b/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
});
