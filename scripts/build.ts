import { buildAll } from '../build/bundle.ts';
import { buildLib } from '../build/lib.ts';
import { writeTypes } from '../build/types.ts';

const built = await buildAll();
await writeTypes();
await buildLib();
for (const { name, output } of built) {
  for (const file of output) if (file.type === 'chunk') console.log(`${name}: ${file.fileName}  ${(file.code.length / 1000).toFixed(1)} kB`);
}
