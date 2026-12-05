export interface ItemNumber {
  readonly set: number;
  readonly item: number;
}

export interface ItemNumbers {
  readonly numberOf: (id: string) => ItemNumber | undefined;
  readonly idOf: (set: number, item: number) => string | undefined;
  readonly setNumberOf: (set: string) => number | undefined;
  readonly setOf: (set: number) => string | undefined;
}

export interface NumberedItem {
  readonly id: string;
  readonly set: string;
}

export function createItemNumbers(entries: readonly NumberedItem[]): ItemNumbers {
  const setNumbers = new Map<string, number>();
  const idsBySet: string[][] = [];
  const setNames: string[] = [];
  const numbers = new Map<string, ItemNumber>();
  for (const entry of entries) {
    if (numbers.has(entry.id)) continue;
    let set = setNumbers.get(entry.set);
    if (set === undefined) {
      set = idsBySet.length;
      setNumbers.set(entry.set, set);
      idsBySet.push([]);
      setNames.push(entry.set);
    }
    numbers.set(entry.id, {set, item: idsBySet[set].length});
    idsBySet[set].push(entry.id);
  }
  return {
    numberOf: id => numbers.get(id),
    idOf: (set, item) => idsBySet[set]?.[item],
    setNumberOf: set => setNumbers.get(set),
    setOf: set => setNames[set],
  };
}

export function registryItemNumbers(registry: Readonly<Record<string, {readonly package: string}>>): ItemNumbers {
  return createItemNumbers(Object.entries(registry).map(([id, entry]) => ({id, set: entry.package})));
}

export const NO_ITEM_NUMBERS: ItemNumbers = createItemNumbers([]);
