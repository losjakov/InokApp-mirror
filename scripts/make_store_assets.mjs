// make_store_assets.mjs - Google Play's hi-res icon (512x512, 32-bit PNG, full square: Play applies its own mask and shadow) and the
// feature graphic (1024x500, one per listing language) from its page store/graphics/feature-<lang>.html (A-302; the pictures of A-68 / A-139 stay in git, 4ed34cc9).
// The icon = the launcher's adaptive icon (the disc colour + the domes at 54/108 of the side) from the ONE brand source (brand.mjs), written as a 32-bit PNG WITH
// alpha, fully opaque (Google asks 32-bit; CD S282 measured the old one 24-bit). The feature graphic: 24-bit PNG without alpha (Play refuses alpha there).
// Output: store/graphics/.
//   node scripts/make_store_assets.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { ROOT, bgHex, domes, uri } from './brand.mjs';

const OUT = path.join(ROOT, 'store/graphics');
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage();
/** A PNG of colour type 6 (8-bit RGBA = «32-bit»), filter 0 on every row. */
function pngRGBA(w, h, px) {
  const chunk = (type, data) => { const t = Buffer.from(type, 'ascii'); const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc(h * (1 + 4 * w));
  for (let y = 0; y < h; y++) px.copy(raw, y * (1 + 4 * w) + 1, y * 4 * w, (y + 1) * 4 * w);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// a page shot = a 24-bit RGB PNG (the feature graphic: Play refuses alpha there)
const shot = async (file, w, h, html) => {
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(`<body style="margin:0;font-family:Roboto,'Segoe UI',system-ui,sans-serif">${html}</body>`);
  await p.waitForTimeout(80);
  await p.screenshot({ path: path.join(OUT, file) });
};
const art = Math.round(512 * 54 / 108), off = Math.round((512 - art) / 2);
// the icon: the page shot as before (the picture unchanged), its pixels read back on a canvas and written as a colour-type-6 PNG -
// Chromium's own encoder writes an opaque page as 24-bit RGB, Google asks 32-bit (A-68)
await shot('icon-512.png', 512, 512, `<div style="width:512px;height:512px;background:${bgHex};position:relative">
  <img src="${uri(domes)}" style="position:absolute;left:${off}px;top:${off}px;width:${art}px;height:${art}px"></div>`);
const rgb = 'data:image/png;base64,' + fs.readFileSync(path.join(OUT, 'icon-512.png')).toString('base64');
const rgba = await p.evaluate(async (src) => {
  const im = new Image(); im.src = src; await im.decode();
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  return Array.from(g.getImageData(0, 0, c.width, c.height).data);
}, rgb);
fs.writeFileSync(path.join(OUT, 'icon-512.png'), pngRGBA(512, 512, Buffer.from(rgba)));
// the feature graphic (A-302): the owner's variant, one self-contained page per language; what must be read stays >= 100 px from the left and right edges
// (Google Play's search shows only the middle 888 of 1024 px)
await p.setViewportSize({ width: 1024, height: 500 });
for (const lang of ['uk', 'ru', 'en']) {
  await p.setContent(fs.readFileSync(path.join(OUT, `feature-${lang}.html`), 'utf8'));
  await p.waitForTimeout(80);
  await p.screenshot({ path: path.join(OUT, `feature-${lang}.png`) });
}
await b.close();
console.log('store graphics:', fs.readdirSync(OUT).join(' '));
