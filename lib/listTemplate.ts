import type ImageSetConfig from '@/models/ImageSet';
import type {StripTemplate} from '@/lib/strip';
import {findRankSet, findRankTag, rankItemSet, rankItemSetTitle, rankSegments} from '@/lib/rankRoute';
import {createSEOFriendlyTagSlug, slugify} from '@/lib/utils';

export function pageTemplate(config: ImageSetConfig, pathname: string): StripTemplate | undefined {
  const [nameOrPackage, tagSlug] = rankSegments(pathname) ?? [];
  if (nameOrPackage === undefined || tagSlug === undefined) return undefined;
  const set = findRankSet(config, nameOrPackage);
  const tag = set ? findRankTag(set.packageData, tagSlug) : null;
  return set && tag ? {set: set.packageName, tag} : undefined;
}

function knownTemplate(config: ImageSetConfig, template: StripTemplate): StripTemplate | undefined {
  if (!Object.prototype.hasOwnProperty.call(config.packages, template.set)) return undefined;
  const tag = findRankTag(config.packages[template.set], template.tag);
  return tag === template.tag ? template : undefined;
}

function templateOfTitle(config: ImageSetConfig, title: string): StripTemplate | undefined {
  for (const [packageName, packageData] of Object.entries(config.packages)) {
    for (const tag of ['all', ...Object.keys(packageData.tags)]) {
      const itemSet = rankItemSet(config, [packageName, tag]);
      if (itemSet && rankItemSetTitle(itemSet) === title) return {set: packageName, tag};
    }
  }
  return undefined;
}

export function readTemplate(config: ImageSetConfig, read: {readonly template?: StripTemplate; readonly title: string; readonly titleCut: boolean}): StripTemplate | undefined {
  if (read.template) return knownTemplate(config, read.template);
  return read.titleCut ? undefined : templateOfTitle(config, read.title);
}

export function templateItemIds(config: ImageSetConfig, template: StripTemplate): string[] {
  const itemSet = rankItemSet(config, [template.set, template.tag]);
  return itemSet ? itemSet.images.map(filename => `${template.set}-${filename}`) : [];
}

export function templatePath(config: ImageSetConfig, template: StripTemplate): string {
  const packageData = config.packages[template.set];
  return `/rank/${slugify(packageData.displayName)}/${createSEOFriendlyTagSlug(template.tag)}`;
}
