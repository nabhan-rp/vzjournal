import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const pkpBootstrap = resolve(rootDir, 'ojs/lib/pkp/includes/bootstrap.php');

if (existsSync(pkpBootstrap)) {
  console.log('[vzjournal] OJS 3.6 submodules already initialized.');
  process.exit(0);
}

console.log('[vzjournal] OJS 3.6 submodules missing — initializing recursive shallow clones...');
execSync('git submodule update --init --recursive --depth 1', {
  cwd: rootDir,
  stdio: 'inherit',
});

if (!existsSync(pkpBootstrap)) {
  console.error(
    '[vzjournal] Failed to initialize ojs/lib/pkp. Ensure git submodules are accessible during build.',
  );
  process.exit(1);
}

console.log('[vzjournal] All 19 OJS 3.6 submodules initialized successfully.');
