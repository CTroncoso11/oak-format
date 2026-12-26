import { createReadStream, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createServer, type Plugin } from 'vite';
import { ROOT } from '../build/engine.ts';

const PORT = 5205;

if (!existsSync(join(ROOT, 'dist/index.js'))) throw new Error('Run `npm run build` first.');

// Vite rewrites the imports of what it serves, and a plain <script> must arrive as it was built.
const plainScript: Plugin = {
  name: 'oak-format:plain-script',
  configureServer({ middlewares }) {
    middlewares.use('/dist/oak-format.js', (_request, response) => {
      response.setHeader('Content-Type', 'text/javascript');
      createReadStream(join(ROOT, 'dist/oak-format.js')).pipe(response);
    });
  },
};

const server = await createServer({
  root: ROOT,
  configFile: false,
  plugins: [plainScript],
  server: { port: PORT, strictPort: true, open: false },
  resolve: { alias: [{ find: /^oak-format$/, replacement: join(ROOT, 'dist/index.js') }, { find: 'oak-format/react', replacement: join(ROOT, 'dist/react.js') }] },
  optimizeDeps: { entries: ['examples/**/*.html'] },
});
await server.listen();
console.log(`http://localhost:${PORT}/examples/`);
