import LZString from 'lz-string';
import {decodeInk, encodeInk} from '@/lib/scribble/format';
import type {Note} from '@/lib/scribble/notes';
import imagesetConfig from '../../imageset.config.json';
import legacyConfig from '../../imageset.legacy.json';
import {lzWithRun} from '../unit/support/lz-stream';

type PackageConfig = {images: {filename: string; label: string; tags: string[]}[]};
const packages = (imagesetConfig as {packages: Record<string, PackageConfig>}).packages;
const legacyPackages = legacyConfig as Record<string, PackageConfig>;

/**
 * The legacy image sets (imageset.legacy.json): their package names, display names and
 * display-name slugs (both work in /rank URLs), and one tag each with its URL form and title.
 */
export const LEGACY_SETS = [
  {packageName: 'image-set', displayName: 'Example Items Template', slug: 'example-items-template', tag: 'people', tagPath: 'people', tagTitle: 'People'},
  {packageName: 'image-wutheringwaves', displayName: 'WUTHERING WAVES', slug: 'wuthering-waves', tag: 'c_rarity_5', tagPath: 'c-rarity-5', tagTitle: '5-Star Resonators'},
  {packageName: 'image-webdev', displayName: 'Web Development Technologies', slug: 'web-development-technologies', tag: 'fe', tagPath: 'fe', tagTitle: 'Frontend Technologies'},
  {packageName: 'image-supervive', displayName: 'SUPERVIVE', slug: 'supervive', tag: 'hunter', tagPath: 'hunter', tagTitle: 'All Hunters'},
  {packageName: 'image-helldivers2', displayName: 'HELLDIVERS 2', slug: 'helldivers-2', tag: 'Stratagems', tagPath: 'stratagems', tagTitle: 'Stratagems'},
] as const;

/** The item names of a legacy set (or of one of its tags), in the order its template lists them. */
export function legacyItems(packageName: string, tag?: string): string[] {
  const set = legacyPackages[packageName];
  if (!set) throw new Error(`${packageName} is not a legacy set`);
  return set.images
    .filter((image) => tag === undefined || image.tags.includes(tag))
    .map((image) => image.label || image.filename.split('.')[0]);
}

/** The item ids of a legacy set, in the order its template lists them. */
export function legacyItemIds(packageName: string): string[] {
  const set = legacyPackages[packageName];
  if (!set) throw new Error(`${packageName} is not a legacy set`);
  return set.images.map((image) => `${packageName}-${image.filename}`);
}

/** The files of a legacy set in public/images/<package>/: each image and its PNG copy for link previews. */
export function legacyFiles(packageName: string): string[] {
  return legacyPackages[packageName].images.flatMap(({filename}) => (
    filename.endsWith('.webp') ? [filename, filename.replace(/\.webp$/, '.png')] : [filename]
  ));
}

/** The number of items a template of an active set starts with: all items, or the items of one tag. */
export function templateItemCount(packageName: string, tag = 'all'): number {
  const set = packages[packageName];
  if (!set) throw new Error(`No image set ${packageName}`);
  return set.images.filter((image) => tag === 'all' || image.tags.includes(tag)).length;
}

/** The item names of an image set (or of one of its tags), each once, in the order its config lists them. */
export function templateItemLabels(packageName: string, tag = 'all'): string[] {
  const set = packages[packageName];
  if (!set) throw new Error(`No image set ${packageName}`);
  return [...new Set(set.images.filter((image) => tag === 'all' || image.tags.includes(tag)).map((image) => image.label))];
}

/** Tier ids of the default five-row template, keyed by their labels. */
export const FIVE_ROW_TIERS = [
  {id: 'tier-s', name: 'S'},
  {id: 'tier-a', name: 'A'},
  {id: 'tier-b', name: 'B'},
  {id: 'tier-c', name: 'C'},
  {id: 'tier-f', name: 'F'},
  {id: 'uncategorized', name: ''},
] as const;

/** Finds the item id of a package image by its visible label, for example 'Mauga'. */
export function packageItemId(packageName: string, label: string): string {
  const image = packages[packageName]?.images.find((img) => img.label === label);
  if (!image) throw new Error(`No item "${label}" in ${packageName}`);
  return `${packageName}-${image.filename}`;
}

/**
 * Builds a `state` value in the v2 link format, so a test can start from a known ranking
 * without dragging items through the UI first. The app writes v3 links since Phase 5b and
 * reads v2 links forever.
 *
 * `tiers` maps a five-row tier label ('' for unranked) to the item labels it holds.
 */
export function rankingState(
  packageName: string,
  tiers: Partial<Record<'S' | 'A' | 'B' | 'C' | 'F' | '', string[]>>,
  title?: string,
): string {
  const state = {
    ...(title ? {title} : {}),
    tiers: FIVE_ROW_TIERS.map((tier) => ({
      i: tier.id,
      n: tier.name,
      t: (tiers[tier.name] ?? []).map((label) => ({i: packageItemId(packageName, label)})),
    })),
  };
  return LZString.compressToEncodedURIComponent(JSON.stringify(state));
}

/**
 * Builds a `state` value from raw link JSON in the v2 format, for lists that
 * `rankingState()` cannot express, such as uploaded items (`{i: id, c: label}`) or odd ids.
 */
export function rawState(state: {title?: string; tiers: {i: string; n: string; t: {i: string; c?: string}[]}[]}): string {
  return stateFromJson(state);
}

/**
 * Builds a `state` value from any JSON, including lists that the app never writes (a tier
 * name that is an object, no tiers at all). For tests of links with bad data.
 */
export function stateFromJson(json: unknown): string {
  return LZString.compressToEncodedURIComponent(JSON.stringify(json));
}

/**
 * Builds a v3 `state` value (`3.` and lz-string of the JSON, docs/reference/link-format.md), for
 * lists with layout settings, link images or device images.
 */
export function v3State(json: unknown): string {
  return `3.${LZString.compressToEncodedURIComponent(JSON.stringify(json))}`;
}

/** The JSON a v3 link holds, read from a full link such as the one in the address bar. */
export function v3LinkJson(link: string): unknown {
  // URLSearchParams turns '+' into a space; lz-string reads a space as '+'.
  const state = new URL(link).searchParams.get('state') ?? '';
  if (!state.startsWith('3.')) throw new Error(`Not a v3 link: ${link}`);
  return JSON.parse(LZString.decompressFromEncodedURIComponent(state.slice(2)) ?? 'null');
}

/**
 * A short `state` value (about 2,600 characters) that decompresses to a list with a
 * 1,000,001-character tier name: more JSON than the app accepts (1,000,000 characters,
 * lib/legacyLinkLimits.ts), so it falls back to the template (A29).
 */
export function hugeTierNameState(): string {
  return lzWithRun('{"tiers":[{"i":"tier-s","n":"{run}","t":[]},{"i":"uncategorized","n":"","t":[]}]}', 'x', 1_000_001).input;
}

export function inkValue(notes: readonly Note[]): string {
  const value = encodeInk(notes);
  if (value === null) throw new Error('An ink value needs one note or more');
  return value;
}

export function inkNoteCount(link: string): number {
  const value = new URL(link).searchParams.get('ink');
  if (value === null) return 0;
  const read = decodeInk(value.replace(/ /g, '+'));
  if (!read.ok) throw new Error(`The ink value of the link cannot be read: ${read.reason}`);
  return read.notes.length;
}

export function rawInk(text: string, version = '1'): string {
  return `${version}.${LZString.compressToEncodedURIComponent(text)}`;
}

export function circleNoteOn(packageName: string, label: string, colour: Note['strokes'][number]['colour'] = 'red'): Note {
  const points = [[0.90625, 0.5], [0.78125, 0.78125], [0.5, 0.90625], [0.21875, 0.78125], [0.09375, 0.5], [0.21875, 0.21875], [0.5, 0.09375], [0.78125, 0.21875], [0.90625, 0.46875]];
  return {anchor: {kind: 'item', id: packageItemId(packageName, label)}, strokes: [{colour, points: points.map(([x, y]) => ({x, y}))}]};
}
