import { normalizeEmail } from '@shared/auth-rules';

import { pool } from './db';
import { setRole } from './users';

// Usage: npm run admin:grant -- someone@appstrax.tech [--revoke]
const [email, flag] = process.argv.slice(2);
if (!email || (flag && flag !== '--revoke')) {
  console.error('Usage: npm run admin:grant -- <email> [--revoke]');
  process.exit(1);
}

const role = flag === '--revoke' ? 'employee' : 'admin';
setRole(normalizeEmail(email), role)
  .then((found) => {
    console.log(
      found
        ? `${email} is now ${role === 'admin' ? 'an admin' : 'an employee'}.`
        : `No account uses ${email}.`
    );
    if (!found) process.exitCode = 1;
  })
  .catch((error: Error) => {
    console.error(`Could not change the role: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
