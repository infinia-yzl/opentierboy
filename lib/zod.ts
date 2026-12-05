import {config} from 'zod';

config({jitless: true});

export {any, array, boolean, literal, number, object, string, ZodError} from 'zod';
export type {infer} from 'zod';
