// Opens the real app, solves a job, closes it, opens it again and checks that the progress is still there.
// node test/app.js                      the app from this folder
// node test/app.js "path/Logic bench.exe"   a built app
const { _electron } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const exe = process.argv[2], picture = process.argv[3];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'logic-bench-'));
const args = [...(exe ? [] : [path.join(__dirname, '..')]), '--user-data-dir=' + data, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])];
let bad = 0;
const ok = (good, what) => { console.log((good ? 'ok    ' : 'WRONG ') + what); if (!good) bad++; };

async function open() {
  const app = await _electron.launch({ args, ...(exe ? { executablePath: exe } : {}) });
  const page = await app.firstWindow(), errors = [], outside = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  app.context().on('request', r => { if (/^(https?|wss?):/.test(r.url())) outside.push(r.url()); });
  await page.waitForSelector('#name:not(:empty)');
  return { app, page, errors, outside };
}

(async () => {
  let { app, page, errors, outside } = await open();
  ok(await page.title() === 'Logic bench', 'window opens: ' + await page.innerText('#tally'));
  await page.click('[data-job=close]');
  for (let i = 0; i < 4; i++) await page.click('#hint');
  await page.click('#test');
  await page.waitForFunction(() => /pass/.test(document.getElementById('msg').textContent), null, { timeout: 15000 });
  ok(await page.isVisible('#rungbox svg'), await page.innerText('#name') + ': ' + await page.innerText('#msg'));
  // a job with blocks: the clock runs, the test passes and the code can be copied
  await page.click('[data-job=lopdelay]');
  for (let i = 0; i < 4; i++) await page.click('#hint');
  await page.click('[data-s="0"]');
  await page.waitForFunction(() => /[1-9]\.\d \/ \d+/.test(document.getElementById('b').textContent), null, { timeout: 15000 }).then(() => ok(true, 'the timer counts by itself'), () => ok(false, 'the timer does not count'));
  await page.click('#test');
  await page.waitForFunction(() => /pass/.test(document.getElementById('msg').textContent), null, { timeout: 20000 });
  ok(await page.isVisible('#trace svg'), await page.innerText('#name') + ': ' + await page.innerText('#msg'));
  await page.click('#copy');
  await page.waitForTimeout(300);
  const copied = await app.evaluate(({ clipboard }) => clipboard.readText());
  ok(/^VAR/.test(copied) && /TON_1\(IN := /.test(copied), 'the CODESYS code is on the clipboard');
  await page.click('[data-job=lamp]');
  await page.click('#keys [data-t=AND]');
  await page.keyboard.press('Control+z');
  ok(await page.locator('.gate').count() === 0, 'Ctrl+Z takes the gate off again');
  ok(await page.evaluate(() => document.fonts.check("700 16px Barlow") && document.fonts.check("40px 'Bebas Neue'") && [...document.fonts].filter(f => f.status === 'loaded').length >= 5), 'its own fonts are in use');
  if (picture) { await page.click('[data-job=close]'); await page.waitForTimeout(300); await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: picture }); }
  ok(!errors.length, 'no errors on the page ' + errors.join(' | '));
  ok(!outside.length, 'nothing asked from the internet ' + outside.join(' '));
  await app.close();

  ({ app, page, errors, outside } = await open());
  ok(/2 with help/.test(await page.innerText('#tally')), 'after a restart: ' + await page.innerText('#tally'));
  ok(!errors.length && !outside.length, 'second start is clean too');
  await app.close();
  fs.rmSync(data, { recursive: true, force: true });
  console.log(bad ? bad + ' wrong' : 'all good');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
