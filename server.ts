import { pathToFileURL } from 'node:url';
import { startServer } from './server/app.ts';

export type { ServerOptions } from './server/app.ts';
export { startServer };

const isEntrypoint =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.url === 'string' &&
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint && process.env.TEMPO_EMBEDDED !== '1') {
  startServer()
    .then(({ port, dataFilePath }) => {
      console.log(`Tempo server listening on http://localhost:${port} (data: ${dataFilePath})`);
    })
    .catch((err) => {
      console.error('Failed to start Tempo server:', err);
      process.exit(1);
    });
}
