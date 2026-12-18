import { spawn } from 'node:child_process';

const isWindows = process.platform === 'win32';

console.log('[SRemote] Starting watch mode for Userscript, SDK, and Ready2Use...\n');

const runNpm = args => {
  if (isWindows) {
    return spawn('cmd.exe', ['/c', 'npm', ...args], { stdio: 'inherit' });
  }
  return spawn('npm', args, { stdio: 'inherit' });
};

const processes = [
  { name: 'USERSCRIPT', proc: runNpm(['run', 'dev:userscript']) },
  { name: 'SDK', proc: runNpm(['run', 'dev:sdk']) },
  { name: 'READY2USE', proc: runNpm(['run', 'dev:ready2use']) },
];

function cleanup() {
  console.log('\n[SRemote] Stopping watch processes...');
  for (const { proc } of processes) {
    if (proc && !proc.killed) {
      proc.kill();
    }
  }
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
