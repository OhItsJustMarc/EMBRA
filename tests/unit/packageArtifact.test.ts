import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

interface PackageMetadata {
  readonly version: string;
  readonly portableArtifactName: string;
  readonly portableChecksumName: string;
}

describe('portable artifact metadata', () => {
  it('uses the phase-neutral MVP 0.1 archive identity', async () => {
    const metadata = JSON.parse(
      await readFile(resolve(projectRoot, 'package.json'), 'utf8'),
    ) as PackageMetadata;
    const packageScript = await readFile(resolve(projectRoot, 'scripts/package.mjs'), 'utf8');
    const releaseVerifier = await readFile(
      resolve(projectRoot, 'scripts/verify-release.mjs'),
      'utf8',
    );
    const portableVerifier = await readFile(
      resolve(projectRoot, 'scripts/verify-portable.mjs'),
      'utf8',
    );
    const viteConfig = await readFile(resolve(projectRoot, 'vite.config.ts'), 'utf8');

    expect(metadata.version).toBe('0.1.0');
    expect(metadata.portableArtifactName).toBe('critical-facilities-lab-mvp-0.1.zip');
    expect(metadata.portableChecksumName).toBe('critical-facilities-lab-mvp-0.1.zip.sha256');
    expect(packageScript).toContain('packageMetadata.portableArtifactName');
    expect(packageScript).toContain('packageMetadata.portableChecksumName');
    expect(packageScript).toContain("createHash('sha256')");
    expect(packageScript).toContain('phase-5-integrated-scenario');
    expect(packageScript).toContain('retiredBrandDirectory');
    expect(packageScript).toContain("entry.toLowerCase().includes('/emma-')");
    expect(packageScript).not.toContain('critical-facilities-lab-phase0.zip');
    expect(releaseVerifier).toContain('Portable ZIP checksum does not match');
    expect(releaseVerifier).toContain("entry.includes('/node_modules/')");
    expect(portableVerifier).toContain('context.setOffline(true)');
    expect(portableVerifier).toContain('phase-5-integrated-scenario');
    expect(portableVerifier).toContain("getByTestId('embra-mark')");
    expect(portableVerifier).not.toContain("getByText('EMMA MVP 0.1'");
    expect(viteConfig).toContain("name: 'EMBRA'");
    expect(viteConfig).toContain("src: 'embra-tile-192.png'");
    expect(viteConfig).toContain("src: 'embra-maskable-512.png'");
    expect(viteConfig).toContain("globIgnores: ['assets/brand/emma-*.png']");
  });
});
