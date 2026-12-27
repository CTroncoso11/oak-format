import { parseOak, type OakResult } from '@engine/dsl/index';
import type { OakProblem } from './types.ts';

interface EngineProblem {
  line: number;
  col: number;
  endCol: number;
  message: string;
}

export const problemOf = ({ line, col, endCol, message }: EngineProblem): OakProblem => ({ line, column: col, endColumn: endCol, message });

export const readOak = (text: string): OakResult => parseOak(String(text).replace(/^\uFEFF/, ''));
