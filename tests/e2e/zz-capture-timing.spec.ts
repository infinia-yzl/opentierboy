import {test, expect} from '../support/test';

const TANKS = '/rank/overwatch/tank';

for (const tips of [true, false]) {
  for (const border of ['starry', 'off']) {
    test.describe(`capture timing, tips ${tips ? 'on' : 'off'}, border ${border}`, () => {
      test.use({tips});
      test(`renders capture timings when tips are ${tips ? 'on' : 'off'} and the border is ${border}`, async ({tierList, page, browserName}) => {
        test.skip(browserName === 'firefox');
        test.setTimeout(180_000);
        await page.addInitScript((value) => {
          localStorage.setItem('otb-magic-border', value);
          const w = window as unknown as {__steps: string[]};
          w.__steps = [];
          let last = '';
          new MutationObserver(() => {
            const running = document.querySelector('[aria-label="Capture steps"] [aria-current="step"]')?.textContent ?? 'none';
            if (running !== last) {
              last = running;
              w.__steps.push(`${Math.round(performance.now())} ${running}`);
            }
          }).observe(document, {subtree: true, childList: true, attributes: true});
        }, border);
        const started = Date.now();
        await tierList.goto(TANKS);
        const opened = Date.now() - started;
        const captures: number[] = [];
        for (let i = 0; i < 2; i++) {
          const t = Date.now();
          await tierList.share.capturePreview();
          captures.push(Date.now() - t);
          await page.keyboard.press('Escape');
        }
        const steps = await page.evaluate(() => (window as unknown as {__steps: string[]}).__steps);
        expect(`TIMING ${browserName} tips=${tips} border=${border} open=${opened} captures=${JSON.stringify(captures)} steps=${JSON.stringify(steps)}`).toBe('');
      });
    });
  }
}
