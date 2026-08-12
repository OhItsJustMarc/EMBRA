import { createHash } from 'node:crypto';
import { access, readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import yauzl from 'yauzl';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const metadata = JSON.parse(await readFile(resolve(projectRoot, 'package.json'), 'utf8'));

if (
  typeof metadata.portableArtifactName !== 'string' ||
  typeof metadata.portableChecksumName !== 'string'
) {
  throw new Error('The portable archive and checksum names must be declared in package.json.');
}

const archivePath = resolve(projectRoot, 'release', metadata.portableArtifactName);
const checksumPath = resolve(projectRoot, 'release', metadata.portableChecksumName);
const expectedEntries = new Set([
  'critical-facilities-lab/www/index.html',
  'critical-facilities-lab/www/sw.js',
  'critical-facilities-lab/www/manifest.webmanifest',
  'critical-facilities-lab/local_server.py',
  'critical-facilities-lab/launch.bat',
  'critical-facilities-lab/launch.sh',
  'critical-facilities-lab/Install Desktop Shortcut.bat',
  'critical-facilities-lab/install-desktop-shortcut.ps1',
  'critical-facilities-lab/PORTABLE_DISTRIBUTION.md',
  'critical-facilities-lab/README.md',
]);

async function listArchiveEntries() {
  return new Promise((resolvePromise, rejectPromise) => {
    yauzl.open(archivePath, { lazyEntries: true }, (openError, archive) => {
      if (openError !== null || archive === undefined) {
        rejectPromise(openError ?? new Error('Could not open the portable ZIP.'));
        return;
      }

      const entries = new Set();
      archive.readEntry();
      archive.on('entry', (entry) => {
        entries.add(entry.fileName);
        archive.readEntry();
      });
      archive.on('end', () => resolvePromise(entries));
      archive.on('error', rejectPromise);
    });
  });
}

await Promise.all([access(archivePath), access(checksumPath)]);
if ((await stat(archivePath)).size === 0) {
  throw new Error('Portable ZIP is empty.');
}

const archive = await readFile(archivePath);
const actualChecksum = createHash('sha256').update(archive).digest('hex');
const expectedChecksum = `${actualChecksum} *${metadata.portableArtifactName}\n`;
if ((await readFile(checksumPath, 'utf8')) !== expectedChecksum) {
  throw new Error('Portable ZIP checksum does not match the generated checksum file.');
}

const entries = await listArchiveEntries();
for (const expectedEntry of expectedEntries) {
  if (!entries.has(expectedEntry)) {
    throw new Error(`Portable ZIP is missing ${expectedEntry}.`);
  }
}
if (
  [...entries].some(
    (entry) =>
      entry.includes('/src/') ||
      entry.includes('/tests/') ||
      entry.includes('/node_modules/') ||
      entry.includes('/.git/') ||
      entry.toLowerCase().includes('/emma-'),
  )
) {
  throw new Error('Portable ZIP contains development source or tooling.');
}

console.log(`Verified ${archivePath}`);
console.log(`SHA-256 ${actualChecksum}`);
