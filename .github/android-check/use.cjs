const { _android } = require('playwright'); const fs = require('fs'); const { execSync } = require('child_process');
const P = 'app.fitnes.journal', out = '/tmp/out/'; fs.mkdirSync(out, { recursive: true });
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
const sh = (c) => { try { return execSync(`adb shell ${JSON.stringify(c)}`, { encoding: 'utf8', timeout: 60000 }).trim(); } catch (e) { return 'ERR ' + (e.stdout || '') + (e.stderr || ''); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (n) => { try { execSync(`adb exec-out screencap -p > ${out}${n}.png`, { timeout: 30000 }); execSync(`python3 -c "from PIL import Image; Image.open('${out}${n}.png').convert('RGB').resize((540,1200)).save('${out}${n}.jpg',quality=72)" && rm ${out}${n}.png`); } catch {} };
const dump = () => { sh('uiautomator dump /sdcard/u.xml'); return sh('cat /sdcard/u.xml'); };
const tapText = (re) => { const x = dump(); for (const m of x.matchAll(/<node [^>]*>/g)) { const t = /text="([^"]*)"/.exec(m[0])[1], d = /content-desc="([^"]*)"/.exec(m[0])[1]; if (re.test(t) || re.test(d)) { const b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(m[0]); sh(`input tap ${(+b[1] + +b[3]) >> 1} ${(+b[2] + +b[4]) >> 1}`); return t || d; } } return null; };
/** A slow emulator takes its time to open a window or to write a file. */
const until = async (f, ms = 25000) => { for (const end = Date.now() + ms; ;) { const v = await f(); if (v || Date.now() > end) return v; await wait(1000); } };
const save = async () => { const t = await until(() => tapText(/^(SAVE|Save|Зберегти)$/)); console.log('save tapped', t); return t; };
const files = () => sh('ls -l /sdcard/Download/ /sdcard/Documents/');
/** The emulator's own home screen sometimes hangs, and its message lies over everything. */
const calm = () => { if (/isn.{1,6}t responding/.test(dump())) console.log('the emulator hung:', tapText(/^Wait$/)); };
/** One part failing, or waiting for something that never comes, must not hide what the others show. */
const PART_MS = 200000;
let gone = false;
const part = async (name, f) => { if (gone) return; console.log('--', name, new Date().toISOString().slice(11, 19)); try { calm(); await Promise.race([f(), wait(PART_MS).then(() => { throw new Error('took too long'); })]); } catch (e) { bad++; console.log('FAIL', name, e.message.split('\n')[0]); gone = /^ERR|offline|not found/.test(sh('echo here')); if (gone) console.log('the emulator is gone'); else shot('99-' + name.replace(/\W+/g, '-')); } };
const top = () => (/topResumedActivity=.*? u0 (\S+)/.exec(sh('dumpsys activity activities')) || [])[1];
(async () => {
  const [device] = await _android.devices(); console.log(device.model(), 'API', sh('getprop ro.build.version.sdk'));
  for (const p of ['android.permission.POST_NOTIFICATIONS']) sh(`pm grant ${P} ${p}`);
  const page = async () => { for (let i = 0; i < 20; i++) { const v = device.webViews().find((x) => x.pkg() === P); if (v) return v.page(); await wait(500); } throw new Error('no web view'); };
  sh(`am start -W -n ${P}/.MainActivity`); await wait(6000); shot('01-first');
  let pg = await page(); console.log(await pg.evaluate(() => [navigator.userAgent, innerWidth, innerHeight, devicePixelRatio].join(' | ')));
  const today = await pg.evaluate(() => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); });
  await pg.evaluate(async (today) => {
    const db = await new Promise((r) => { const q = indexedDB.open('fitnes'); q.onsuccess = () => r(q.result); });
    const tx = db.transaction(['days', 'settings'], 'readwrite'), n = new Date().toISOString();
    const steps = [5200, 8800, 4100, 7100, 6300, 9100, 3400];
    steps.forEach((s, i) => { const d = new Date(Date.parse(today) - (6 - i) * 864e5).toISOString().slice(0, 10); tx.objectStore('days').put({ date: d, updatedAt: n, steps: s, activeKcal: 310, activeMin: 48, weight: 98.4 - i / 10, feel: 4, energyAm: 3, energyPm: 3, dayType: 'normal', partnerHere: false }); });
    const cur = await new Promise((r) => { const q = tx.objectStore('settings').get('main'); q.onsuccess = () => r(q.result); });
    tx.objectStore('settings').put({ ...(cur || {}), key: 'main', updatedAt: n, remindersV: 3, healthLinked: true, reminders: { ...(cur?.reminders || {}), evening: { on: false, time: '23:20', until: '01:00', every: 5 } } });
    await new Promise((r) => { tx.oncomplete = r; }); localStorage.setItem('fitnes.yesterdayAsked', '2099-01-01');
  }, today);
  // Cold start: film the start screen and the mark's flight.
  const film = async (name, cmd) => { sh(`am force-stop ${P}`); await wait(1200); const rec = require('child_process').spawn('adb', ['shell', 'screenrecord --time-limit 14 --bit-rate 6000000 /sdcard/s.mp4']); await wait(1200); console.log(sh(cmd).replace(/\s+/g, ' ')); await new Promise((r) => rec.on('close', r)); await wait(800); execSync(`adb pull /sdcard/s.mp4 /tmp/s.mp4`); try { execSync(`ffmpeg -loglevel error -y -i /tmp/s.mp4 -vf "fps=15,mpdecimate=hi=1200:lo=400:frac=0.02,scale=216:-1,tile=10x4" -fps_mode vfr -frames:v 3 ${out}${name}-%d.jpg`); } catch (e) { console.log('ffmpeg', String(e).slice(0, 200)); } };
  await film('02-start', `am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${P}/.MainActivity`);
  shot('03-home'); pg = await page();
  ok('nothing left over the page', await pg.evaluate(() => !document.querySelector('.launch') && !document.documentElement.classList.contains('launching')));
  ok('mark visible', await pg.evaluate(() => getComputedStyle(document.querySelector('.hero-mark')).visibility === 'visible'));
  ok('the app stays in front', top()?.startsWith(P), top());
  // Settings → widget
  const info = () => pg.evaluate(() => window.Capacitor.nativePromise('FitnesWidget', 'info', {}));
  await part('widgets', async () => {
  await pg.evaluate(() => { location.hash = '#/settings/widget'; }); await wait(1200); shot('04-settings');
  console.log(JSON.stringify(await info()));
  const add = async (size) => { await pg.evaluate((s) => { const b = document.querySelectorAll('.wdg-list button')[s]; b.click(); setTimeout(() => b.click(), 900); }, size); await wait(3500); if (size === 1) shot('05-pin'); const t = tapText(/^(Add to home screen|Add automatically|Add|Додати)$/i); await wait(2500); console.log('pin', size, 'tapped', t); };
  for (const i of [4, 3, 1, 0]) await add(i);
  const placed = await info(); console.log(JSON.stringify(placed)); ok('widgets placed', Object.values(placed.placed).reduce((a, b) => a + b, 0) >= 2, JSON.stringify(placed.placed));
  sh('input keyevent HOME'); await wait(2500); shot('06-widgets'); sh('input swipe 900 1200 100 1200 200'); await wait(1500); shot('07-widgets2');
  });
  await part('background', async () => {
  for (const p of ['READ_STEPS', 'WRITE_STEPS']) console.log(p, sh(`pm grant ${P} android.permission.health.${p}`) || 'granted');
  console.log('perm known', sh('pm list permissions -g -f android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND | head -3; pm list permissions | grep BACKGROUND | grep -i health'));
  sh(`am start -n ${P}/.MainActivity`); await wait(3000); pg = await page(); shot('08-back');
  // As a person does it: the switch in the settings, then Android's own windows.
  const state = () => pg.evaluate(() => window.Capacitor.nativePromise('FitnesWidget', 'info', {})).then((r) => r.background);
  const supported = (await state()).supported;
  if (!supported) { ok('unsupported: said so', await pg.evaluate(() => !document.querySelector('.seg') && /Android 14/.test(document.querySelector('main').innerText))); return; }
  const seen = () => pg.evaluate(() => { const s = [...document.querySelectorAll('.seg [role=radio]')].map((x) => x.getAttribute('aria-checked')).join(); document.querySelector('.seg')?.scrollIntoView({ block: 'center' }); return s; });
  await pg.evaluate(() => document.querySelector('.seg [role=radio]').click()); await wait(3500); shot('09-bg-ask');
  console.log('window', tapText(/^Get started$/)); await wait(3000); shot('09-bg-ask2'); console.log('window', tapText(/^(Allow|Allow all|Дозволити)$/)); await wait(3500); shot('09-bg-ask3');
  if (top()?.startsWith(P)) console.log('back in the app'); else { sh('input keyevent BACK'); await wait(1500); }
  if (!(await state()).on) { console.log('not through the window; grant', sh(`pm grant ${P} android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND`)); sh(`am start -n ${P}/.MainActivity`); await wait(3000); pg = await page(); await pg.evaluate(() => document.querySelector('.seg [role=radio]')?.click()); await wait(2500); }
  ok('background on', (await state()).on, JSON.stringify(await state())); ok('the switch shows it', await seen() === 'true,false', await seen()); await wait(500); shot('10-bg');
  const w = await pg.evaluate(async () => { const e = new Date(), s = new Date(e - 9 * 60000), H = (m, a) => window.Capacitor.nativePromise('Health', m, a); try { await H('saveSample', { dataType: 'steps', value: 5555, startDate: s.toISOString(), endDate: e.toISOString() }); return JSON.stringify(await H('readSamples', { dataType: 'steps', startDate: new Date(e - 36e5).toISOString(), endDate: new Date().toISOString(), limit: 5 })); } catch (x) { return 'ERR ' + x.message; } }); console.log('steps written', w);
  sh('input keyevent HOME'); await wait(6000); console.log('job', sh(`cmd jobscheduler run -f ${P} 61`)); await wait(9000); console.log(sh('logcat -d | grep -E "Fitnes *:|HealthConnect" | tail -12'));
  console.log('steps prefs', sh(`run-as ${P} cat shared_prefs/fitnes_steps.xml`).replace(/\s+/g, ' ')); ok('read without the app', /5555|5[\s ,]?555/.test(sh(`run-as ${P} cat shared_prefs/fitnes_steps.xml`)));
  shot('11-after-job'); console.log(sh(`dumpsys jobscheduler ${P} | grep -E "JOB #|Periodic|PERSISTED|PERIODIC" | head -8`)); console.log(sh(`dumpsys alarm | grep -A3 WIDGET_TICK | head -8`));
  });
  // Everything up to date with no app open: the watch, the widget and the table (its script is a stand-in on this computer).
  await part('whole round', async () => {
  const sent = []; const server = require('http').createServer((q, r) => { let b = ''; q.on('data', (x) => { b += x; }); q.on('end', () => { if (q.method === 'POST') sent.push(b); r.writeHead(200, { 'access-control-allow-origin': '*', 'content-type': 'application/json' }); r.end('{"ok":true}'); }); }).listen(4199);
  execSync('adb reverse tcp:4199 tcp:4199');
  for (const p of ['READ_RESTING_HEART_RATE', 'WRITE_RESTING_HEART_RATE']) console.log(p, sh(`pm grant ${P} android.permission.health.${p}`) || 'granted');
  sh(`am start -n ${P}/.MainActivity`); await wait(3000); pg = await page();
  const b0 = (await info()).background; if (!b0.supported) { console.log('this Android has no background reading'); return; }
  console.log('pulse written', await pg.evaluate(async () => { const at = new Date(Date.now() - 60000).toISOString(); try { await window.Capacitor.nativePromise('Health', 'saveSample', { dataType: 'restingHeartRate', value: 57, startDate: at, endDate: at }); return 'yes'; } catch (x) { return 'ERR ' + x.message; } }));
  await pg.evaluate(async () => { const db = await new Promise((r) => { const q = indexedDB.open('fitnes'); q.onsuccess = () => r(q.result); }); const tx = db.transaction('meta', 'readwrite'); tx.objectStore('meta').put({ key: 'health', value: { on: true } }); tx.objectStore('meta').put({ key: 'sheets', value: { url: 'http://localhost:4199/exec', updatedAt: new Date().toISOString() } }); await new Promise((r) => { tx.oncomplete = r; }); db.close(); });
  const runs = () => { const m = /name="runs">([^<]*)</.exec(sh(`run-as ${P} cat shared_prefs/fitnes_refresh.xml`)); return m ? JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')) : []; };
  const shown = () => { const m = /name="json">([^<]*)</.exec(sh(`run-as ${P} cat shared_prefs/fitnes_widget.xml`)); return m ? JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')) : {}; };
  sh('input keyevent HOME'); await wait(4000); sh(`am kill ${P}`); await wait(1500); console.log('processes left', sh(`pidof ${P}`) || 'none');
  const n0 = runs().length, before = shown(); console.log('runs so far', JSON.stringify(runs())); console.log('job', sh(`cmd jobscheduler run -f ${P} 63`));
  const r = await until(() => runs().find((x) => x.how === 'auto'), 60000); console.log('the round', JSON.stringify(r)); ok('a whole round without the app', r && r.page === 'ok' && r.health === 'ok' && r.table === 'ok', JSON.stringify(r));
  ok('nothing opened on the screen', !top()?.startsWith(P), top()); const after = shown(); console.log('widget', JSON.stringify([before.main?.v, before.at, after.main?.v, after.at])); ok('the widget is newer', after.at > (before.at || 0));
  ok('the table got the pulse', sent.some((x) => /57/.test(x) && x.length > 500), `${sent.length} ${sent.map((x) => x.length)}`); shot('11-round');
  // A touch on the widget's time.
  let t = null; for (let i = 0; i < 4 && !t; i++) { if (i) { sh('input swipe 100 1200 900 1200 200'); await wait(1500); } t = tapText(/^(станом на|as of)/i); } if (!t) console.log('on the home screen', [...dump().matchAll(/text="([^"]+)"/g)].map((x) => x[1]).join(' | ')); await wait(700); shot('11-touched'); console.log('touched', t); const w = await until(() => runs().find((x) => x.how === 'widget'), 60000); ok('a touch on the time brings everything', w && w.page === 'ok', JSON.stringify(w)); await wait(1500); shot('11-after-touch'); console.log('now', dump().match(/text="(станом на|as of|оновлюю)[^"]*"/g)?.join());
  // Back in the app: the day has it all, and the settings tell about it.
  sh(`am start -n ${P}/.MainActivity`); await wait(5000); pg = await page(); const day = await pg.evaluate(async (d) => { const db = await new Promise((r) => { const q = indexedDB.open('fitnes'); q.onsuccess = () => r(q.result); }); return new Promise((r) => { const q = db.transaction('days').objectStore('days').get(d); q.onsuccess = () => { db.close(); r(q.result); }; }); }, today); ok('the day has the pulse and the steps, the same as on the widget', day.restingHr === 57 && day.steps === 5555 && after.main?.v === 5555, JSON.stringify(day).slice(0, 300));
  await pg.evaluate(() => { location.hash = '#/settings/widget'; }); await wait(1500); await pg.evaluate(() => { const d = document.querySelector('.wdg-runs')?.closest('details'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); } }); await wait(500); shot('11-runs'); console.log(await pg.evaluate(() => [...document.querySelectorAll('.wdg-runs li')].map((x) => x.innerText.replace(/\s+/g, ' ')).join(' / ')));
  console.log(sh(`dumpsys jobscheduler ${P} | grep -E "JOB #|Periodic|Required constraints|Standby bucket" | head -12`)); console.log(sh('logcat -d | grep -E "Fitnes *:" | tail -12')); server.close();
  });
  await part('quick actions', async () => {
  console.log('shortcuts', sh(`cmd shortcut get-shortcuts --flags 2 ${P}`).split('\n').filter((l) => /id=|shortLabel/.test(l)).join(' ').slice(0, 600));
  for (const id of ['weight', 'diary', 'evening']) { sh(`am start -W -a android.intent.action.VIEW -d app.fitnes.journal://${id} -n ${P}/.MainActivity`); await wait(4500); pg = await page(); shot('12-' + id); console.log(id, await pg.evaluate(() => location.hash + ' y=' + scrollY + ' ' + (document.activeElement?.tagName))); }
  await film('13-cold-evening', `am start -W -a android.intent.action.VIEW -d app.fitnes.journal://evening -n ${P}/.MainActivity`); pg = await page(); console.log('cold evening', await pg.evaluate(() => location.hash + ' y=' + scrollY)); shot('14-cold-evening');
  });
  await part('files', async () => {
  await pg.evaluate(() => { location.hash = '#/reports'; }); await wait(1500);
  const click = (re) => pg.evaluate((r) => { const b = [...document.querySelectorAll('button')].find((x) => new RegExp(r).test(x.textContent)); b?.scrollIntoView(); b?.click(); return !!b; }, re);
  console.log('csv', await click('CSV')); await wait(3000); shot('15-save'); await save(); ok('file saved', await until(() => /fitnes-.*\.csv/.test(files()))); console.log(files()); await wait(1500); pg = await page();
  // A long backup: more than Android lets an app keep while another window is open
  await pg.evaluate(() => { window.big = null; window.Capacitor.nativePromise('FitnesShell', 'saveFile', { name: 'big.json', mime: 'application/json', data: btoa('x'.repeat(3e6)) }).then((r) => { window.big = r; }, (e) => { window.big = 'ERR ' + e.message; }); }); await wait(2500); await save(); const whole = await until(() => / 3000000 .*big\.json/.test(files())); await wait(1500); pg = await page();
  ok('large file saved whole', whole, JSON.stringify(await pg.evaluate(() => window.big))); ok('nothing left behind', await until(() => /No such file/.test(sh(`run-as ${P} ls cache/to-save 2>&1`))));
  console.log('print', await click('Друк|PDF|Print')); await wait(5000); shot('16-print'); sh('input keyevent BACK'); await wait(1000);
  });
  await part('another look', async () => {
  sh(`am start -n ${P}/.MainActivity`); await wait(1500); pg = await page(); await pg.evaluate(() => { location.hash = '#/settings/look'; }); await wait(1000);
  await pg.evaluate(() => { document.querySelectorAll('.scene-opt')[3].click(); [...document.querySelectorAll('.seg [role=radio]')][1].click(); }); await wait(5000); shot('17-look'); await pg.evaluate(() => { location.hash = '#/'; }); await wait(500);
  await film('18-start-dark', `am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${P}/.MainActivity`); shot('19-home-dark');
  });
  await part('no page', async () => {
  execSync('adb reverse --remove-all'); sh(`pm clear ${P}`); sh(`pm grant ${P} android.permission.POST_NOTIFICATIONS`); await film('20-no-net', `am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${P}/.MainActivity`); shot('21-no-net');
  sh('input keyevent HOME'); await wait(800); sh('input swipe 540 1900 540 600 300'); await wait(2000); shot('22-drawer');
  });
  console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('SCRIPT ERROR', e.stack); try { shot('99-error'); } catch {} process.exit(1); });
