import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { access, cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import archiver from 'archiver';
import yauzl from 'yauzl';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packageMetadata = JSON.parse(await readFile(resolve(projectRoot, 'package.json'), 'utf8'));
if (typeof packageMetadata.portableArtifactName !== 'string') {
  throw new Error('package.json must define a portableArtifactName string.');
}
if (typeof packageMetadata.portableChecksumName !== 'string') {
  throw new Error('package.json must define a portableChecksumName string.');
}
const distributionDirectory = resolve(projectRoot, 'dist');
const portableRoot = resolve(projectRoot, 'dist-portable');
const portableDirectory = resolve(portableRoot, 'critical-facilities-lab');
const retiredBrandDirectory = resolve(portableDirectory, 'www', 'assets', 'brand');
const releaseDirectory = resolve(projectRoot, 'release');
const archivePath = resolve(releaseDirectory, packageMetadata.portableArtifactName);
const checksumPath = resolve(releaseDirectory, packageMetadata.portableChecksumName);
const currentHmiMarker = 'phase-5-integrated-scenario';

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

  // The retained source-art asset set is covered by a separate migration task;
  // it is neither referenced by EMBRA nor allowed into the public distribution.
  await rm(retiredBrandDirectory, { recursive: true, force: true });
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

  const buildIndex = await readFile(resolve(distributionDirectory, 'index.html'));
  const stagedIndex = await readFile(resolve(portableDirectory, 'www/index.html'));
  if (!buildIndex.equals(stagedIndex)) {
    throw new Error('Portable package index.html does not match the current production build.');
  }

  const entryAssetPaths = [
    ...new Set(
      [...buildIndex.toString('utf8').matchAll(/(?:src|href)="\/(assets\/[^"?#]+)"/g)].map(
        (match) => match[1],
      ),
    ),
  ];
  if (entryAssetPaths.length === 0) {
    throw new Error('Production index.html does not reference an application entry asset.');
  }

  await Promise.all(
    entryAssetPaths.map(async (assetPath) => {
      if (assetPath === undefined) {
        throw new Error('Production index.html contains an invalid entry asset path.');
      }

      const [buildAsset, stagedAsset] = await Promise.all([
        readFile(resolve(distributionDirectory, assetPath)),
        readFile(resolve(portableDirectory, 'www', assetPath)),
      ]);
      if (!buildAsset.equals(stagedAsset)) {
        throw new Error(`Portable package asset ${assetPath} does not match the production build.`);
      }
    }),
  );

  const applicationAssets = await Promise.all(
    entryAssetPaths
      .filter((assetPath) => assetPath.endsWith('.js'))
      .map((assetPath) => readFile(resolve(portableDirectory, 'www', assetPath))),
  );
  if (!Buffer.concat(applicationAssets).toString('utf8').includes(currentHmiMarker)) {
    throw new Error(
      'Portable package application assets do not contain the current Phase 5 integrated-scenario HMI marker.',
    );
  }
}

async function createArchive() {
  await Promise.all([rm(archivePath, { force: true }), rm(checksumPath, { force: true })]);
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
    'critical-facilities-lab/PORTABLE_DISTRIBUTION.md',
    'critical-facilities-lab/README.md',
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

  if (
    [...archiveEntries].some(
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

  if ((await stat(archivePath)).size === 0) {
    throw new Error('Portable ZIP is empty.');
  }
}

async function writeChecksum() {
  const archive = await readFile(archivePath);
  const checksum = createHash('sha256').update(archive).digest('hex');
  await writeFile(checksumPath, `${checksum} *${packageMetadata.portableArtifactName}\n`, 'utf8');
  console.log(`SHA-256 ${checksum}`);
}

await copyPackageFiles();
await verifyStagingDirectory();
await createArchive();
await verifyArchive();
await writeChecksum();

console.log(`Created ${archivePath}`);
