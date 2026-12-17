import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../../accessibility-checker/', import.meta.url));
const child = spawn(process.execPath, ['--test'], { cwd, env: process.env });
let recent = '';
for (const [stream, destination] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
  stream.on('data', (chunk) => {
    const value = chunk.toString();
    destination.write(value);
    recent = (recent + value).slice(-6000);
  });
}
child.on('error', (error) => { console.error(error); process.exitCode = 1; });
child.on('close', (code, signal) => {
  const exitCode = code === 0 && !signal ? 0 : (code || 1);
  if (exitCode !== 0) {
    const escaped = recent.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
    console.log(`::error title=Cross-platform test failure::${escaped}`);
  }
  process.exitCode = exitCode;
});
