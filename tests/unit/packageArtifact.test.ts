import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

interface PackageMetadata {
  readonly version: string;
  readonly portableArtifactName: string;
}

describe('portable artifact metadata', () => {
  it('uses the phase-neutral MVP 0.1 archive identity', async () => {
    const metadata = JSON.parse(
      await readFile(resolve(projectRoot, 'package.json'), 'utf8'),
    ) as PackageMetadata;
    const packageScript = await readFile(resolve(projectRoot, 'scripts/package.mjs'), 'utf8');

    expect(metadata.version).toBe('0.1.0');
    expect(metadata.portableArtifactName).toBe('critical-facilities-lab-mvp-0.1.zip');
    expect(packageScript).toContain('packageMetadata.portableArtifactName');
    expect(packageScript).toContain('phase-3-shared-electrical-kernel');
    expect(packageScript).not.toContain('critical-facilities-lab-phase0.zip');
  });
});
