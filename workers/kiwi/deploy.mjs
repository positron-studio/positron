// Deploys the Kiwi pass-through from its own directory with the API tokens unset, as shout does.
// Homebrew's wrangler: npx's esbuild is killed on this laptop (HANDOFF session 100).
import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const env = { ...process.env };
delete env.CF_API_TOKEN;
delete env.CLOUDFLARE_API_TOKEN;
const up = spawnSync('wrangler', ['deploy'], { cwd: HERE, stdio: 'inherit', env });
process.exit(up.status ?? 1);
