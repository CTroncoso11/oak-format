import { parseOak, type OakResult } from '@engine/dsl/index';
import type { OakProblem } from './types.ts';

interface EngineProblem {
  line: number;
  col: number;
  message: string;
}

export const problemOf = ({ line, col, message }: EngineProblem): OakProblem => ({ line, column: col, message });

export const readOak = (text: string): OakResult => parseOak(String(text).replace(/^\uFEFF/, ''));
