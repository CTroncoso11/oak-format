import { ZodError } from 'zod';
import { UnsupportedConversionError } from './dsl/index.js';
import { serverTexts } from './i18n/server.js';
import { formatError } from './names.js';
import type { Diagnostic } from './source-map.js';

export class SpecError extends Error {
  constructor(readonly diagnostics: Diagnostic[]) {
    super(diagnostics.map((d) => `L${d.line}:${d.col}  ${d.path ? d.path + ': ' : ''}${d.message}`).join('\n'));
  }
}

export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export interface Failure {
  status: number;
  error: string;
  errors?: Diagnostic[];
}

/** Whether `err` is a real stack overflow from a diagram nested too deeply (Chrome RangeError or Firefox InternalError). */
export function isTooDeep(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err instanceof RangeError && /^Maximum call stack size exceeded\.?$/.test(err.message)) return true;
  return err.name === 'InternalError' || err.message === 'too much recursion';
}

export function failureOf(err: unknown): Failure {
  if (err instanceof SpecError) return { status: 422, error: err.message, errors: err.diagnostics };
  if (err instanceof HttpError) return { status: err.status, error: err.message };
  if (err instanceof ZodError) return { status: 400, error: formatError(err) };
  if (err instanceof UnsupportedConversionError) return { status: 400, error: err.message };
  if (isTooDeep(err)) return { status: 422, error: serverTexts().live.tooDeep };
  return { status: 500, error: formatError(err) };
}
