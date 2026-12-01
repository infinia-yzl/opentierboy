'use client';

import {useCallback, useMemo, useSyncExternalStore} from 'react';
import {usePathname, useSearchParams} from 'next/navigation';
import {inkInSearch, inkParam} from '@/lib/scribble/address';
import {DEFAULT_INK_COLOUR, type InkColour} from '@/lib/scribble/colours';
import type {InkProblem} from '@/lib/scribble/format';
import {inkOfAddress, inkOfNotes, NO_INK, type Ink} from '@/lib/scribble/ink';
import {pointsIn, removeLastNote as withoutLastNote, type Note} from '@/lib/scribble/notes';

interface Pen {
  readonly on: boolean;
  readonly colour: InkColour;
  readonly drawing: number;
}

export interface ScribbleView {
  readonly on: boolean;
  readonly colour: InkColour;
  readonly notes: readonly Note[];
  readonly spent: number;
  readonly ink: string | null;
  readonly shownInk: string | null;
  readonly problem: InkProblem | null;
}

export interface InkLine {
  readonly writeInk: (ink: string | null) => void;
  readonly newestInk: () => string | null | undefined;
  readonly subscribe: (listener: () => void) => () => void;
}

const NO_NOTES: readonly Note[] = Object.freeze([]);
const INITIAL_PEN: Pen = Object.freeze({on: false, colour: DEFAULT_INK_COLOUR, drawing: 0});
const KEPT_INKS = 16;

const pathInWindow = () => decodeURI(window.location.pathname);

function createScribbleStore() {
  let pen = INITIAL_PEN;
  let line: InkLine | null = null;
  let leaveLine: (() => void) | null = null;
  let listening = false;
  const inks = new Map<string, Ink>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach(listener => listener());
  const setPen = (next: Pen) => {
    pen = Object.freeze(next);
    notify();
  };
  const keep = (raw: string, ink: Ink): Ink => {
    inks.delete(raw);
    inks.set(raw, ink);
    if (inks.size > KEPT_INKS) inks.delete(inks.keys().next().value as string);
    return ink;
  };
  const read = (raw: string | null): Ink => (raw === null ? NO_INK : keep(raw, inks.get(raw) ?? inkOfAddress(raw)));
  const rawNow = (): string | null => {
    const waiting = line?.newestInk();
    return waiting === undefined ? inkInSearch(window.location.search) : waiting;
  };
  const inkNow = (): Ink => read(rawNow());
  const write = (notes: readonly Note[]) => {
    const ink = inkOfNotes(notes);
    if (ink.raw !== null) keep(ink.raw, ink);
    if (ink.value !== inkNow().value) line?.writeInk(ink.value);
    setPen({...pen, drawing: 0});
  };
  return Object.freeze({
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      if (!listening) {
        listening = true;
        window.addEventListener('popstate', notify);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && listening) {
          listening = false;
          window.removeEventListener('popstate', notify);
        }
      };
    },
    attach(next: InkLine): () => void {
      leaveLine?.();
      line = next;
      const stop = next.subscribe(notify);
      const leave = () => {
        stop();
        if (line === next) line = null;
        if (leaveLine === leave) leaveLine = null;
        notify();
      };
      leaveLine = leave;
      notify();
      return leave;
    },
    getPen: (): Pen => pen,
    read,
    rawNow,
    notesNow: (): readonly Note[] => inkNow().notes,
    write,
    setOn(on: boolean) {
      if (on !== pen.on) setPen({...pen, on});
    },
    toggle() {
      setPen({...pen, on: !pen.on});
    },
    setColour(colour: InkColour) {
      if (colour !== pen.colour) setPen({...pen, colour});
    },
    setDrawing(drawing: number) {
      if (drawing !== pen.drawing) setPen({...pen, drawing});
    },
    removeLastNote() {
      const {notes} = inkNow();
      if (notes.length > 0) write(withoutLastNote(notes));
    },
    clear() {
      if (inkNow().notes.length > 0) write(NO_NOTES);
    },
    reset() {
      setPen(INITIAL_PEN);
    },
  });
}

const store = createScribbleStore();
const serverPen = (): Pen => INITIAL_PEN;
const serverText = (): string | null => null;

export function useScribble(): ScribbleView {
  const pathname = usePathname();
  const routerInk = inkParam(useSearchParams().get('ink'));
  const rawNow = useCallback(
    () => (pathInWindow() === pathname ? store.rawNow() : routerInk),
    [pathname, routerInk],
  );
  const raw = useSyncExternalStore(store.subscribe, rawNow, serverText);
  const pen = useSyncExternalStore(store.subscribe, store.getPen, serverPen);
  return useMemo(() => {
    const ink = store.read(raw);
    return {
      on: pen.on,
      colour: pen.colour,
      notes: ink.notes,
      spent: pointsIn(ink.notes) + pen.drawing,
      ink: ink.value,
      shownInk: ink.raw,
      problem: ink.problem,
    };
  }, [raw, pen]);
}

export const getPen = store.getPen;
export const getInkNotes = store.notesNow;
export const setScribble = store.setOn;
export const toggleScribble = store.toggle;
export const setInkColour = store.setColour;
export const setInkBeingDrawn = store.setDrawing;
export const writeScribbleNotes = store.write;
export const removeLastNote = store.removeLastNote;
export const clearScribbles = store.clear;
export const resetScribble = store.reset;
export const attachInkLine = store.attach;
export const inkOfNextListWrite = (): string | null => store.read(store.rawNow()).value;
