import pw from '/opt/appjet/browser/node_modules/playwright/index.js';
const { chromium } = pw;

const URL = process.env.APP_URL || 'https://y93jmdifow.dev.ap-jt.com';
let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

const text = () => page.evaluate(() => document.body.innerText);
const clickText = (needle, selector = 'button') => page.evaluate(([n, s]) => {
  const el = [...document.querySelectorAll(s)].find((b) => (b.textContent || '').trim().toLowerCase().includes(n.toLowerCase()));
  if (!el) return false;
  el.click();
  return true;
}, [needle, selector]);

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3500);
let body = await text();
check(body.includes('KERBAL') && body.includes('START GAME'), 'menu renders on load');
check(/SIGN IN/.test(body) && /CREATE ACCOUNT/.test(body) && /CONTINUE AS GUEST/.test(body), 'account bar: Sign In / Create Account / Continue as Guest');

check(await clickText('Start Game'), 'Start Game clicked');
await page.waitForTimeout(700);
body = await text();
check(body.includes('SANDBOX') && body.includes('SCIENCE') && body.includes('CAREER'), 'mode selector: Sandbox / Science / Career');

check(await page.evaluate(() => { const b = document.querySelector('button.mn-mode'); if (!b) return false; b.click(); return true; }), 'Sandbox selected');
await page.waitForSelector('canvas', { timeout: 25000 });
await page.waitForTimeout(2500);
body = await text();
check(body.includes('KERBAL SPACE CENTER'), 'Space Center loaded');
check(await page.evaluate(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return r.width > innerWidth * 0.9 && r.height > innerHeight * 0.85; }), '3D canvas fills the viewport');

check(await clickText('TRACKING'), 'Tracking facility selected');
await page.waitForTimeout(1200);
check(await clickText('Enter facility'), 'Enter facility clicked');
await page.waitForTimeout(2000);
body = await text();
check(/vessel registry/i.test(body), 'vessel registry visible');
check(await clickText('Launch'), 'Launch clicked');
await page.waitForTimeout(4500);
body = await text();
check(/Ignition|liftoff|FLYING|PRELAUNCH/i.test(body), 'flight screen active');

await page.keyboard.press('m');
await page.waitForTimeout(1500);
body = await text();
check(body.includes('ORBITAL MAP'), 'M opens Map View');
check(body.includes('Back to Flight'), 'Back to Flight (M) control');
check(/MUN TRANSFER GUIDANCE/i.test(body), 'Mun transfer guidance panel');
check(/SOI INTERSECTION/.test(body), 'SOI capture indicator');
check(body.includes('NAVBALL'), 'NavBall overlay');
await page.screenshot({ path: '/tmp/map-view.png' });

await page.selectOption('.map-target-select select', 'minmus');
await page.waitForTimeout(900);
body = await text();
check(/MINMUS TRANSFER GUIDANCE/i.test(body), 'target switch to Minmus updates guidance');
check(/Target Minmus/i.test(body), 'navball retargets to Minmus');
await page.selectOption('.map-target-select select', 'mun');
await page.waitForTimeout(600);

await page.keyboard.press('m');
await page.waitForTimeout(1200);
body = await text();
check(!body.includes('ORBITAL MAP'), 'M returns to flight view');
check(/Ignition|liftoff|FLYING|PRELAUNCH/i.test(body), 'vessel still flying after map');
await page.screenshot({ path: '/tmp/flight-view.png' });

check(errors.length === 0, `no page errors${errors.length ? `: ${errors.slice(0, 2).join(' | ')}` : ''}`);
await browser.close();
console.log(failures === 0 ? 'MAP VIEW OK' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
