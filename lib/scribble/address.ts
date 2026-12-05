export const INK_PARAM = 'ink';

export function inkParam(value: string | null | undefined): string | null {
  return value === null || value === undefined || value === '' ? null : value.replace(/ /g, '+');
}

export function inkInSearch(search: string): string | null {
  return inkParam(new URLSearchParams(search).get(INK_PARAM));
}

export function inkAddressLength(ink: string | null): number {
  return ink === null ? 0 : INK_PARAM.length + 2 + ink.length;
}
