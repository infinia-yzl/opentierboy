export const loadItemSetSelector = () => import('@/components/ItemSetSelector');

export const loadLinkImageCreator = () => import('@/components/LinkImageCreator');

export const loadItemCreator = () => import('@/components/ItemCreator');

export const loadProCapture = () => import('html2canvas-pro').then((module) => module.default);

export const loadOriginalCapture = () => import('html2canvas').then((module) => module.default);

export const SECONDARY_MODULES: readonly (() => Promise<unknown>)[] = [
  loadItemSetSelector,
  loadLinkImageCreator,
  loadItemCreator,
  loadProCapture,
];
