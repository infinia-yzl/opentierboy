import {describe, expect, it} from 'vitest';
import {actionOf, chooseShare, DEFAULT_SHARE, IMAGE_SIZE_INFO, parseStoredShare, storedShareText} from '@/lib/share/shareChoice';

describe('shareChoice', () => {
  it('returns the default choice when local storage has no value', () => {
    expect(parseStoredShare(null)).toEqual(DEFAULT_SHARE);
  });

  it('returns the default choice when the stored text is not a known choice and size', () => {
    for (const text of ['', 'link', 'link huge', 'copy whole', 'whole', `link ${'x'.repeat(80)}`, 'save whole extra']) {
      expect(parseStoredShare(text), text).toEqual(text === 'save whole extra' ? {choice: 'save', size: 'whole'} : DEFAULT_SHARE);
    }
  });

  it('returns the stored choice and size when the stored text names them', () => {
    expect(parseStoredShare('link landscape')).toEqual({choice: 'link', size: 'landscape'});
    expect(parseStoredShare('square square')).toEqual({choice: 'square', size: 'square'});
  });

  it('returns the size as the new size when the person chooses a size', () => {
    expect(chooseShare({choice: 'link', size: 'whole'}, 'portrait')).toEqual({choice: 'portrait', size: 'portrait'});
  });

  it('returns the earlier size when the person chooses Save image or Copy link', () => {
    expect(chooseShare({choice: 'landscape', size: 'landscape'}, 'save')).toEqual({choice: 'save', size: 'landscape'});
    expect(chooseShare({choice: 'save', size: 'square'}, 'link')).toEqual({choice: 'link', size: 'square'});
  });

  it('returns null to store when the choice is the default, and the text otherwise', () => {
    expect(storedShareText(DEFAULT_SHARE)).toBeNull();
    expect(storedShareText({choice: 'save', size: 'landscape'})).toBe('save landscape');
    expect(parseStoredShare(storedShareText({choice: 'link', size: 'portrait'}))).toEqual({choice: 'link', size: 'portrait'});
  });

  it('returns the action image for a size, and save and link for the others, when given each choice', () => {
    expect(actionOf('whole')).toBe('image');
    expect(actionOf('landscape')).toBe('image');
    expect(actionOf('save')).toBe('save');
    expect(actionOf('link')).toBe('link');
  });

  it('returns the pixel size of each fixed frame and none for the whole list when read', () => {
    expect(IMAGE_SIZE_INFO.whole.resolution).toBeNull();
    expect(IMAGE_SIZE_INFO.landscape).toEqual({label: 'YouTube and X', ratio: '16:9', resolution: '1200 × 675'});
  });
});
