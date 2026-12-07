import {PNG} from 'pngjs';
import {PhoneEditor} from '../pages/phone-editor';
import {findStripInPicture} from '../support/strip-pictures';
import {registryItemNumbers} from '@/lib/strip';
import registry from '../../image-registry.lock.json';
import {rankingState} from '../support/links';
import {test} from '../support/test';

const RANKED = rankingState('image-overwatch', {S: ['Winston', 'Mauga'], A: ['D.Va'], C: ['Zarya']}, 'Tanks');
const ITEM_NUMBERS = registryItemNumbers(registry);
const LOADS = 40;
const MARGIN = 40;

const crop = (png: PNG, top: number, height: number): string => {
  const y = Math.max(0, Math.round(top));
  const h = Math.min(png.height - y, Math.round(height));
  const out = new PNG({width: png.width, height: h});
  PNG.bitblt(png, out, 0, y, png.width, h, 0, 0);
  return PNG.sync.write(out).toString('base64');
};

const print = (tag: string, text: string) => {
  for (let start = 0; start < text.length; start += 4000) console.log(`${tag} ${start / 4000} ${text.slice(start, start + 4000)}`);
  console.log(`${tag} end`);
};

test.describe('zz strip evidence', () => {
  test.use({viewport: {width: 390, height: 844}, deviceScaleFactor: 3, tips: false});

  test('writes the strip pixels into the log when the reader returns damaged in WebKit', {tag: '@mobile'}, async ({page, browserName}, testInfo) => {
    test.skip(browserName !== 'webkit', 'The strip reading fails only in WebKit.');
    test.setTimeout(900_000);
    const phone = new PhoneEditor(page);
    let goodShown = false;
    for (let load = 0; load < LOADS; load++) {
      await phone.goto('/rank/overwatch/tank', RANKED);
      let picture = await page.screenshot();
      let reading = findStripInPicture(picture, ITEM_NUMBERS);
      const first = reading.ok ? 'ok' : reading.code;
      const until = Date.now() + 10_000;
      let attempts = 1;
      while (!reading.ok && Date.now() < until) {
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        picture = await page.screenshot();
        reading = findStripInPicture(picture, ITEM_NUMBERS);
        attempts++;
      }
      const facts = await page.evaluate(() => {
        const rows = document.querySelector('[role="group"][aria-label="Rows"]')?.getBoundingClientRect();
        const svgs = [...document.querySelectorAll('[data-phone-editor] svg')].filter(svg => svg.getBoundingClientRect().width > 300);
        return {
          ratio: window.devicePixelRatio,
          inner: [window.innerWidth, window.innerHeight],
          rows: rows ? [rows.left, rows.top, rows.width, rows.height] : null,
          svgs: svgs.map(svg => {
            const box = svg.getBoundingClientRect();
            return {box: [box.left, box.top, box.width, box.height], viewBox: svg.getAttribute('viewBox'), width: svg.getAttribute('width'), height: svg.getAttribute('height'), style: svg.getAttribute('style'), parent: (svg.parentElement as HTMLElement | null)?.getBoundingClientRect().toJSON()};
          }),
        };
      });
      const tag = `STRIP-${testInfo.project.name}-${load}-${reading.ok ? 'ok' : reading.code}-first-${first}-attempts-${attempts}`;
      console.log(`${tag} facts ${JSON.stringify(facts)}`);
      if (reading.ok && goodShown) continue;
      if (reading.ok) goodShown = true;
      if (!facts.rows) continue;
      const png = PNG.sync.read(picture);
      const [, top, , height] = facts.rows;
      print(`${tag} top`, crop(png, (top - MARGIN) * 3, MARGIN * 2 * 3));
      print(`${tag} bottom`, crop(png, (top + height - MARGIN) * 3, MARGIN * 2 * 3));
    }
  });
});
