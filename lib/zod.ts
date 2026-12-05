import {config} from 'zod';

config({jitless: true});

export {any, array, boolean, literal, NEVER, number, object, string, unknown, ZodError} from 'zod';
export type {infer} from 'zod';
