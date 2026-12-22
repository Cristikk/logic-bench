// For an installed app: does the progress survive an update?
// node test/update.js "path/Logic bench.exe" solve    solves a job in the old version
// node test/update.js "path/Logic bench.exe" look     looks for it in the new one
const { _electron } = require('playwright');
const [, , exe, what] = process.argv;

(async () => {
  const app = await _electron.launch({ executablePath: exe, args: process.platform === 'linux' ? ['--no-sandbox'] : [] }), page = await app.firstWindow();
  await page.waitForSelector('#name:not(:empty)');
  if (what === 'solve') {
    await page.click('[data-job=close]');
    for (let i = 0; i < 4; i++) await page.click('#hint');
    await page.click('#test');
    await page.waitForFunction(() => /pass/.test(document.getElementById('msg').textContent), null, { timeout: 15000 });
  }
  const tally = await page.innerText('#tally'), version = await app.evaluate(({ app }) => app.getVersion());
  await app.close();
  console.log(version + ': ' + tally);
  process.exit(/1 with help/.test(tally) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
