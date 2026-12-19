import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const [python, chrome, playwrightPath, evidence] = process.argv.slice(2);
if (!playwrightPath) throw new Error('Usage: node tests/library-flow.mjs PYTHON CHROME_HEADLESS PLAYWRIGHT_DIRECTORY [EVIDENCE_DIR]');
const require = createRequire(import.meta.url);
const { chromium } = require(resolve(playwrightPath));
const temp = await mkdtemp(join(tmpdir(), 'game-tracker-browser-'));
const fixture = fileURLToPath(new URL('../../backend/tests/library_fixture.py', import.meta.url));
const frontend = fileURLToPath(new URL('..', import.meta.url));
const home = join(temp, 'home');
let backend;
let server;
let context;
let releaseOldSearch;

async function startFixture() {
  backend = spawn(resolve(python), ['-u', fixture], {
    env: { HOME: home, TMPDIR: temp, PATH: process.env.PATH, PYTHONDONTWRITEBYTECODE: '1' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Local fixture startup timed out')), 10000);
    backend.once('error', reject);
    backend.once('exit', code => reject(new Error(`Local fixture exited (${code})`)));
    createInterface({ input: backend.stdout }).on('line', line => {
      if (!line.startsWith('FIXTURE_PORT=')) return;
      clearTimeout(timer);
      resolve(`http://127.0.0.1:${line.split('=')[1]}`);
    });
  });
}

async function capture(page, filename) {
  if (evidence) await page.screenshot({ path: join(evidence, filename), animations: 'disabled' });
}

try {
  await mkdir(home);
  if (evidence) await mkdir(evidence, { recursive: true });
  const backendUrl = await startFixture();
  server = await preview({ root: frontend, preview: { host: '127.0.0.1', port: 0, open: false } });
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  context = await chromium.launchPersistentContext(join(temp, 'chrome-profile'), {
    executablePath: resolve(chrome),
    viewport: { width: 1365, height: 900 },
    serviceWorkers: 'block',
    env: { HOME: home, TMPDIR: temp, PATH: process.env.PATH },
    args: [
      '--headless=new', '--use-mock-keychain', '--password-store=basic',
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--proxy-server=http://127.0.0.1:1', '--proxy-bypass-list=127.0.0.1',
    ],
  });
  const unexpected = [];
  let rejectNextSave = false;
  let rejectNextList = true;
  const oldSearch = new Promise(resolve => { releaseOldSearch = resolve; });
  let oldSearchStarted;
  const oldSearchSeen = new Promise(resolve => { oldSearchStarted = resolve; });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      unexpected.push(url.origin);
      return route.abort();
    }
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const request = route.request();
    if (rejectNextList && request.method() === 'GET' && url.pathname === '/api/games/library') {
      rejectNextList = false;
      return route.fulfill({ status: 500, body: 'Synthetic list failure' });
    }
    if (rejectNextSave && request.method() === 'PUT') {
      rejectNextSave = false;
      return route.fulfill({ status: 500, body: 'Synthetic save failure' });
    }
    const response = await fetch(`${backendUrl}${url.pathname.slice(4)}${url.search}`, {
      method: request.method(),
      headers: { 'Content-Type': 'application/json' },
      body: request.postData() ?? undefined,
      redirect: 'error',
    });
    if (url.searchParams.get('search') === 'Moss') {
      oldSearchStarted();
      await oldSearch;
    }
    return route.fulfill({
      status: response.status,
      contentType: response.headers.get('content-type') || 'text/plain',
      body: await response.text(),
    });
  });
  await context.addInitScript(() => localStorage.setItem('token', 'fixture-placeholder'));
  const page = context.pages()[0];
  page.setDefaultTimeout(6500);
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto(origin);
  await page.getByRole('alert').getByText('暂时无法加载游戏库').waitFor();
  await page.getByRole('button', { name: '重试', exact: true }).click();
  await page.getByText('游戏库还没有记录').waitFor();
  await capture(page, 'game-tracker-01-empty.png');
  await page.getByRole('button', { name: '手动添加' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('游戏名称').fill('Moss Signal Relay');
  await dialog.getByLabel('游戏平台').selectOption('pc');
  await capture(page, 'game-tracker-02-first-record.png');
  await dialog.getByRole('button', { name: '添加到库' }).click();
  const title = page.getByRole('heading', { name: 'Moss Signal Relay' });
  await title.waitFor();
  await page.getByText('共 1 款游戏').waitFor();
  await page.getByText('游戏已添加到库中').waitFor({ state: 'hidden' });

  await page.getByLabel('筛选平台').selectOption('pc');
  await page.getByRole('button', { name: 'Moss Signal Relay' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '编辑' }).click();
  await dialog.getByLabel('状态', { exact: true }).selectOption('playing');
  await dialog.getByLabel('评分 (1-10)').fill('8');
  rejectNextSave = true;
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await dialog.getByRole('alert').getByText('暂时无法保存，请重试。').waitFor();
  assert.equal(await dialog.getByLabel('状态', { exact: true }).inputValue(), 'playing');
  assert.equal(await dialog.getByLabel('评分 (1-10)').inputValue(), '8');
  const beforeRetry = await (await fetch(`${backendUrl}/games/library`)).json();
  assert.equal(beforeRetry[0].status, 'not_started');
  await capture(page, 'game-tracker-03-save-failure.png');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await dialog.getByText('正在玩', { exact: true }).waitFor();
  await dialog.getByText('8', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('筛选平台').inputValue(), 'pc');
  await dialog.getByRole('button', { name: '关闭' }).click();

  await page.reload();
  await page.getByRole('button', { name: 'Moss Signal Relay' }).click();
  await dialog.getByText('正在玩', { exact: true }).waitFor();
  await dialog.getByText('8', { exact: true }).waitFor();
  await capture(page, 'game-tracker-04-restored.png');
  await dialog.getByRole('button', { name: '关闭' }).click();
  await page.getByLabel('筛选状态').selectOption('playing');
  await page.getByLabel('筛选平台').selectOption('pc');
  const search = page.getByLabel('搜索游戏库');
  await search.fill('Moss');
  await Promise.race([
    oldSearchSeen,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Delayed search did not start')), 5000).unref()),
  ]);
  await search.fill('no match here');
  await page.getByText('没有符合筛选条件的游戏').waitFor();
  const searchFinished = page.waitForResponse(response => new URL(response.url()).searchParams.get('search') === 'Moss');
  releaseOldSearch();
  await (await searchFinished).finished();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await title.count(), 0);
  await page.getByRole('button', { name: '清除筛选', exact: true }).click();
  assert.equal(await search.inputValue(), '');
  await title.waitFor();

  await page.getByRole('button', { name: '添加游戏', exact: true }).click();
  await dialog.getByLabel('游戏名称').fill('moss signal relay');
  await dialog.getByRole('button', { name: '添加到库' }).click();
  await dialog.getByRole('alert').getByText('游戏已在库中').waitFor();
  assert.equal(await dialog.getByLabel('游戏名称').inputValue(), 'moss signal relay');
  await dialog.getByRole('button', { name: '取消' }).click();
  assert.equal(await title.count(), 1);

  await page.getByRole('button', { name: '添加游戏', exact: true }).click();
  await dialog.getByRole('button', { name: '从目录选择' }).click();
  await dialog.getByLabel('搜索游戏目录').fill('velvet comet');
  await dialog.getByRole('button', { name: 'Velvet Comet Workshop' }).click();
  await dialog.getByRole('button', { name: '添加到库' }).click();
  await page.getByRole('heading', { name: 'Velvet Comet Workshop' }).waitFor();
  await page.getByText('共 2 款游戏').waitFor();
  assert.deepEqual(unexpected, []);
  assert.deepEqual(pageErrors, []);
  console.log('Library browser flow passed (loopback API, temporary SQLite and Chrome profile).');
} finally {
  releaseOldSearch?.();
  await context?.close();
  if (server) await new Promise(resolve => server.httpServer.close(resolve));
  if (backend?.pid && backend.exitCode === null) {
    await new Promise(resolve => {
      backend.once('exit', resolve);
      const timer = setTimeout(() => backend.kill('SIGKILL'), 3000);
      backend.once('exit', () => clearTimeout(timer));
      backend.kill('SIGTERM');
    });
  }
  await rm(temp, { recursive: true, force: true });
}
