import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:4190';

function httpGet(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.setTimeout(3000, () => {
      req.destroy(new Error(`Timeout GET ${url}`));
    });
    req.on('error', reject);
  });
}

async function waitForServer() {
  let lastError = '';
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await httpGet(`${BASE_URL}/api/health`);
      if (res.status >= 200 && res.status < 300) return;
      lastError = `HTTP ${res.status}: ${res.body}`;
    } catch (err) {
      const cause = err && typeof err === 'object' && 'cause' in err ? ` (cause: ${err.cause})` : '';
      lastError = `${err instanceof Error ? err.message : String(err)}${cause}`;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Cleanbin server did not start at ${BASE_URL} (${lastError})`);
}

async function run() {
  await waitForServer();

  const openapiRes = await httpGet(`${BASE_URL}/api/openapi.json`);
  assert.equal(openapiRes.status, 200, 'OpenAPI endpoint should return 200');
  const spec = JSON.parse(openapiRes.body);
  assert.equal(spec.openapi, '3.1.0', 'OpenAPI version should be 3.1.0');

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });

    // Editor status footer & optional Markdown preview
    await page.fill('.editor-textarea', 'hello playwright e2e\nneedle line here\nend line');
    await page.waitForSelector('text=3 lines');
    await page.click('button[aria-label="Toggle markdown preview"]');
    await page.waitForSelector('.cb-md');
    await page.click('button[aria-label="Toggle markdown preview"]');
    await page.selectOption('select[aria-label="Encryption mode"]', 'password');
    await page.fill('input[aria-label="Encryption passphrase"]', 'E2eSecretPass!');
    await page.click('button[title="Save (Ctrl+S)"]');

    // Wait for unlock prompt in viewer
    await page.waitForSelector('input[placeholder="enter passphrase"]');
    await page.fill('input[placeholder="enter passphrase"]', 'WrongPass');
    await page.click('button:has-text("decrypt in browser")');
    await page.waitForSelector('text=Wrong passphrase.');

    await page.fill('input[placeholder="enter passphrase"]', 'E2eSecretPass!');
    await page.click('button:has-text("decrypt in browser")');
    await page.waitForSelector('text=needle line here');

    // QR modal
    await page.click('button[aria-label="Share via QR code"]');
    await page.waitForSelector('div[role="dialog"] svg');
    await page.click('div[role="dialog"] button:has-text("Close")');

    // Word-wrap toggle
    await page.click('button[aria-label="Toggle word wrap"]');

    // Search-in-paste bar
    await page.click('button[aria-label="Search in paste"]');
    await page.fill('input[aria-label="Find in paste"]', 'needle');
    await page.waitForSelector('text=1/1');
    await page.click('button[aria-label="Close search"]');

    // Keyboard shortcuts modal
    await page.click('button[aria-label="Keyboard shortcuts"]');
    await page.waitForSelector('text=Keyboard shortcuts');
    await page.click('div[role="dialog"] button:has-text("Close")');

    // Theme toggle uses native CSS variables (no filter invert hack)
    await page.click('button[aria-label="Toggle theme"]');
    const themeCheck = await page.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      filter: getComputedStyle(document.querySelector('#root > div')).filter,
    }));
    assert.equal(themeCheck.theme, 'light', 'Theme toggle should switch to light');
    assert.equal(themeCheck.filter, 'none', 'Light theme must not use CSS filter inversion');

    // One-time burn-after-read paste requires 1-click reveal before burning
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.fill('.editor-textarea', 'burn e2e payload');
    await page.selectOption('select[aria-label="Paste expiration"]', 'burn');
    await page.click('button[title="Save (Ctrl+S)"]');
    await page.waitForSelector('text=1 read · ready (unopened)');
    const burnUrl = page.url();

    const recipient = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await recipient.goto(burnUrl, { waitUntil: 'networkidle' });
    await recipient.waitForSelector('button:has-text("reveal one-time paste")');
    await recipient.click('button:has-text("reveal one-time paste")');
    await recipient.waitForSelector('text=burn e2e payload');

    await recipient.reload({ waitUntil: 'networkidle' });
    await recipient.waitForSelector('text=Paste not found or already burned.');
    await recipient.close();

    console.log('E2E checks passed!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
