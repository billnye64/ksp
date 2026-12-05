import { chromium } from '/opt/appjet/browser/node_modules/playwright/index.js';

const URL = process.env.APP_URL || 'https://y93jmdifow.dev.ap-jt.com';
const log = (ok, msg) => console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`);
let failures = 0;
const check = (ok, msg) => { log(ok, msg); if (!ok) failures += 1; };

const browser = await chromium.launch({
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

const text = () => page.evaluate(() => document.body.innerText);
const clickText = (needle, selector = 'button') =>
  page.evaluate(([n, s]) => {
    const el = [...document.querySelectorAll(s)].find((b) => (b.textContent || '').trim().toLowerCase().includes(n.toLowerCase()));
    if (!el) return false;
    el.click();
    return true;
  }, [needle, selector]);

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3500);
let body = await text();
check(body.includes('KERBAL') && body.includes('START GAME'), 'menu renders on load');
check(/SIGN IN/.test(body) && /CREATE ACCOUNT/.test(body) && /CONTINUE AS GUEST/.test(body), 'account bar offers Sign In / Create Account / Continue as Guest');

check(await clickText('Start Game'), 'Start Game clicked');
await page.waitForTimeout(700);
body = await text();
check(body.includes('SANDBOX') && body.includes('SCIENCE') && body.includes('CAREER'), 'mode selector shows Sandbox / Science / Career');

check(await page.evaluate(() => { const b = document.querySelector('button.mn-mode'); if (!b) return false; b.click(); return true; }), 'Sandbox selected');
await page.waitForSelector('canvas', { timeout: 20000 });
await page.waitForTimeout(2500);
body = await text();
check(body.includes('KERBAL SPACE CENTER'), 'Space Center loaded full screen');
check(await page.evaluate(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return r.width > innerWidth * 0.9 && r.height > innerHeight * 0.85; }), '3D canvas fills the viewport');

check(await clickText('TRACKING'), 'Tracking opened');
await page.waitForTimeout(1500);
body = await text();
check(/vessel registry/i.test(body), 'vessel registry lists launches');
check(await clickText('Launch'), 'Launch clicked from registry');
await page.waitForTimeout(4000);
body = await text();
check(/Ignition|liftoff|FLYING|PRELAUNCH/i.test(body), 'flight screen active after launch');

await page.keyboard.press('m');
await page.waitForTimeout(1200);
body = await text();
check(body.includes('ORBITAL MAP'), 'M key opens Map View');
check(body.includes('Back to Flight'), 'Back to Flight (M) button present');
check(/MUN TRANSFER GUIDANCE/i.test(body), 'Mun transfer guidance panel');
check(/SOI INTERSECTION|NO SOI INTERSECTION/.test(body), 'SOI capture indicator shown');
check(body.includes('NAVBALL'), 'NavBall overlay present');
await page.screenshot({ path: '/tmp/map-view.png' });

const t0 = await page.evaluate(() => (document.body.innerText.match(/T\+ ?([0-9:.]+)/) || [])[1] || null);
await page.waitForTimeout(1500);
check(await clickText('Mun'), 'Mun target selectable in map');
await page.waitForTimeout(500);

await page.keyboard.press('m');
await page.waitForTimeout(1000);
body = await text();
check(!body.includes('ORBITAL MAP'), 'M key returns to flight view');
check(/Ignition|liftoff|FLYING|PRELAUNCH/i.test(body), 'vessel still active after returning from map');
await page.screenshot({ path: '/tmp/flight-view.png' });

check(errors.length === 0, `no page errors${errors.length ? `: ${errors.slice(0, 2).join(' | ')}` : ''}`);
await browser.close();
console.log(failures === 0 ? 'MAP VIEW OK' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
