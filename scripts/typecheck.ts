import { OWN_CODE, tsc } from '../build/tsc.ts';

process.exitCode = await tsc('check', {}, { include: OWN_CODE });
