#!/usr/bin/env node
/**
 * Turns the raw pictures captured from the real extension (release/store/raw,
 * made by `npx playwright test -c playwright.store.config.ts`) into the Chrome
 * Web Store images: five 1280x800 screenshots, the 440x280 small tile and the
 * 1400x560 marquee. Output is JPEG (opaque, 24-bit), as the store asks.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const raw = path.resolve('release/store/raw');
const out = path.resolve('release/store');
mkdirSync(out, { recursive: true });
const img = (name) => `data:image/png;base64,${readFileSync(path.join(raw, `${name}.png`)).toString('base64')}`;
const logo = `data:image/png;base64,${readFileSync('src/assets/logo.png').toString('base64')}`;

const SERIF = `'Iowan Old Style','Palatino Linotype',Palatino,'Book Antiqua',Georgia,serif`;
const base = `
  *{box-sizing:border-box;margin:0}
  body{background:linear-gradient(165deg,#f8f3ea,#f1eadc);font-family:-apple-system,BlinkMacSystemFont,'Inter','Segoe UI',sans-serif;color:#191918;overflow:hidden;position:relative}
  .blob{position:absolute;border-radius:50%;filter:blur(2px)}
  h1{font-family:${SERIF};font-weight:500;letter-spacing:-.02em;line-height:1.04}
  .eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:15px;font-weight:600;color:#0075de;background:#e6f0fb;border-radius:999px;padding:7px 14px}
  .eyebrow i{width:8px;height:8px;border-radius:50%;background:#0075de}
  .frame{position:absolute;background:#fff;border:1px solid rgba(25,25,24,.1);border-radius:18px;overflow:hidden;box-shadow:inset 0 2px 1px rgba(255,255,255,.8),0 2px 4px rgba(70,45,10,.06),0 18px 40px rgba(70,45,10,.14),0 48px 90px rgba(70,45,10,.16)}
  .frame img{display:block;width:100%}
  .pill{position:absolute;background:#fff;border:1px solid rgba(25,25,24,.1);border-radius:999px;padding:10px 18px;font-weight:600;font-size:17px;box-shadow:inset 0 2px 1px rgba(255,255,255,.9),inset 0 -3px 2px rgba(70,45,10,.1),0 12px 24px rgba(70,45,10,.16);display:flex;align-items:center;gap:8px}
`;

/** A frame showing only part (x,y,w,h in page pixels) of a raw picture, scaled by k. */
const crop = (name, [x, y, w, h], k, pos) => `<div class="frame" style="${pos};width:${w * k}px;height:${h * k}px;background:url(${img(name)}) no-repeat;background-size:${1280 * k}px auto;background-position:${-x * k}px ${-y * k}px"></div>`;

const shot = ({ file, eyebrow, title, sub, image, frame, accent, pill, extra }) => `<!doctype html><meta charset="utf-8"><style>${base}
  .copy{position:absolute;left:72px;top:${file === '1-popup' ? 160 : 64}px;width:${file === '1-popup' ? 460 : 640}px}
  h1{font-size:62px;margin:20px 0 16px}
  p{font-size:23px;line-height:1.4;color:#5d5b54;max-width:560px}
</style><body style="width:1280px;height:800px">
  <div class="blob" style="width:520px;height:520px;right:-140px;top:-170px;background:${accent[0]};opacity:.55"></div>
  <div class="blob" style="width:380px;height:380px;left:-120px;bottom:-150px;background:${accent[1]};opacity:.5"></div>
  <div class="copy"><span class="eyebrow"><i></i>${eyebrow}</span><h1>${title}</h1><p>${sub}</p></div>
  ${frame.startsWith('crop:') ? '' : `<div class="frame" style="${frame}"><img src="${img(image)}"></div>`}
  ${extra ?? ''}
  ${pill ? `<div class="pill" style="${pill.style}">${pill.html}</div>` : ''}
</body>`;

/** A whole popup picture as a rounded card. */
const popupCard = (name, pos) => `<div class="frame" style="${pos};width:330px;border-radius:30px"><img src="${img(name)}"></div>`;

const shots = [
  { file: '1-popup', eyebrow: 'Your job search at a glance', title: 'Fill, track and<br>never miss an<br>interview.', sub: 'One click fills the form. Fillie keeps count of every application and shows what is coming up next.', image: 'popup-light', frame: 'crop:', accent: ['#ffe3a3', '#d9f0e1'], extra: popupCard('popup-light', 'left:566px;top:64px;transform:rotate(-2deg)') + popupCard('popup-dark', 'left:892px;top:140px;transform:rotate(3deg)') },
  { file: '2-fill', eyebrow: 'One click', title: 'Fill the whole<br>form in a second.', sub: 'Fillie answers from your profile. You read it, then you press submit. It never does that for you.', image: 'fill', frame: 'crop:', extra: crop('fill', [262, 30, 600, 600], 0.95, 'left:72px;top:360px') + crop('fill', [885, 185, 395, 600], 1.12, 'left:700px;top:250px'), accent: ['#ffe3a3', '#cfe5fb'], pill: { style: 'left:520px;top:330px', html: '<span style="color:#1a8b4d">●</span> 14 answers filled' } },
  { file: '3-heart', eyebrow: 'Interview prep', title: 'Love an answer?<br>Heart it.', sub: 'Tap the heart on any question and Fillie keeps it with that application, ready to read before the call.', image: 'heart', frame: 'crop:', extra: crop('heart', [262, 30, 600, 600], 0.95, 'left:72px;top:360px') + crop('heart', [885, 185, 395, 600], 1.12, 'left:700px;top:250px'), accent: ['#ffd1c7', '#ffe3a3'], pill: { style: 'left:500px;top:330px', html: '<span style="color:#f5492c">♥</span> Saved for your interview' } },
  { file: '4-database', eyebrow: 'Track everything', title: 'Every application,<br>one calm place.', sub: 'Status, rating, notes and pay are filled in for you. Fillie reminds you before each interview.', image: 'database', frame: 'left:340px;top:318px;width:1000px;', accent: ['#cfe5fb', '#d9f0e1'], pill: { style: 'left:96px;top:520px', html: '🔔 Interview in 2 days' } },
  { file: '5-prep', eyebrow: 'Interview prep', title: 'Walk in with<br>your answers ready.', sub: 'Open Interview prep on any application and read the exact answers you saved, one tap at a time.', image: 'prep', frame: 'left:360px;top:318px;width:1000px;', accent: ['#ffd1c7', '#cfe5fb'], pill: { style: 'left:96px;top:520px', html: '<span style="color:#f5492c">♥</span> 4 saved answers' } },
];

const tile = (w, h, big) => `<!doctype html><meta charset="utf-8"><style>${base}
  .frame img{display:block;width:100%}
  .wrap{position:absolute;inset:0;display:flex;align-items:center;gap:${big ? 56 : 18}px;padding:0 ${big ? 90 : 26}px}
  .mark{width:${big ? 170 : 74}px;height:${big ? 170 : 74}px;border-radius:${big ? 40 : 18}px;background:#fff;border:1px solid rgba(25,25,24,.1);box-shadow:0 12px 30px rgba(25,25,24,.14);display:grid;place-items:center;flex:none}
  .mark img{width:78%}
  h1{font-size:${big ? 76 : 33}px;margin-bottom:${big ? 14 : 7}px}
  p{font-size:${big ? 28 : 14.5}px;line-height:1.35;color:#5d5b54}
  .heart{color:#f5492c}
</style><body style="width:${w}px;height:${h}px">
  <div class="blob" style="width:${big ? 480 : 200}px;height:${big ? 480 : 200}px;right:${big ? -100 : -60}px;top:${big ? -160 : -70}px;background:#ffe3a3;opacity:.6"></div>
  <div class="blob" style="width:${big ? 360 : 150}px;height:${big ? 360 : 150}px;right:${big ? 200 : 60}px;bottom:${big ? -190 : -80}px;background:#ffd1c7;opacity:.55"></div>
  <div class="wrap"><div class="mark"><img src="${logo}"></div><div><h1>Fillie</h1><p>${big ? 'Fills job forms from your profile.<br>Tracks every application. <span class="heart">♥</span> Interview prep.' : 'Fills job forms for you.<br>You press submit.'}</p></div></div>
  ${big ? popupCard('popup-light', 'left:800px;top:44px;transform:rotate(-4deg)') + popupCard('popup-dark', 'left:1072px;top:96px;transform:rotate(4deg)') : ''}
</body>`;

const browser = await chromium.launch();
const render = async (html, w, h, file) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(out, file), type: 'jpeg', quality: 95 });
  await page.close();
  console.log('wrote', file);
};
for (const s of shots) await render(shot(s), 1280, 800, `${s.file}.jpg`);
await render(tile(440, 280, false), 440, 280, 'small-tile-440x280.jpg');
await render(tile(1400, 560, true), 1400, 560, 'marquee-1400x560.jpg');
await browser.close();
