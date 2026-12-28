// Sets a new /studio password. Usage: node server/password.mjs   then type it and press Enter.
import { createInterface } from 'node:readline/promises';
import { setPassword } from './studio.mjs';
const rl = createInterface({ input: process.stdin, output: process.stdout }), p = (await rl.question('New password (at least 10 characters): ')).trim(); rl.close();
if (p.length < 10) { console.log('Too short. Nothing changed.'); process.exitCode = 1; } else { await setPassword(p); console.log('Saved. Restart the server to sign everyone out.'); }
