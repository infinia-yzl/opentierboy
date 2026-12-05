import {describe, expect, it} from 'vitest';
import {filesIn, hasFiles} from '@/lib/images/transfer';

const file = (name: string) => new File(['x'], name, {type: 'image/png'});
const transfer = (parts: {files?: File[]; items?: {kind: string; file: File | null}[]; types?: string[]}) => ({
  files: parts.files ?? [],
  items: (parts.items ?? []).map((item) => ({kind: item.kind, getAsFile: () => item.file})),
  types: parts.types ?? [],
}) as unknown as DataTransfer;

describe('filesIn', () => {
  it('returns the files when the transfer lists files', () => {
    const a = file('a.png');
    expect(filesIn(transfer({files: [a], items: [{kind: 'file', file: file('b.png')}]}))).toEqual([a]);
  });

  it('returns the file items when the transfer lists no files', () => {
    const b = file('b.png');
    expect(filesIn(transfer({items: [{kind: 'string', file: null}, {kind: 'file', file: b}, {kind: 'file', file: null}]}))).toEqual([b]);
  });

  it('returns no file when there is no transfer', () => {
    expect(filesIn(null)).toEqual([]);
  });
});

describe('hasFiles', () => {
  it('returns true only when the transfer has the type Files', () => {
    expect(hasFiles(transfer({types: ['Files']}))).toBe(true);
    expect(hasFiles(transfer({types: ['text/plain']}))).toBe(false);
    expect(hasFiles(null)).toBe(false);
  });
});
