import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('EMBRA presentation tokens', () => {
  it('keeps the engineering state palette distinct and colorway-independent', async () => {
    const stylesheet = await readFile(resolve(projectRoot, 'src/app/styles.css'), 'utf8');

    expect(stylesheet).toContain('--state-normal: #c6d2de;');
    expect(stylesheet).toContain('--state-de-energized: #6e8296;');
    expect(stylesheet).toContain('--state-energized: #3fe08f;');
    expect(stylesheet).toContain('--state-running: #25c2d6;');
    expect(stylesheet).toContain('--selection: #b7c4d2;');
    expect(stylesheet).not.toContain('--state-selected:');
  });

  it('keeps the canvas dark-only, fixed, and form-aware', async () => {
    const stylesheet = await readFile(resolve(projectRoot, 'src/app/styles.css'), 'utf8');
    const diagram = await readFile(
      resolve(projectRoot, 'src/app/components/StudioDiagram.tsx'),
      'utf8',
    );
    const colorwayBlocks = stylesheet.match(/:root\[data-theme-family[^}]+\}/g) ?? [];

    expect(stylesheet).not.toContain("data-resolved-appearance='light'");
    expect(colorwayBlocks).not.toHaveLength(0);
    for (const block of colorwayBlocks) {
      expect(block).not.toMatch(/(?:--diagram-(background|line|bus)|--grid-line)\s*:/);
    }
    expect(stylesheet).toContain('fill: url(#unavailable-hatch);');
    expect(diagram).toContain('patternTransform="rotate(45)"');
    expect(stylesheet).toContain("[data-state='paused']");
    expect(stylesheet).toContain("[data-active='true']");
  });
});
