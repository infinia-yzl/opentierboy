import {describe, expect, it} from 'vitest';
import {
  APPEARANCE_SCRIPT,
  COMPACT_TILES_CLASS,
  MAGIC_BORDER_CHOICES,
  MAGIC_BORDER_CLASSES,
  MAGIC_BORDER_STORAGE_KEY,
  magicBorderOf,
  modeOf,
  showsDark,
  TILE_SIZE_STORAGE_KEY,
} from '@/lib/appearance';

describe('modeOf', () => {
  it('returns light, dark or system when the theme is a retired theme or undefined', () => {
    expect(modeOf('ocean-light')).toBe('light');
    expect(modeOf('forest-dark')).toBe('dark');
    expect(modeOf(undefined)).toBe('system');
  });
});

describe('showsDark', () => {
  it('returns true when the theme is dark or a retired dark theme', () => {
    expect(showsDark('dark', 'dark')).toBe(true);
    // next-themes reports a retired theme under its old name.
    expect(showsDark('ocean-dark', 'ocean-dark')).toBe(true);
    expect(showsDark('forest-dark', 'forest-dark')).toBe(true);
  });

  it('returns false when the theme is light or a retired light theme', () => {
    expect(showsDark('light', 'light')).toBe(false);
    expect(showsDark('ocean-light', 'ocean-light')).toBe(false);
  });

  it('returns true only when the theme is system and resolvedTheme is dark', () => {
    expect(showsDark('system', 'dark')).toBe(true);
    expect(showsDark('system', 'light')).toBe(false);
    expect(showsDark(undefined, undefined)).toBe(false);
  });
});

/** Runs the head script against a fake page: its <html> and local storage. */
function runHeadScript({storage = {}}: {storage?: Record<string, string>}) {
  const classes = new Set<string>();
  const attributes = new Map<string, string>();
  const documentElement = {
    classList: {add: (name: string) => classes.add(name)},
    setAttribute: (name: string, value: string) => attributes.set(name, value),
  };
  const run = new Function('document', 'localStorage', APPEARANCE_SCRIPT);
  run({documentElement}, {getItem: (key: string) => storage[key] ?? null});
  return {classes: [...classes].sort(), attributes: Object.fromEntries(attributes)};
}

describe('APPEARANCE_SCRIPT', () => {
  it('writes the class tiles-compact when local storage says Compact', () => {
    expect(runHeadScript({storage: {[TILE_SIZE_STORAGE_KEY]: 'compact'}}).classes).toEqual([COMPACT_TILES_CLASS]);
    expect(runHeadScript({}).classes).toEqual([]);
  });

  // Owner decision, 2026-11-01: no address opens a Zen layout.
  it('writes no Zen class or attribute when the script runs, whatever the address', () => {
    expect(APPEARANCE_SCRIPT).not.toContain('location');
    expect(APPEARANCE_SCRIPT).not.toContain('zen');
    expect(runHeadScript({})).toEqual({classes: [], attributes: {}});
  });

  it.each(['screentone', 'speed', 'off'] as const)('writes the class magic-border-%s when local storage has that Magic Border choice', choice => {
    expect(runHeadScript({storage: {[MAGIC_BORDER_STORAGE_KEY]: choice}}).classes).toEqual([`magic-border-${choice}`]);
    expect(MAGIC_BORDER_CLASSES[choice]).toBe(`magic-border-${choice}`);
  });

  it.each(['starry', 'on', '', 'off magic-border-speed', '<b>'])('writes no class when local storage has the Magic Border value %j', value => {
    expect(runHeadScript({storage: {[MAGIC_BORDER_STORAGE_KEY]: value}}).classes).toEqual([]);
  });

  it('writes nothing and throws nothing when local storage throws', () => {
    const run = new Function('document', 'localStorage', APPEARANCE_SCRIPT);
    const throwing = {getItem: () => { throw new Error('denied'); }};
    expect(() => run({documentElement: {classList: {add: () => {}}, setAttribute: () => {}}}, throwing)).not.toThrow();
  });
});

describe('magicBorderOf', () => {
  const classes = (...names: string[]) => ({contains: (name: string) => names.includes(name)});

  it('returns starry when the page has no Magic Border class', () => {
    expect(magicBorderOf(classes())).toBe('starry');
    expect(magicBorderOf(classes('dark', 'font-classic'))).toBe('starry');
  });

  it.each(['screentone', 'speed', 'off'] as const)('returns %s when the page has the class of that choice', choice => {
    expect(magicBorderOf(classes('dark', MAGIC_BORDER_CLASSES[choice]))).toBe(choice);
  });

  it('returns off when the page has the class of off and the class of another look', () => {
    expect(magicBorderOf(classes(MAGIC_BORDER_CLASSES.speed, MAGIC_BORDER_CLASSES.off))).toBe('off');
  });

  it('returns the 4 choices in menu order when MAGIC_BORDER_CHOICES is read', () => {
    expect(MAGIC_BORDER_CHOICES).toEqual(['starry', 'screentone', 'speed', 'off']);
  });
});
