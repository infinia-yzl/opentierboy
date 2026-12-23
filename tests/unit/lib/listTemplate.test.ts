import {describe, expect, it} from 'vitest';
import imagesetConfig from '@/imageset.config.json';
import {pageTemplate, readTemplate, templateItemIds, templatePath} from '@/lib/listTemplate';
import type ImageSetConfig from '@/models/ImageSet';

const config = imagesetConfig as ImageSetConfig;
const finals = config.packages['image-reachthefinals'];

describe('pageTemplate', () => {
  it('returns the set and the tag when the path names a template page', () => {
    expect(pageTemplate(config, '/rank/overwatch/tank')).toEqual({set: 'image-overwatch', tag: 'tank'});
    expect(pageTemplate(config, '/rank/image-reachthefinals/all')).toEqual({set: 'image-reachthefinals', tag: 'all'});
  });

  it('returns undefined when the path is the blank list or names no template', () => {
    expect([pageTemplate(config, '/rank'), pageTemplate(config, '/rank/overwatch'), pageTemplate(config, '/rank/nothing/all')]).toEqual([undefined, undefined, undefined]);
  });
});

describe('readTemplate', () => {
  it('returns the template of the strip when its set and tag exist', () => {
    expect(readTemplate(config, {template: {set: 'image-overwatch', tag: 'tank'}, title: 'Mine', titleCut: false})).toEqual({set: 'image-overwatch', tag: 'tank'});
  });

  it('returns undefined when the strip names a tag that the set does not have', () => {
    expect(readTemplate(config, {template: {set: 'image-overwatch', tag: 'nothing'}, title: 'OVERWATCH - All Items', titleCut: false})).toBeUndefined();
  });

  it('returns the template whose page title matches when the strip names no template', () => {
    expect(readTemplate(config, {title: 'THE FINALS - All Items', titleCut: false})).toEqual({set: 'image-reachthefinals', tag: 'all'});
  });

  it('returns undefined when the strip names no template and the title was cut or renamed', () => {
    expect([
      readTemplate(config, {title: 'THE FINALS - All Items', titleCut: true}),
      readTemplate(config, {title: 'My weapons', titleCut: false}),
    ]).toEqual([undefined, undefined]);
  });
});

describe('templateItemIds and templatePath', () => {
  it('returns every item id of the set in config order when the tag is all', () => {
    expect(templateItemIds(config, {set: 'image-reachthefinals', tag: 'all'})).toEqual(finals.images.map(image => `image-reachthefinals-${image.filename}`));
  });

  it('returns the template page path when a template is given', () => {
    expect(templatePath(config, {set: 'image-overwatch', tag: 'tank'})).toBe('/rank/overwatch/tank');
  });
});
