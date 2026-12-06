import {describe, expect, it} from 'vitest';
import {haptic} from '@/lib/haptics';

interface FakeElement {
  readonly tag: string;
  readonly attributes: Record<string, string>;
  readonly style: Record<string, string>;
  readonly children: FakeElement[];
  type?: string;
  tabIndex?: number;
  setAttribute(name: string, value: string): void;
  append(child: FakeElement): void;
  click(): void;
  remove(): void;
}

function fakeDocument({vibrate, withSwitch}: {vibrate?: (pattern: number) => boolean; withSwitch: boolean}) {
  const clicks: FakeElement[] = [];
  const body: FakeElement[] = [];
  const element = (tag: string): FakeElement => {
    const made: FakeElement = {
      tag,
      attributes: {},
      style: {},
      children: [],
      setAttribute(name, value) {
        made.attributes[name] = value;
      },
      append(child) {
        made.children.push(child);
      },
      click() {
        clicks.push(made);
      },
      remove() {
        body.splice(body.indexOf(made), 1);
      },
    };
    return made;
  };
  const view = {
    navigator: vibrate ? {vibrate} : {},
    HTMLInputElement: {prototype: withSwitch ? {switch: false} : {}},
  };
  const document = {
    defaultView: view,
    createElement: element,
    body: {append: (child: FakeElement) => body.push(child)},
  };
  return {document: document as unknown as Document, clicks, body};
}

describe('haptic', () => {
  it('writes a 12 ms vibration for a lift and an 8 ms vibration for a drop when the browser can vibrate', () => {
    const patterns: number[] = [];
    const {document, clicks} = fakeDocument({vibrate: pattern => patterns.push(pattern) > 0, withSwitch: true});
    haptic('lift', document);
    haptic('drop', document);
    expect(patterns).toEqual([12, 8]);
    expect(clicks).toEqual([]);
  });

  it('writes one click on a hidden label around a switch, then removes it, when the browser has switches and no vibration', () => {
    const {document, clicks, body} = fakeDocument({withSwitch: true});
    haptic('lift', document);
    expect(clicks).toHaveLength(1);
    expect(clicks[0]).toMatchObject({tag: 'label', attributes: {'aria-hidden': 'true'}, style: {display: 'none'}});
    expect(clicks[0].children[0]).toMatchObject({tag: 'input', type: 'checkbox', attributes: {switch: ''}});
    expect(body).toEqual([]);
  });

  it('writes nothing when the browser has neither vibration nor switches', () => {
    const {document, clicks, body} = fakeDocument({withSwitch: false});
    haptic('drop', document);
    expect([clicks, body]).toEqual([[], []]);
  });
});
