import { chromium } from 'playwright';
const browser = await chromium.launch();
const viewport = { width: 1280, height: 720 };
const page = await browser.newPage({ viewport, recordVideo: { dir: 'captures', size: viewport } });
page.setDefaultTimeout(10000);
try {
  await page.goto('http://127.0.0.1:4180/about.html');
  await page.waitForTimeout(1600);
  await page.getByRole('link', {name:'Open editor'}).click();
  const editor = page.locator('textarea.editor-textarea');
  await editor.waitFor();
  await editor.pressSequentially('// Share a small, reproducible example\nconst times = [18, 12, 24, 10];\nconst fastest = Math.min(...times);\nconsole.log(fastest); // 10', {delay: 30});
  await page.getByLabel('Paste expiration').selectOption('1h');
  await page.waitForTimeout(1400);
  await editor.press('Control+s');
  await page.locator('pre.hljs').waitFor();
  await page.waitForTimeout(3000);
  for (const name of ['Sample Paste', 'Markdown', 'Dashboard']) {
    await page.getByRole('button', { name, exact: true }).first().click();
    await page.waitForTimeout(2300);
  }
  await page.goto('http://127.0.0.1:4180/about.html');
  await page.waitForTimeout(3000);
} finally {
  await page.close();
  await browser.close();
}
