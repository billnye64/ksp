import pw from '/opt/appjet/browser/node_modules/playwright/index.js';
const { chromium } = pw;

const URL = process.env.APP_URL || 'https://y93jmdifow.dev.ap-jt.com';
let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) failures += 1; };

const settings = {
  mode: 'sandbox', graphicsQuality: 'low', audio: false, volume: 0, crowdDensity: 'low',
  funds: 125000, science: 8, reputation: 12, researched: ['basicRocketry'], completedMissions: [],
  flag: { name: 'Kerbal Space Program', color1: '#8fe36b', color2: '#0a1114', emblem: 'K' },
  warp: 1, autoStage: true, sound: false,
};

const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((s) => {
  localStorage.setItem('ksc.v1.settings', JSON.stringify(s));
  localStorage.setItem('ksc.v1.tutorial', JSON.stringify({ dismissed: true, step: 99, done: true }));
}, settings);

const text = () => page.evaluate(() => document.body.innerText);
const clickText = (needle, selector = 'button') => page.evaluate(([n, s]) => {
  const el = [...document.querySelectorAll(s)].find((b) => (b.textContent || '').trim().toLowerCase().includes(n.toLowerCase()));
  if (!el) return false;
  el.click();
  return true;
}, [needle, selector]);
const waitText = async (re, ms = 45000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (re.test(await text())) return true;
    await page.waitForTimeout(400);
  }
  return false;
};

await page.goto(URL, { waitUntil: 'domcontentloaded' });
check(await waitText(/START GAME/, 20000), 'menu renders on load');
let body = await text();
check(/SIGN IN/.test(body) && /CREATE ACCOUNT/.test(body) && /CONTINUE AS GUEST/.test(body), 'account bar: Sign In / Create Account / Continue as Guest');

check(await clickText('Start Game'), 'Start Game clicked');
check(await waitText(/SANDBOX[\s\S]*SCIENCE[\s\S]*CAREER/, 8000), 'mode selector: Sandbox / Science / Career');
check(await page.evaluate(() => { const b = document.querySelector('button.mn-mode'); if (!b) return false; b.click(); return true; }), 'Sandbox selected');
check(await waitText(/KERBAL SPACE CENTER/, 60000), 'Space Center loads');
await page.waitForTimeout(1500);
check(await page.evaluate(() => { const c = document.querySelector('canvas'); if (!c) return false; const r = c.getBoundingClientRect(); return r.width > innerWidth * 0.9 && r.height > innerHeight * 0.85; }), '3D canvas fills the viewport');

check(await clickText('TRACKING'), 'Tracking facility selected');
await page.waitForTimeout(1200);
check(await clickText('Enter facility'), 'Enter facility clicked');
check(await waitText(/vessel registry/i, 20000), 'vessel registry visible');
check(await clickText('Launch'), 'Launch clicked');
check(await waitText(/Ignition|Liftoff|FLYING|PRELAUNCH/i, 30000), 'flight screen active');
await page.waitForTimeout(1500);

await page.keyboard.press('m');
await page.waitForTimeout(1500);
body = await text();
check(body.includes('ORBITAL MAP'), 'M opens Map View');
check(body.includes('BACK TO FLIGHT') && /\bM\b/.test(body), 'Back to Flight (M) control');
check(/MUN TRANSFER GUIDANCE/i.test(body), 'Mun transfer guidance panel');
check(/SOI INTERSECT/.test(body), 'SOI capture indicator');
check(body.includes('NAVBALL'), 'NavBall overlay');
await page.screenshot({ path: '/tmp/map-view.png' });

await page.selectOption('.map-target-select select', 'minmus');
await page.waitForTimeout(1000);
body = await text();
check(/MINMUS TRANSFER GUIDANCE/i.test(body), 'target switch to Minmus updates guidance');
check(/Target Minmus/i.test(body), 'navball retargets to Minmus');
await page.selectOption('.map-target-select select', 'mun');
await page.waitForTimeout(500);

await page.keyboard.press('m');
await page.waitForTimeout(1200);
body = await text();
check(!body.includes('ORBITAL MAP'), 'M returns to flight view');
check(/Ignition|Liftoff|FLYING|PRELAUNCH/i.test(body), 'vessel still flying after map');
await page.screenshot({ path: '/tmp/flight-view.png' });

check(errors.length === 0, `no page errors${errors.length ? `: ${errors.slice(0, 2).join(' | ')}` : ''}`);
await browser.close();
console.log(failures === 0 ? 'MAP VIEW OK' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
