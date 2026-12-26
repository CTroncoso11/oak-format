import { tag } from './parts-script.ts';
import { run, whenRead } from './run.ts';

export * from './index.ts';

if (!tag?.hasAttribute('data-manual')) whenRead(() => void run());
