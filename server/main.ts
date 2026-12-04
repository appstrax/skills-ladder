import { buildApp } from './app';
import { config } from './config';
import { deleteStaleSessions } from './sessions';

const host = config.isProduction ? '0.0.0.0' : '127.0.0.1';

// Sweep stale sessions now and then, off the request path.
const sweep = () =>
  deleteStaleSessions().catch((e: Error) => console.error('Session sweep failed:', e.name));
void sweep();
setInterval(sweep, 60 * 60 * 1000).unref();

buildApp({ log: true }).listen(config.port, host, () => {
  console.log(`Skill Ladder API listening on http://${host}:${config.port}`);
});
