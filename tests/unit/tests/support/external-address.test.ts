import {describe, expect, it} from 'vitest';
import {externalAddress, isExternal} from '../../../support/external-address';

const LOCAL_SITE = new URL('http://127.0.0.1:3000');
const DEPLOYED_SITE = new URL('https://opentierboy-preview.vercel.app');

const external = (address: string, site: URL | undefined) => isExternal(new URL(address), site);

describe('externalAddress', () => {
  it('returns false when the address is on the site under test or a local address, on any port', () => {
    for (const address of [
      'http://127.0.0.1:3000/rank/overwatch/tank?state=3.abc',
      'http://127.0.0.1:3000',
      'http://127.0.0.1:9/picture.png',
      'http://localhost:4000/a',
      'http://[::1]:3000/b',
      'http://LOCALHOST/c',
      'http://user:secret@127.0.0.1:3000/d',
    ]) {
      expect(external(address, LOCAL_SITE), address).toBe(false);
    }
  });

  it('returns true when the address is on another host, also one that only starts or ends like a local one', () => {
    for (const address of [
      'https://i.imgur.com/a.png',
      'http://127.0.0.1.example.com/a',
      'http://localhost.example.com:3000/a',
      'https://example.com/?next=http://127.0.0.1:3000/',
      'https://127.0.0.1@example.com/a',
      'https://vercel.live/_next-live/feedback',
    ]) {
      expect(external(address, LOCAL_SITE), address).toBe(true);
    }
  });

  it('returns false for the Vercel toolbar hosts only when the site under test is deployed', () => {
    expect(external('https://vercel.live/_next-live/feedback', DEPLOYED_SITE)).toBe(false);
    expect(external('https://assets.vercel.com/a.js', DEPLOYED_SITE)).toBe(false);
    expect(external('https://opentierboy-preview.vercel.app/rank', DEPLOYED_SITE)).toBe(false);
    expect(external('https://other-preview.vercel.app/rank', DEPLOYED_SITE)).toBe(true);
    expect(external('https://evil.vercel.com.example.com/a', DEPLOYED_SITE)).toBe(true);
  });

  it('returns false when the address is not http or https', () => {
    for (const address of ['data:image/png;base64,AAAA', 'blob:http://127.0.0.1:3000/1234', 'about:blank', 'ws://example.com/socket']) {
      expect(external(address, LOCAL_SITE), address).toBe(false);
    }
  });

  it('returns true when there is no site under test and the address is not local', () => {
    expect(external('https://example.com/', undefined)).toBe(true);
    expect(external('http://localhost:3000/', undefined)).toBe(false);
  });

  it('returns a regular expression when it builds the guard, so Playwright matches it without asking the test process', () => {
    expect(externalAddress(LOCAL_SITE)).toBeInstanceOf(RegExp);
  });
});
