export type HapticKind = 'lift' | 'drop';

const VIBRATION_MS: Readonly<Record<HapticKind, number>> = {lift: 12, drop: 8};

function supportsSwitch(view: Window & typeof globalThis): boolean {
  return 'switch' in view.HTMLInputElement.prototype;
}

function tapSwitch(document: Document): void {
  const label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.style.display = 'none';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  label.append(input);
  document.body.append(label);
  label.click();
  label.remove();
}

export function haptic(kind: HapticKind, document: Document = globalThis.document): void {
  const view = document?.defaultView as (Window & typeof globalThis) | null | undefined;
  if (!view) return;
  const {navigator} = view;
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(VIBRATION_MS[kind]);
    return;
  }
  if (supportsSwitch(view)) tapSwitch(document);
}
