import {addBorders, type Border, BORDER_LIMITS, type Fit, removeBorder} from './borders';
import {type Box, readingOrder} from './geometry';

export interface SessionPicture {
  readonly id: number;
  readonly name: string;
  readonly url: string;
  readonly width: number;
  readonly height: number;
}

export type SessionStatus =
  | {readonly kind: 'idle'}
  | {readonly kind: 'opening'}
  | {readonly kind: 'looking'}
  | {readonly kind: 'found'; readonly count: number}
  | {readonly kind: 'foundMore'; readonly count: number}
  | {readonly kind: 'noneFound'}
  | {readonly kind: 'noMore'}
  | {readonly kind: 'lookingFailed'};

export type SessionNotice = 'maxBorders' | 'smallest';

export type SessionStep = 'items' | 'names';

export interface ExtractorSession {
  readonly latest: number;
  readonly picture: SessionPicture | null;
  readonly status: SessionStatus;
  readonly notice: SessionNotice | null;
  readonly intakeError: string | null;
  readonly borders: readonly Border[];
  readonly selected: number | null;
  readonly focus: number | null;
  readonly sameSize: boolean;
  readonly fit: Fit;
  readonly names: Readonly<Record<number, string>>;
  readonly step: SessionStep;
  readonly nameIndex: number;
  readonly creating: boolean;
  readonly createError: string | null;
}

export type SessionEvent =
  | {readonly type: 'opening'; readonly id: number}
  | {readonly type: 'refused'; readonly id: number; readonly message: string}
  | {readonly type: 'opened'; readonly picture: SessionPicture; readonly looking: boolean}
  | {readonly type: 'found'; readonly id: number; readonly boxes: readonly Box[] | null}
  | {readonly type: 'looking'; readonly id: number}
  | {readonly type: 'foundMore'; readonly id: number; readonly boxes: readonly Box[] | null}
  | {readonly type: 'drawn'; readonly box: Box}
  | {readonly type: 'changed'; readonly borders: readonly Border[]; readonly atSmallest: boolean}
  | {readonly type: 'selected'; readonly id: number | null; readonly focus: boolean}
  | {readonly type: 'focused'}
  | {readonly type: 'removed'; readonly id: number}
  | {readonly type: 'named'; readonly names: readonly string[]}
  | {readonly type: 'step'; readonly step: SessionStep}
  | {readonly type: 'nameIndex'; readonly index: number}
  | {readonly type: 'fit'; readonly fit: Fit}
  | {readonly type: 'sameSize'; readonly on: boolean}
  | {readonly type: 'creating'}
  | {readonly type: 'createFailed'; readonly message: string}
  | {readonly type: 'closed'};

export const EMPTY_SESSION: ExtractorSession = Object.freeze<ExtractorSession>({
  latest: 0,
  picture: null,
  status: {kind: 'idle'},
  notice: null,
  intakeError: null,
  borders: [],
  selected: null,
  focus: null,
  sameSize: true,
  fit: 'whole',
  names: {},
  step: 'items',
  nameIndex: 0,
  creating: false,
  createError: null,
});

export const isBusy = (session: ExtractorSession): boolean => session.status.kind === 'opening' || session.status.kind === 'looking';

export const orderedBorders = (session: ExtractorSession): Border[] => readingOrder(session.borders);

export const typedNames = (session: ExtractorSession, ordered: readonly Border[]): string[] => ordered.map((border) => session.names[border.id] ?? '');

function withFound(session: ExtractorSession, boxes: readonly Box[], picture: SessionPicture) {
  const result = addBorders(session.borders, boxes, picture);
  return {result, notice: result.leftOut > 0 ? 'maxBorders' as const : session.notice};
}

export function bordersLocked(session: Pick<ExtractorSession, 'status'>): boolean {
  return session.status.kind === 'looking';
}

function current(session: ExtractorSession, id: number): SessionPicture | null {
  return session.picture && session.picture.id === id && session.latest === id ? session.picture : null;
}

function withoutName(names: Readonly<Record<number, string>>, id: number): Record<number, string> {
  const copy = {...names};
  delete copy[id];
  return copy;
}

export function sessionStep(session: ExtractorSession, event: SessionEvent): ExtractorSession {
  switch (event.type) {
    case 'opening':
      return {...session, latest: event.id, intakeError: null, status: {kind: 'opening'}};
    case 'refused':
      if (event.id !== session.latest) return session;
      return {...session, intakeError: event.message, status: {kind: 'idle'}};
    case 'opened':
      if (event.picture.id !== session.latest) return session;
      return {
        ...session,
        picture: event.picture,
        borders: [],
        selected: null,
        focus: null,
        names: {},
        notice: null,
        step: 'items',
        nameIndex: 0,
        createError: null,
        status: event.looking ? {kind: 'looking'} : {kind: 'lookingFailed'},
      };
    case 'found': {
      const picture = current(session, event.id);
      if (!picture) return session;
      if (event.boxes === null) return {...session, status: {kind: 'lookingFailed'}};
      const {result, notice} = withFound({...session, borders: []}, event.boxes, picture);
      const count = result.borders.length;
      return {...session, borders: result.borders, notice, status: count > 0 ? {kind: 'found', count} : {kind: 'noneFound'}};
    }
    case 'looking':
      if (!current(session, event.id)) return session;
      return {...session, status: {kind: 'looking'}};
    case 'foundMore': {
      const picture = current(session, event.id);
      if (!picture) return session;
      if (event.boxes === null) return {...session, status: {kind: 'lookingFailed'}};
      const {result, notice} = withFound(session, event.boxes, picture);
      return {...session, borders: result.borders, notice, status: result.added > 0 ? {kind: 'foundMore', count: result.added} : {kind: 'noMore'}};
    }
    case 'drawn': {
      const {picture} = session;
      if (!picture) return session;
      if (event.box.width < BORDER_LIMITS.smallestSide || event.box.height < BORDER_LIMITS.smallestSide) return {...session, notice: 'smallest'};
      const {result, notice} = withFound(session, [event.box], picture);
      if (result.added === 0 && result.leftOut === 0) return session;
      if (result.added === 0) return {...session, borders: result.borders, notice};
      const created = result.borders[result.borders.length - 1];
      return {...session, borders: result.borders, notice, selected: created.id, focus: created.id};
    }
    case 'changed':
      return {...session, borders: [...event.borders], notice: event.atSmallest ? 'smallest' : session.notice};
    case 'selected':
      return {...session, selected: event.id, focus: event.focus ? event.id : session.focus};
    case 'focused':
      return session.focus === null ? session : {...session, focus: null};
    case 'removed': {
      const ordered = orderedBorders(session);
      const at = ordered.findIndex((border) => border.id === event.id);
      const rest = ordered.filter((border) => border.id !== event.id);
      const next = rest[Math.min(at, rest.length - 1)];
      return {
        ...session,
        borders: removeBorder(session.borders, event.id),
        selected: next?.id ?? null,
        focus: next ? next.id : session.focus,
        names: withoutName(session.names, event.id),
      };
    }
    case 'named': {
      const names = {...session.names};
      orderedBorders(session).forEach((border, index) => {
        names[border.id] = event.names[index] ?? '';
      });
      return {...session, names};
    }
    case 'step':
      return {...session, step: event.step};
    case 'nameIndex':
      return {...session, nameIndex: event.index};
    case 'fit':
      return {...session, fit: event.fit};
    case 'sameSize':
      return {...session, sameSize: event.on};
    case 'creating':
      return {...session, creating: true, createError: null};
    case 'createFailed':
      return {...session, creating: false, createError: event.message};
    case 'closed':
      return {...EMPTY_SESSION, sameSize: session.sameSize, fit: session.fit};
  }
}
