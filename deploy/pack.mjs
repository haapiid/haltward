// Makes deploy/haltward-vps.tar.gz with only what the server needs. Usage: node deploy/pack.mjs   (or klik paket-vps.bat)
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const tar = process.platform === 'win32' ? `${process.env.SystemRoot}\\System32\\tar.exe` : 'tar';
execFileSync(tar, ['-czf', 'deploy/haltward-vps.tar.gz', 'bin', 'core', 'site', 'server', 'recorder/record.mjs', 'recorder/store.js', 'backtest/results.json', 'package.json', 'LICENSE', 'deploy/setup.sh', 'deploy/nginx.conf', 'deploy/nginx-sni.conf', 'deploy/PANDUAN.md'], { stdio: 'inherit' });
console.log('Siap: deploy/haltward-vps.tar.gz');
