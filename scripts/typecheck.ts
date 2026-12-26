import { tsc } from '../build/tsc.ts';

const codes = ['tsconfig.json', 'tsconfig.engine-tests.json'].map((config) => tsc(config));
process.exitCode = Math.max(...codes);
