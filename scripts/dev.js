import { spawn } from 'node:child_process';

const isWindows = process.platform === 'win32';

console.log('[SRemote] Starting Vite (127.0.0.1:5500) + VitePress Docs (localhost:5173/sremote/)...\n');

const runNpm = args => {
  if (isWindows) {
    return spawn('cmd.exe', ['/c', 'npm', ...args], { stdio: 'inherit' });
  }
  return spawn('npm', args, { stdio: 'inherit' });
};

const processes = [
  { name: 'VITE', proc: runNpm(['run', 'dev:vite']) },
  { name: 'DOCS', proc: runNpm(['run', 'docs:dev']) },
];

function cleanup() {
  console.log('\n[SRemote] Stopping dev servers...');
  for (const { proc } of processes) {
    if (proc && !proc.killed) {
      proc.kill();
    }
  }
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
