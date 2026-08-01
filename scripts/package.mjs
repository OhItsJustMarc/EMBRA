import { createWriteStream } from 'node:fs';
import { access, cp, mkdir, rm, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import archiver from 'archiver';
import yauzl from 'yauzl';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distributionDirectory = resolve(projectRoot, 'dist');
const portableRoot = resolve(projectRoot, 'dist-portable');
const portableDirectory = resolve(portableRoot, 'critical-facilities-lab');
const releaseDirectory = resolve(projectRoot, 'release');
const archivePath = resolve(releaseDirectory, 'critical-facilities-lab-phase0.zip');

const packageEntries = [
  ['dist', 'www'],
  ['scripts/local_server.py', 'local_server.py'],
  ['portable/launch.bat', 'launch.bat'],
  ['portable/launch.sh', 'launch.sh'],
  ['portable/Install Desktop Shortcut.bat', 'Install Desktop Shortcut.bat'],
  ['portable/install-desktop-shortcut.ps1', 'install-desktop-shortcut.ps1'],
  ['docs/PORTABLE_DISTRIBUTION.md', 'PORTABLE_DISTRIBUTION.md'],
  ['README.md', 'README.md'],
];

async function copyPackageFiles() {
  await access(distributionDirectory);
  await rm(portableRoot, { recursive: true, force: true });
  await mkdir(portableDirectory, { recursive: true });

  for (const [source, destination] of packageEntries) {
    await cp(resolve(projectRoot, source), resolve(portableDirectory, destination), {
      recursive: true,
    });
  }
}

async function verifyStagingDirectory() {
  const expectedFiles = [
    'www/index.html',
    'www/sw.js',
    'www/manifest.webmanifest',
    'local_server.py',
    'launch.bat',
    'launch.sh',
    'Install Desktop Shortcut.bat',
    'install-desktop-shortcut.ps1',
    'PORTABLE_DISTRIBUTION.md',
    'README.md',
  ];

  await Promise.all(
    expectedFiles.map(async (file) => {
      await access(resolve(portableDirectory, file));
    }),
  );
}

async function createArchive() {
  await rm(archivePath, { force: true });
  await mkdir(releaseDirectory, { recursive: true });

  await new Promise((resolvePromise, rejectPromise) => {
    const output = createWriteStream(archivePath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', resolvePromise);
    output.on('error', rejectPromise);
    archive.on('error', rejectPromise);
    archive.pipe(output);
    archive.directory(portableDirectory, 'critical-facilities-lab');
    void archive.finalize();
  });
}

async function verifyArchive() {
  const expectedEntries = new Set([
    'critical-facilities-lab/www/index.html',
    'critical-facilities-lab/www/sw.js',
    'critical-facilities-lab/local_server.py',
    'critical-facilities-lab/launch.bat',
    'critical-facilities-lab/launch.sh',
    'critical-facilities-lab/Install Desktop Shortcut.bat',
    'critical-facilities-lab/install-desktop-shortcut.ps1',
  ]);
  const archiveEntries = new Set();

  await new Promise((resolvePromise, rejectPromise) => {
    yauzl.open(archivePath, { lazyEntries: true }, (openError, archive) => {
      if (openError !== null || archive === undefined) {
        rejectPromise(openError ?? new Error('Could not open the portable ZIP.'));
        return;
      }

      archive.readEntry();
      archive.on('entry', (entry) => {
        archiveEntries.add(entry.fileName);
        archive.readEntry();
      });
      archive.on('end', resolvePromise);
      archive.on('error', rejectPromise);
    });
  });

  for (const expectedEntry of expectedEntries) {
    if (!archiveEntries.has(expectedEntry)) {
      throw new Error(`Portable ZIP is missing ${expectedEntry}.`);
    }
  }

  if ((await stat(archivePath)).size === 0) {
    throw new Error('Portable ZIP is empty.');
  }
}

await copyPackageFiles();
await verifyStagingDirectory();
await createArchive();
await verifyArchive();

console.log(`Created ${archivePath}`);
