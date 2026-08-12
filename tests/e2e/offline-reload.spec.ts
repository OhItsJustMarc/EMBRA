import { inflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';

const colorways = [
  { id: 'verdant-alloy', label: 'Verdant Alloy' },
  { id: 'command-gold', label: 'Command Gold' },
  { id: 'emerald-signal', label: 'Emerald Signal' },
  { id: 'polar-crystal', label: 'Polar Crystal' },
  { id: 'tungsten-gold', label: 'Tungsten Gold' },
  { id: 'azure-lab', label: 'Azure Lab' },
  { id: 'arc-violet', label: 'Arc Violet' },
  { id: 'crimson-steel', label: 'Crimson Steel' },
  { id: 'neon-pulse', label: 'Neon Pulse' },
  { id: 'indigo-command', label: 'Indigo Command' },
] as const;

const operationalTokenNames = [
  '--state-normal',
  '--state-warning',
  '--state-alarm',
  '--state-trip',
  '--state-manual',
  '--state-unavailable',
  '--state-bad-data',
  '--state-energized',
  '--state-running',
  '--state-de-energized',
  '--selection',
] as const;

const canvasTokenNames = [
  '--diagram-background',
  '--diagram-line',
  '--diagram-line-muted',
  '--diagram-bus',
  '--grid-line',
  '--diagram-node-surface',
  '--diagram-symbol-surface',
  '--diagram-text-primary',
  '--diagram-text-secondary',
  '--diagram-text-muted',
] as const;

interface DecodedPng {
  readonly width: number;
  readonly height: number;
  readonly bytesPerPixel: number;
  readonly pixels: Buffer;
}

function decodeChromiumPng(png: Buffer): DecodedPng {
  const signature = '89504e470d0a1a0a';

  if (png.subarray(0, 8).toString('hex') !== signature) {
    throw new Error('Expected a PNG screenshot.');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bytesPerPixel = 0;
  const idatChunks: Buffer[] = [];

  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.subarray(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const data = png.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const bitDepth = data.readUInt8(8);
      const colorType = data.readUInt8(9);
      const interlace = data.readUInt8(12);

      if (bitDepth !== 8 || ![2, 6].includes(colorType) || interlace !== 0) {
        throw new Error('Expected Chromium to provide a non-interlaced 8-bit RGB or RGBA PNG.');
      }

      bytesPerPixel = colorType === 6 ? 4 : 3;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }

    offset = dataEnd + 4;
  }

  const stride = width * bytesPerPixel;
  const filtered = inflateSync(Buffer.concat(idatChunks));
  const pixels = Buffer.alloc(stride * height);
  let sourceOffset = 0;

  const paeth = (left: number, above: number, upperLeft: number): number => {
    const estimate = left + above - upperLeft;
    const leftDistance = Math.abs(estimate - left);
    const aboveDistance = Math.abs(estimate - above);
    const upperLeftDistance = Math.abs(estimate - upperLeft);

    return leftDistance <= aboveDistance && leftDistance <= upperLeftDistance
      ? left
      : aboveDistance <= upperLeftDistance
        ? above
        : upperLeft;
  };

  for (let row = 0; row < height; row += 1) {
    const filter = filtered[sourceOffset++];
    const targetOffset = row * stride;

    for (let column = 0; column < stride; column += 1) {
      const encoded = filtered[sourceOffset++]!;
      const left = column >= bytesPerPixel ? pixels[targetOffset + column - bytesPerPixel]! : 0;
      const above = row > 0 ? pixels[targetOffset - stride + column]! : 0;
      const upperLeft =
        row > 0 && column >= bytesPerPixel
          ? pixels[targetOffset - stride + column - bytesPerPixel]!
          : 0;
      const predictor =
        filter === 0
          ? 0
          : filter === 1
            ? left
            : filter === 2
              ? above
              : filter === 3
                ? Math.floor((left + above) / 2)
                : filter === 4
                  ? paeth(left, above, upperLeft)
                  : (() => {
                      throw new Error(`Unsupported PNG filter ${filter}.`);
                    })();

      pixels[targetOffset + column] = (encoded + predictor) & 0xff;
    }
  }

  return { width, height, bytesPerPixel, pixels };
}

function comparePngs(
  left: DecodedPng,
  right: DecodedPng,
): {
  readonly dimensionsMatch: boolean;
  readonly mismatchedPixels: number;
  readonly differenceBounds: readonly [number, number, number, number] | null;
  readonly firstDifference: readonly [number, number, number, number, number] | null;
} {
  if (
    left.width !== right.width ||
    left.height !== right.height ||
    left.bytesPerPixel !== right.bytesPerPixel
  ) {
    return {
      dimensionsMatch: false,
      mismatchedPixels: -1,
      differenceBounds: null,
      firstDifference: null,
    };
  }

  let mismatchedPixels = 0;
  let minX = left.width;
  let minY = left.height;
  let maxX = -1;
  let maxY = -1;
  let firstDifference: readonly [number, number, number, number, number] | null = null;

  for (let pixel = 0; pixel < left.width * left.height; pixel += 1) {
    const offset = pixel * left.bytesPerPixel;
    let differs = false;

    for (let channel = 0; channel < left.bytesPerPixel; channel += 1) {
      if (left.pixels[offset + channel] !== right.pixels[offset + channel]) {
        differs = true;
        break;
      }
    }

    if (differs) {
      mismatchedPixels += 1;
      const x = pixel % left.width;
      const y = Math.floor(pixel / left.width);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      firstDifference ??= [
        x,
        y,
        left.pixels[offset]!,
        left.pixels[offset + 1]!,
        left.pixels[offset + 2]!,
      ];
    }
  }

  return {
    dimensionsMatch: true,
    mismatchedPixels,
    differenceBounds: firstDifference === null ? null : [minX, minY, maxX, maxY],
    firstDifference,
  };
}

function contrastRatio(foreground: string, background: string): number {
  const parse = (value: string): readonly [number, number, number] => {
    const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value.trim());

    if (match === null) {
      throw new Error(`Expected a six-digit color token, received ${value}.`);
    }

    const [, red, green, blue] = match;
    if (red === undefined || green === undefined || blue === undefined) {
      throw new Error(`Expected three color channels, received ${value}.`);
    }

    return [Number.parseInt(red, 16), Number.parseInt(green, 16), Number.parseInt(blue, 16)];
  };
  const luminance = (color: readonly [number, number, number]): number => {
    const [red, green, blue] = color.map((channel) => {
      const normalized = channel / 255;

      return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];

    return red * 0.2126 + green * 0.7152 + blue * 0.0722;
  };

  const first = luminance(parse(foreground));
  const second = luminance(parse(background));

  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

async function expectLongLabelsWithinNodeBoundaries(page: Page): Promise<void> {
  const contained = await page.locator('[data-equipment-node]').evaluateAll((nodes) =>
    nodes.map((node) => {
      const labelBoundary = node.querySelector<SVGGraphicsElement>('[data-node-label-boundary]');
      const labelBounds = labelBoundary?.getBBox();
      const textNodes = Array.from(
        node.querySelectorAll<SVGGraphicsElement>(
          '.schematic-node__tag, .schematic-node__name, .schematic-node__state, .schematic-node__measurement',
        ),
      );

      return (
        labelBounds !== undefined &&
        textNodes.every((textNode) => {
          const textBounds = textNode.getBBox();

          return (
            textBounds.x >= labelBounds.x &&
            textBounds.y >= labelBounds.y &&
            textBounds.x + textBounds.width <= labelBounds.x + labelBounds.width &&
            textBounds.y + textBounds.height <= labelBounds.y + labelBounds.height
          );
        })
      );
    }),
  );

  expect(contained).not.toHaveLength(0);
  expect(contained.every(Boolean)).toBe(true);
}

async function expectNodesDoNotOverlap(page: Page): Promise<void> {
  const hasOverlap = await page.locator('[data-equipment-node]').evaluateAll((nodes) => {
    const bounds = nodes.map((node) => (node as SVGGraphicsElement).getBBox());

    return bounds.some((first, firstIndex) =>
      bounds.slice(firstIndex + 1).some((second) => {
        const horizontalOverlap =
          first.x < second.x + second.width && first.x + first.width > second.x;
        const verticalOverlap =
          first.y < second.y + second.height && first.y + first.height > second.y;

        return horizontalOverlap && verticalOverlap;
      }),
    );
  });

  expect(hasOverlap).toBe(false);
}

async function openSettings(page: Page) {
  const settings = page.getByRole('button', { name: 'Settings' });
  const panel = page.getByRole('dialog', { name: 'Display and interaction settings' });

  if ((await panel.count()) === 0) {
    await settings.click();
  }
  await expect(panel).toBeVisible();
  return panel;
}

async function closeSettings(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Display and interaction settings' })).toHaveCount(
    0,
  );
}

async function runNominalTransferFromHmi(page: Page): Promise<void> {
  const timeline = page.getByTestId('timeline-scroll-region');
  const time = page.getByTestId('simulation-time');

  await page.getByRole('button', { name: 'Utility loss' }).click();
  await expect(page.getByText('UPS on battery', { exact: true })).toBeVisible();
  await expect(page.getByText('VALIDATING_UTILITY_LOSS', { exact: true })).toBeVisible();
  await expect(time).toHaveText('00:00:00');
  await page.getByRole('button', { name: 'Run', exact: true }).click();

  await expect(timeline).toContainText('Generator START_REQUESTED');
  await expect(timeline).toContainText('Generator CRANKING');
  await expect(timeline).toContainText('Generator STABILIZING');
  await expect(timeline).toContainText('Generator AVAILABLE');
  await expect(timeline).toContainText('MAIN-A motion complete');
  await expect(timeline).toContainText('Transfer VALIDATING_MAIN_OPEN');
  await expect(timeline).toContainText('GEN-BREAKER-A motion complete');
  await expect(timeline).toContainText('Generator LOADED');
  await expect(timeline).toContainText('UPS ONLINE');
  await expect(timeline).toContainText('Transfer COMPLETE');
  await expect(time).not.toHaveText('00:00:00');
  await expect(page.getByText('COMPLETE', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Pause', exact: true }).click();
}

test('navigates between Electrical and Mechanical Studios', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByTestId('header-studio')).toHaveText('Electrical Studio');
  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await expect(page.getByTestId('header-studio')).toHaveText('Mechanical Studio');
  await expect(page.getByRole('button', { name: 'Mechanical Studio' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('serves the live Phase 5 integrated-scenario HMI from the Vite production preview', async ({
  page,
}) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Electrical Studio schematic' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(page.getByTestId('colorway-selector')).toHaveCount(0);
  await expect(page.getByTestId('appearance-selector')).toHaveCount(0);
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Utility A');
  await expect(page.getByTestId('faceplate-operating-state')).toBeVisible();
  await expect(page.locator('[data-build-marker="phase-5-integrated-scenario"]')).toBeVisible();
  await expect(page.getByRole('contentinfo', { name: 'Application release status' })).toContainText(
    'Offline training release candidate',
  );
  await expect(page.getByText(/EMMA/i)).toHaveCount(0);
});

test('offers the ten dark colorways without an appearance preference', async ({ page }) => {
  await page.goto('/');
  await openSettings(page);

  const colorwaySelector = page.getByTestId('colorway-selector');
  await expect(colorwaySelector).toHaveValue('command-gold');
  await expect(colorwaySelector.locator('option')).toHaveCount(10);
  await expect(colorwaySelector.locator('option')).toHaveText(
    colorways.map((colorway) => colorway.label),
  );
  await expect(page.getByTestId('appearance-selector')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-appearance-preference', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'dark');

  for (const colorway of colorways) {
    await expect(colorwaySelector.locator(`option[value="${colorway.id}"]`)).toHaveCount(1);
  }
});

test('selects every dark colorway, applies root attributes, and keeps operational tokens fixed', async ({
  page,
}) => {
  await page.goto('/');
  await openSettings(page);
  const colorwaySelector = page.getByTestId('colorway-selector');
  const initialOperationalTokens = await page.evaluate((tokenNames) => {
    const styles = getComputedStyle(document.documentElement);
    return Object.fromEntries(
      tokenNames.map((name) => [name, styles.getPropertyValue(name).trim()]),
    );
  }, operationalTokenNames);
  const initialCanvasTokens = await page.evaluate((tokenNames) => {
    const styles = getComputedStyle(document.documentElement);
    return Object.fromEntries(
      tokenNames.map((name) => [name, styles.getPropertyValue(name).trim()]),
    );
  }, canvasTokenNames);
  const markStructureColors = new Set<string>();
  const markTerminalColors = new Set<string>();

  for (const colorway of colorways) {
    await colorwaySelector.selectOption(colorway.id);
    await expect(page.locator('html')).toHaveAttribute('data-theme-family', colorway.id);
    await expect(page.locator('html')).toHaveAttribute('data-appearance-preference', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'dark');
    await expect(colorwaySelector).toHaveValue(colorway.id);

    const themeState = await page.evaluate(
      ({ canvasNames, stateNames }) => {
        const rootStyles = getComputedStyle(document.documentElement);
        const resolveColor = (value: string): string => {
          const probe = document.createElement('span');
          probe.style.color = value;
          document.body.append(probe);
          const color = getComputedStyle(probe).color;
          probe.remove();
          return color;
        };

        return {
          operationalTokens: Object.fromEntries(
            stateNames.map((name) => [name, rootStyles.getPropertyValue(name).trim()]),
          ),
          canvasTokens: Object.fromEntries(
            canvasNames.map((name) => [name, rootStyles.getPropertyValue(name).trim()]),
          ),
          header: getComputedStyle(document.querySelector<HTMLElement>('.hmi-header')!)
            .backgroundColor,
          navigation: getComputedStyle(document.querySelector<HTMLElement>('.studio-navigation')!)
            .backgroundColor,
          inspector: getComputedStyle(document.querySelector<HTMLElement>('.equipment-faceplate')!)
            .backgroundColor,
          selector: getComputedStyle(
            document.querySelector<HTMLSelectElement>('#colorway-preference')!,
          ).backgroundColor,
          controls: getComputedStyle(
            document.querySelector<HTMLButtonElement>('.diagram-controls button')!,
          ).backgroundColor,
          viewport: getComputedStyle(document.querySelector<HTMLElement>('.diagram-viewport')!)
            .backgroundColor,
          canvasFill: getComputedStyle(document.querySelector<SVGRectElement>('.schematic-canvas')!)
            .fill,
          mark: (() => {
            const rects = Array.from(
              document.querySelectorAll<SVGRectElement>('[data-testid="embra-mark"] rect'),
            );

            return {
              structure: getComputedStyle(rects[0]!).fill,
              terminal: getComputedStyle(rects.at(-1)!).fill,
              expectedStructure: resolveColor(rootStyles.getPropertyValue('--brand-structure')),
              expectedTerminal: resolveColor(rootStyles.getPropertyValue('--brand-terminal')),
            };
          })(),
          surfaceOne: resolveColor(rootStyles.getPropertyValue('--surface-1')),
          surfaceThree: resolveColor(rootStyles.getPropertyValue('--surface-3')),
          diagramBackground: resolveColor(rootStyles.getPropertyValue('--diagram-background')),
        };
      },
      { canvasNames: canvasTokenNames, stateNames: operationalTokenNames },
    );

    expect(themeState.operationalTokens).toEqual(initialOperationalTokens);
    expect(themeState.canvasTokens).toEqual(initialCanvasTokens);
    expect(themeState.header).toBe(themeState.surfaceOne);
    expect(themeState.navigation).toBe(themeState.surfaceOne);
    expect(themeState.inspector).toBe(themeState.surfaceOne);
    expect(themeState.selector).toBe(themeState.surfaceThree);
    expect(themeState.controls).not.toBe(themeState.surfaceThree);
    expect(themeState.viewport).toBe(themeState.diagramBackground);
    expect(themeState.canvasFill).toBe(themeState.diagramBackground);
    expect(themeState.mark.structure).toBe(themeState.mark.expectedStructure);
    expect(themeState.mark.terminal).toBe(themeState.mark.expectedTerminal);
    markStructureColors.add(themeState.mark.structure);
    markTerminalColors.add(themeState.mark.terminal);
  }

  expect(markStructureColors.size).toBeGreaterThan(1);
  expect(markTerminalColors.size).toBe(1);
});

test('keeps the selected engineering canvas pixel-identical across colorways', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await page.getByRole('button', { name: /select generator a/i }).click();

  const diagram = page.getByTestId('electrical-diagram');
  const readCanvasStyles = () =>
    diagram.evaluate((svg) =>
      Array.from(svg.querySelectorAll<SVGElement>('*')).map((element) => {
        const style = getComputedStyle(element);
        return [
          element.tagName,
          element.getAttribute('class'),
          style.color,
          style.fill,
          style.stroke,
          style.opacity,
          style.visibility,
          style.strokeDasharray,
          style.strokeWidth,
        ].join('|');
      }),
    );
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  const commandGoldStyles = await readCanvasStyles();
  const diagramBounds = await diagram.boundingBox();
  expect(diagramBounds).not.toBeNull();
  await page.mouse.move(diagramBounds!.x + 8, diagramBounds!.y + 8);
  const canvasClip = {
    x: diagramBounds!.x + 1,
    y: diagramBounds!.y + 1,
    width: diagramBounds!.width - 2,
    height: diagramBounds!.height - 2,
  };
  const commandGoldCanvas = await page.screenshot({ clip: canvasClip, animations: 'disabled' });

  await openSettings(page);
  await page.getByTestId('colorway-selector').selectOption('crimson-steel');
  await closeSettings(page);

  await page.evaluate(async () => {
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  const crimsonSteelStyles = await readCanvasStyles();
  expect(crimsonSteelStyles).toEqual(commandGoldStyles);
  await page.mouse.move(diagramBounds!.x + 8, diagramBounds!.y + 8);
  const crimsonSteelCanvas = await page.screenshot({ clip: canvasClip, animations: 'disabled' });
  expect(
    comparePngs(decodeChromiumPng(crimsonSteelCanvas), decodeChromiumPng(commandGoldCanvas)),
  ).toEqual({
    dimensionsMatch: true,
    mismatchedPixels: 0,
    differenceBounds: null,
    firstDifference: null,
  });
});

test('uses fixed semantic state colors, neutral chrome, and unavailable form cues', async ({
  page,
}) => {
  await page.goto('/');

  const initialColors = await page.evaluate(() => {
    const styles = getComputedStyle(document.documentElement);
    const resolve = (value: string): string => {
      const probe = document.createElement('span');
      probe.style.color = value;
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    };

    return {
      normal: styles.getPropertyValue('--state-normal').trim(),
      deEnergized: styles.getPropertyValue('--state-de-energized').trim(),
      energized: resolve(styles.getPropertyValue('--state-energized')),
      running: resolve(styles.getPropertyValue('--state-running')),
      pausedReadout: getComputedStyle(
        document.querySelector<HTMLElement>('[data-testid="simulation-status"]')!,
      ).color,
      clearAlarmReadout: getComputedStyle(
        document.querySelector<HTMLElement>('[data-testid="header-alarm-count"]')!,
      ).color,
      warning: resolve(styles.getPropertyValue('--state-warning-text')),
    };
  });

  expect(initialColors.normal).toBe('#c6d2de');
  expect(initialColors.deEnergized).toBe('#6e8296');
  expect(initialColors.energized).not.toBe(initialColors.running);
  expect(initialColors.pausedReadout).not.toBe(initialColors.energized);
  expect(initialColors.clearAlarmReadout).not.toBe(initialColors.warning);

  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(page.getByTestId('simulation-status')).toHaveAttribute('data-state', 'running');
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  const runningReadout = await page
    .getByTestId('simulation-status')
    .evaluate((element) => getComputedStyle(element).color);
  expect(runningReadout).not.toBe(initialColors.energized);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();

  await page.getByRole('button', { name: 'Utility loss' }).click();
  const utility = page.getByTestId('equipment-symbol-UTILITY-A');
  await expect(utility).toHaveClass(/schematic-node--unavailable/);
  await expect(page.getByTestId('header-alarm-count')).toHaveAttribute('data-active', 'true');

  const unavailableForm = await utility.evaluate((node) => {
    const svgNode = node as SVGGraphicsElement;
    const plate = node.querySelector<SVGRectElement>('.schematic-node__label-plate');
    const pattern = svgNode.ownerSVGElement?.querySelector<SVGPatternElement>('#unavailable-hatch');

    return {
      hatchTransform: pattern?.getAttribute('patternTransform'),
      hasHatchBackground: pattern?.querySelector('.unavailable-hatch__background') !== null,
      hasHatchLine: pattern?.querySelector('.unavailable-hatch__line') !== null,
      plateFill: plate === null ? '' : getComputedStyle(plate).fill,
      symbolOpacity: getComputedStyle(node.querySelector<SVGGElement>('.schematic-symbol')!)
        .opacity,
    };
  });

  expect(unavailableForm.hatchTransform).toBe('rotate(45)');
  expect(unavailableForm.hasHatchBackground).toBe(true);
  expect(unavailableForm.hasHatchLine).toBe(true);
  expect(unavailableForm.plateFill).toContain('unavailable-hatch');
  expect(unavailableForm.symbolOpacity).toBe('0.55');
});

test('keeps the compact EMBRA header without changing live operational state', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1200 });
  await page.goto('/');
  await page.getByRole('button', { name: /select generator a/i }).click();
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  const path = page.locator('[data-connection-id="utility-main"]');
  await expect(path).toHaveAttribute('data-motion-state', 'active');

  const geometry = await page.locator('.hmi-header').evaluate((header) => {
    const readouts = header.querySelector<HTMLElement>('.hmi-header__readouts');
    const controls = Array.from(
      header.querySelectorAll<HTMLElement>('select, .run-controls button'),
    );
    if (readouts === null || controls.length === 0) {
      throw new Error('The required operational header controls are missing.');
    }
    const headerBounds = header.getBoundingClientRect();

    return {
      hasEmbraMark: header.querySelector('[data-testid="embra-mark"]') !== null,
      text: header.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      controlsInHeader: controls.every((control) => {
        const bounds = control.getBoundingClientRect();
        return bounds.left >= headerBounds.left && bounds.right <= headerBounds.right;
      }),
      noPageOverflow: document.documentElement.scrollWidth <= window.innerWidth,
    };
  });

  expect(geometry.hasEmbraMark).toBe(true);
  expect(geometry.text).toContain('EMBRA');
  expect(geometry.controlsInHeader).toBe(true);
  expect(geometry.noPageOverflow).toBe(true);
  await openSettings(page);
  await page.getByTestId('interaction-selector').selectOption('touch');
  await closeSettings(page);
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');
  await expect(path).toHaveAttribute('data-motion-state', 'active');
  await page.screenshot({ path: testInfo.outputPath('unbranded-header-touch-1920x1200.png') });
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
});

test('keeps primary and secondary text readable in every resolved colorway', async ({ page }) => {
  await page.goto('/');
  await openSettings(page);
  const colorwaySelector = page.getByTestId('colorway-selector');

  for (const colorway of colorways) {
    await colorwaySelector.selectOption(colorway.id);

    const tokens = await page.evaluate(() => {
      const styles = getComputedStyle(document.documentElement);

      return {
        canvas: styles.getPropertyValue('--canvas'),
        surface: styles.getPropertyValue('--surface-1'),
        primary: styles.getPropertyValue('--text-primary'),
        secondary: styles.getPropertyValue('--text-secondary'),
        muted: styles.getPropertyValue('--text-muted'),
      };
    });

    expect(contrastRatio(tokens.primary, tokens.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(tokens.primary, tokens.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(tokens.secondary, tokens.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(tokens.muted, tokens.surface)).toBeGreaterThanOrEqual(3);
  }
});

test('persists the colorway while rendering dark regardless of system preference', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await openSettings(page);

  const colorwaySelector = page.getByTestId('colorway-selector');
  await colorwaySelector.focus();
  await page.keyboard.press('End');
  await expect(colorwaySelector).toHaveValue('indigo-command');
  await expect(page.locator('html')).toHaveAttribute('data-theme-family', 'indigo-command');
  await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'dark');

  await page.waitForTimeout(100);
  await page.reload();
  await openSettings(page);
  await expect(colorwaySelector).toHaveValue('indigo-command');

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-appearance-preference', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme-family', 'indigo-command');
  await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'dark');
});

test('migrates a retired combined preset into neutral preferences and removes the obsolete value', async ({
  page,
}) => {
  await page.goto('/');
  await expect
    .poll(async () => {
      return page.evaluate(async () => {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open('critical-facilities-lab', 1);
          request.addEventListener('success', () => resolve(request.result));
          request.addEventListener('error', () => reject(request.error));
        });
        const transaction = database.transaction('preferences', 'readonly');
        const preferences = transaction.objectStore('preferences');
        const read = (key: string): Promise<unknown> =>
          new Promise((resolve, reject) => {
            const request = preferences.get(key);
            request.addEventListener('success', () => resolve(request.result));
            request.addEventListener('error', () => reject(request.error));
          });
        const result = await Promise.all([
          read('phase-1.theme-preference'),
          read('phase-3.colorway-preference'),
          read('phase-3.appearance-preference'),
        ]);
        database.close();
        return result;
      });
    })
    .toEqual([undefined, 'command-gold', 'dark']);

  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('critical-facilities-lab', 1);
      request.addEventListener('success', () => resolve(request.result));
      request.addEventListener('error', () => reject(request.error));
    });
    const transaction = database.transaction('preferences', 'readwrite');
    const preferences = transaction.objectStore('preferences');
    preferences.clear();
    preferences.put('matrix-dark', 'phase-1.theme-preference');
    await new Promise<void>((resolve, reject) => {
      transaction.addEventListener('complete', () => resolve());
      transaction.addEventListener('error', () => reject(transaction.error));
    });
    database.close();
  });

  await page.reload();
  await openSettings(page);
  await expect(page.getByTestId('colorway-selector')).toHaveValue('command-gold');
  await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'dark');

  const readStoredPreferences = (): Promise<unknown[]> =>
    page.evaluate(async () => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('critical-facilities-lab', 1);
        request.addEventListener('success', () => resolve(request.result));
        request.addEventListener('error', () => reject(request.error));
      });
      const transaction = database.transaction('preferences', 'readonly');
      const preferences = transaction.objectStore('preferences');
      const read = (key: string): Promise<unknown> =>
        new Promise((resolve, reject) => {
          const request = preferences.get(key);
          request.addEventListener('success', () => resolve(request.result));
          request.addEventListener('error', () => reject(request.error));
        });
      const result = await Promise.all([
        read('phase-1.theme-preference'),
        read('phase-3.colorway-preference'),
        read('phase-3.appearance-preference'),
      ]);
      database.close();
      return result;
    });

  await expect.poll(readStoredPreferences).toEqual([undefined, 'command-gold', 'dark']);
});

test('changes colorway without changing live simulation, equipment selection, or electrical path state', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /select generator a/i }).click();
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');

  const utilityMain = page.locator('[data-connection-id="utility-main"]');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(utilityMain).toHaveAttribute('data-motion-state', 'active');
  const beforeThemeChange = await utilityMain.getAttribute('data-motion-state');

  await openSettings(page);
  await page.getByTestId('colorway-selector').selectOption('indigo-command');
  await closeSettings(page);

  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');
  await expect(utilityMain).toHaveAttribute('data-motion-state', beforeThemeChange ?? 'active');
  await expect(page.locator('html')).toHaveAttribute('data-theme-family', 'indigo-command');
  await expect(page.locator('html')).toHaveAttribute('data-motion-mode', 'full');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
});

test('captures representative neutral colorways without label overflow', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await openSettings(page);
  const colorwaySelector = page.getByTestId('colorway-selector');
  const captures = colorways.map((colorway) => colorway.id);

  for (const colorway of captures) {
    await colorwaySelector.selectOption(colorway);
    await expect(page.locator('html')).toHaveAttribute('data-theme-family', colorway);
    await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'dark');
    await expectLongLabelsWithinNodeBoundaries(page);
    await expect(
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).resolves.toBe(true);
    await closeSettings(page);
    await page.screenshot({
      path: testInfo.outputPath(`${colorway}-dark-electrical.png`),
    });
    await openSettings(page);
  }
  await closeSettings(page);

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'dark');
  await page.screenshot({ path: testInfo.outputPath('indigo-command-dark.png') });
  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await expectLongLabelsWithinNodeBoundaries(page);
  await page.screenshot({ path: testInfo.outputPath('indigo-command-mechanical.png') });
});

test('captures selected, energized, alarm-warning, and live zero-flow operational views', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');

  await page.getByRole('button', { name: /select generator a/i }).click();
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');
  await page.screenshot({ path: testInfo.outputPath('selected-equipment.png') });

  const utilityMain = page.locator('[data-connection-id="utility-main"]');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(utilityMain).toHaveAttribute('data-motion-state', 'active');
  await page.screenshot({ path: testInfo.outputPath('energized-electrical-motion.png') });

  await page.getByRole('button', { name: 'Utility loss' }).click();
  const alarms = page.getByRole('region', { name: 'Active alarms' });
  await expect(alarms.getByText('Utility source unavailable', { exact: true })).toBeVisible();
  await expect(alarms.getByText('UPS on battery', { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('alarm-and-warning.png') });

  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await expect(page.locator('[data-medium="fluid"] .connection__motion')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('mechanical-zero-flow.png') });
});

test('updates the live electrical faceplate when equipment is selected', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: /select generator a/i }).click();
  const faceplate = page.getByTestId('inspector-panel');
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');
  await expect(faceplate.getByText('Automatic standby')).toBeVisible();
  await expect(faceplate.getByText('Live kernel snapshot')).toBeVisible();
  await faceplate.getByRole('tab', { name: 'Interlocks' }).click();
  await expect(faceplate.getByText('Permissives')).toBeVisible();
  await faceplate.getByRole('tab', { name: 'Commands' }).click();
  await expect(faceplate.getByRole('button', { name: 'Start Generator A' })).toBeVisible();
});

test('visually identifies existing faceplate state divergences without changing live state', async ({
  page,
}, testInfo) => {
  const stateCell = (field: 'commanded' | 'physical' | 'indicated' | 'controller-observed') =>
    page.getByTestId(`faceplate-state-${field}`);
  const inspector = page.getByTestId('inspector-panel');

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await page.getByRole('button', { name: /select ups a/i }).click();

  await expect(page.getByTestId('faceplate-divergence-summary')).toHaveCount(0);
  await expect(stateCell('commanded')).toHaveAttribute('data-divergent', 'false');
  await expect(stateCell('physical')).toHaveAttribute('data-divergent', 'false');
  await page.screenshot({ path: testInfo.outputPath('pass3-electrical-agreement-1920x1080.png') });

  await page.getByRole('button', { name: /select main breaker a/i }).click();
  await inspector.getByRole('tab', { name: 'Commands' }).click();
  await inspector.getByRole('button', { name: 'Open', exact: true }).click();
  await inspector.getByRole('tab', { name: 'Overview' }).click();

  const divergenceSummary = page.getByTestId('faceplate-divergence-summary');
  await expect(divergenceSummary).toContainText('Divergence');
  await expect(divergenceSummary).toContainText('Commanded differs from Physical');
  await expect(stateCell('commanded')).toHaveAttribute('data-divergent', 'true');
  await expect(stateCell('physical')).toHaveAttribute('data-divergent', 'true');
  await expect(stateCell('indicated')).toHaveAttribute('data-divergent', 'false');
  await expect(stateCell('controller-observed')).toHaveAttribute('data-divergent', 'false');
  await page.screenshot({
    path: testInfo.outputPath('pass3-electrical-commanded-physical-1920x1080.png'),
  });

  for (const viewport of [
    { name: '1280x800', width: 1280, height: 800 },
    { name: '1920x1200-touch', width: 1920, height: 1200 },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    if (viewport.name.endsWith('touch')) {
      await openSettings(page);
      await page.getByTestId('interaction-selector').selectOption('touch');
      await closeSettings(page);
      await expect(page.locator('html')).toHaveAttribute('data-interaction-mode', 'touch');
    }

    const geometry = await inspector.evaluate((element) => {
      const summary = element.querySelector<HTMLElement>(
        '[data-testid="faceplate-divergence-summary"]',
      );
      return {
        inspectorFits: element.scrollWidth <= element.clientWidth + 1,
        pageFits: document.documentElement.scrollWidth <= window.innerWidth,
        summaryFits: summary !== null && summary.scrollWidth <= summary.clientWidth + 1,
      };
    });
    expect(geometry.inspectorFits).toBe(true);
    expect(geometry.pageFits).toBe(true);
    expect(geometry.summaryFits).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`pass3-electrical-${viewport.name}.png`) });
  }

  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await page.getByRole('button', { name: /select control valve/i }).click();
  await page.getByRole('button', { name: 'Valve false indication' }).click();

  await expect(divergenceSummary).toContainText('Physical differs from Indicated');
  await expect(stateCell('commanded')).toHaveAttribute('data-divergent', 'false');
  await expect(stateCell('physical')).toHaveAttribute('data-divergent', 'true');
  await expect(stateCell('indicated')).toHaveAttribute('data-divergent', 'true');
  await expect(stateCell('controller-observed')).toHaveAttribute('data-divergent', 'false');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath('pass3-mechanical-valve-1920x1080.png') });
});

test('renders the operator-first faceplate shell without changing the live equipment projection', async ({
  page,
}, testInfo) => {
  const configurations = [
    { name: 'operator-faceplate-1280x800-expanded', width: 1280, height: 800, collapsed: false },
    { name: 'operator-faceplate-1280x800-collapsed', width: 1280, height: 800, collapsed: true },
    { name: 'operator-faceplate-1536x864-expanded', width: 1536, height: 864, collapsed: false },
    { name: 'operator-faceplate-1920x1080-expanded', width: 1920, height: 1080, collapsed: false },
    { name: 'operator-faceplate-1920x1080-collapsed', width: 1920, height: 1080, collapsed: true },
    { name: 'operator-faceplate-1920x1200-expanded', width: 1920, height: 1200, collapsed: false },
  ];

  for (const configuration of configurations) {
    await page.setViewportSize({ width: configuration.width, height: configuration.height });
    await page.goto('/');
    await page.getByRole('button', { name: /select ups a/i }).click();

    const inspector = page.getByTestId('inspector-panel');
    if (configuration.collapsed) {
      await page.getByRole('button', { name: 'Collapse equipment inspector' }).click();
      await expect(inspector).toHaveAttribute('data-state', 'collapsed');
      await expect(inspector.getByRole('button', { name: 'Expand equipment inspector' })).toHaveCSS(
        'min-height',
        '0px',
      );
      const collapsedGeometry = await inspector.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        const diagram = document.querySelector<HTMLElement>('.diagram-panel--electrical');

        return {
          targetIsTouchViable: bounds.width >= 44 && bounds.height >= 44,
          diagramDoesNotOverlap:
            diagram !== null && diagram.getBoundingClientRect().right <= bounds.left + 1,
          pageHasOverflow: document.documentElement.scrollWidth > window.innerWidth,
        };
      });
      expect(collapsedGeometry.targetIsTouchViable).toBe(true);
      expect(collapsedGeometry.diagramDoesNotOverlap).toBe(true);
      expect(collapsedGeometry.pageHasOverflow).toBe(false);
      await page.screenshot({ path: testInfo.outputPath(`${configuration.name}.png`) });
      continue;
    }

    await expect(inspector).toHaveAttribute('data-state', 'expanded');
    await expect(inspector.getByTestId('inspector-equipment-tag')).toHaveText('UPS-A');
    await expect(inspector.getByTestId('inspector-equipment-name')).toHaveText('UPS A');
    await expect(inspector.getByTestId('inspector-equipment-type')).toHaveText(
      'Uninterruptible power supply',
    );
    await expect(inspector.getByTestId('inspector-primary-state')).toHaveText('ONLINE');
    await expect(inspector.getByTestId('faceplate-operating-state')).toContainText(
      'NORMAL · ONLINE',
    );
    await expect(inspector.getByText('Equipment faceplate', { exact: true })).toHaveCount(0);
    await expect(inspector.getByText('Inspection detail', { exact: true })).toHaveCount(0);

    const matrix = inspector.getByTestId('faceplate-state-matrix');
    await expect(matrix.getByText('Commanded', { exact: true })).toBeVisible();
    await expect(matrix.getByText('Physical', { exact: true })).toBeVisible();
    await expect(matrix.getByText('Indicated', { exact: true })).toBeVisible();
    await expect(matrix.getByText('Controller observed', { exact: true })).toBeVisible();
    await expect(matrix.locator('dd')).toHaveText(['ONLINE', 'ONLINE', 'ONLINE', 'ONLINE']);
    await expect(inspector.getByTestId('faceplate-status-details')).toContainText('Control mode');
    await expect(inspector.locator('.faceplate-measurements')).toContainText('Battery reserve');
    await expect(inspector.getByRole('tab')).toHaveText([
      'Overview',
      'Commands',
      'Interlocks',
      'Alarms',
      'Trends',
    ]);

    const geometry = await inspector.evaluate((element) => {
      const tabs = Array.from(element.querySelectorAll<HTMLElement>('[role="tab"]'));
      const tabList = element.querySelector<HTMLElement>('[data-testid="faceplate-tabs"]');
      const matrix = element.querySelector<HTMLElement>('[data-testid="faceplate-state-matrix"]');
      const matrixCells = Array.from(matrix?.querySelectorAll<HTMLElement>(':scope > div') ?? []);
      const measurements = Array.from(
        element.querySelectorAll<HTMLElement>('.faceplate-measurements > div'),
      );
      const diagram = document.querySelector<HTMLElement>('.diagram-panel--electrical');
      const tabTops = tabs.map((tab) => tab.getBoundingClientRect().top);
      const matrixTops = matrixCells.map((cell) => cell.getBoundingClientRect().top);
      const matrixLefts = matrixCells.map((cell) => cell.getBoundingClientRect().left);

      return {
        faceplateHasNoHorizontalOverflow: element.scrollWidth <= element.clientWidth + 1,
        tabsHaveNoHorizontalOverflow:
          tabList !== null && tabList.scrollWidth <= tabList.clientWidth + 1,
        tabsStayOnOneLine: tabTops.length === 5 && Math.max(...tabTops) - Math.min(...tabTops) <= 1,
        tabLabelsDoNotWrap: tabs.every((tab) => getComputedStyle(tab).whiteSpace === 'nowrap'),
        matrixIsTwoByTwo:
          matrixCells.length === 4 &&
          new Set(matrixTops.map(Math.round)).size === 2 &&
          new Set(matrixLefts.map(Math.round)).size === 2,
        matrixCellsDoNotOverflow: matrixCells.every(
          (cell) => cell.scrollWidth <= cell.clientWidth + 1,
        ),
        measurementsAlignValuesRight: measurements.every((row) => {
          const label = row.querySelector<HTMLElement>('dt');
          const value = row.querySelector<HTMLElement>('dd');

          return (
            label !== null &&
            value !== null &&
            value.getBoundingClientRect().right >= label.getBoundingClientRect().right
          );
        }),
        collapseTargetIsTouchViable:
          (element.querySelector<HTMLElement>('.faceplate-toggle')?.getBoundingClientRect()
            .height ?? 0) >= 44,
        diagramDoesNotOverlap:
          diagram !== null &&
          diagram.getBoundingClientRect().right <= element.getBoundingClientRect().left + 1,
        pageHasOverflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });

    expect(geometry.faceplateHasNoHorizontalOverflow).toBe(true);
    expect(geometry.tabsHaveNoHorizontalOverflow).toBe(true);
    expect(geometry.tabsStayOnOneLine).toBe(true);
    expect(geometry.tabLabelsDoNotWrap).toBe(true);
    expect(geometry.matrixIsTwoByTwo).toBe(true);
    expect(geometry.matrixCellsDoNotOverflow).toBe(true);
    expect(geometry.measurementsAlignValuesRight).toBe(true);
    expect(geometry.collapseTargetIsTouchViable).toBe(true);
    expect(geometry.diagramDoesNotOverlap).toBe(true);
    expect(geometry.pageHasOverflow).toBe(false);
    await page.screenshot({ path: testInfo.outputPath(`${configuration.name}.png`) });
  }
});

test('collapses the equipment inspector into an accessible rail and restores it without state loss', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');

  await page.getByRole('button', { name: /select generator a/i }).click();
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  const inspector = page.getByTestId('inspector-panel');
  await inspector.getByRole('tab', { name: 'Interlocks' }).click();
  await expect(inspector.getByRole('tab', { name: 'Interlocks' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const diagram = page.locator('.diagram-panel');
  const motionPath = page.locator('[data-connection-id="utility-main"]');
  await expect(motionPath).toHaveAttribute('data-motion-state', 'active');
  const expandedInspector = await inspector.boundingBox();
  const expandedDiagram = await diagram.boundingBox();
  expect(expandedInspector).not.toBeNull();
  expect(expandedDiagram).not.toBeNull();
  expect(expandedInspector!.width).toBeGreaterThanOrEqual(340);
  expect(expandedInspector!.width).toBeLessThanOrEqual(420);
  await page.screenshot({ path: testInfo.outputPath('faceplate-expanded-1920x1080.png') });

  const collapse = page.getByRole('button', { name: 'Collapse equipment inspector' });
  await collapse.focus();
  await page.keyboard.press('Enter');
  await expect(inspector).toHaveAttribute('data-state', 'collapsed');
  await expect(inspector).toHaveAttribute('aria-label', 'Equipment inspector, collapsed');
  const expand = page.getByRole('button', { name: 'Expand equipment inspector' });
  await expect(expand).toBeFocused();
  await expect(expand).toHaveAttribute('aria-expanded', 'false');
  await expect(inspector.getByTestId('inspector-equipment-name')).toHaveCount(0);
  await expect(inspector.getByRole('tab')).toHaveCount(0);
  await expect(inspector).not.toContainText('GEN-A');
  await expect(inspector).not.toContainText('DE-ENERGIZED');
  await expect(page.getByTestId('electrical-diagram')).toHaveAttribute('data-zoom', '0.94');
  await expect(motionPath).toHaveAttribute('data-motion-state', 'active');

  const collapsedGeometry = await inspector.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const focusableDescendants = Array.from(
      element.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
      ),
    );
    const styles = Array.from(element.querySelectorAll<HTMLElement>('*')).map(
      (node) => getComputedStyle(node).writingMode,
    );

    return {
      width: bounds.width,
      height: bounds.height,
      scrollable: element.scrollHeight > element.clientHeight + 1,
      focusableDescendants: focusableDescendants.map((node) => node.getAttribute('aria-label')),
      hasVerticalText: styles.some((writingMode) => writingMode.startsWith('vertical')),
      pageHasOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
  expect(collapsedGeometry.width).toBeGreaterThanOrEqual(44);
  expect(collapsedGeometry.width).toBeLessThanOrEqual(60);
  expect(collapsedGeometry.height).toBeLessThanOrEqual(60);
  expect(collapsedGeometry.scrollable).toBe(false);
  expect(collapsedGeometry.focusableDescendants).toEqual(['Expand equipment inspector']);
  expect(collapsedGeometry.hasVerticalText).toBe(false);
  expect(collapsedGeometry.pageHasOverflow).toBe(false);

  const collapsedDiagram = await diagram.boundingBox();
  expect(collapsedDiagram).not.toBeNull();
  expect(collapsedDiagram!.width).toBeGreaterThan(expandedDiagram!.width + 200);
  await page.screenshot({ path: testInfo.outputPath('faceplate-collapsed-1920x1080.png') });

  await expand.click();
  await expect(inspector).toHaveAttribute('data-state', 'expanded');
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');
  await expect(inspector.getByRole('tab', { name: 'Interlocks' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(inspector.getByText('Controller context')).toBeVisible();
  await expect(page.getByTestId('electrical-diagram')).toHaveAttribute('data-zoom', '0.94');
  await expect(motionPath).toHaveAttribute('data-motion-state', 'active');
  const restoredDiagram = await diagram.boundingBox();
  expect(restoredDiagram).not.toBeNull();
  expect(restoredDiagram!.width).toBeLessThanOrEqual(expandedDiagram!.width + 1);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();

  for (const capture of [
    { name: 'faceplate-expanded-1920x1200.png', width: 1920, height: 1200, collapsed: false },
    { name: 'faceplate-collapsed-1920x1200.png', width: 1920, height: 1200, collapsed: true },
    { name: 'faceplate-collapsed-1536x864.png', width: 1536, height: 864, collapsed: true },
  ]) {
    await page.setViewportSize({ width: capture.width, height: capture.height });
    if (capture.collapsed) {
      await page.getByRole('button', { name: 'Collapse equipment inspector' }).click();
      await expect(inspector).toHaveAttribute('data-state', 'collapsed');
    }
    await page.screenshot({ path: testInfo.outputPath(capture.name) });
    if (capture.collapsed) {
      await page.getByRole('button', { name: 'Expand equipment inspector' }).click();
      await expect(inspector).toHaveAttribute('data-state', 'expanded');
      await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');
    }
  }
});

test('fits the Electrical one-line and keeps all faceplate tabs on one row as the inspector changes width', async ({
  page,
}, testInfo) => {
  const readElectricalLayout = async () =>
    page.getByTestId('inspector-panel').evaluate((inspector) => {
      const workspace = document.querySelector<HTMLElement>('.workspace-grid--electrical');
      const viewport = document.querySelector<HTMLElement>(
        '.diagram-panel--electrical .diagram-viewport',
      );
      const diagram = document.querySelector<SVGSVGElement>('[data-testid="electrical-diagram"]');
      const tabList = inspector.querySelector<HTMLElement>('[data-testid="faceplate-tabs"]');
      const tabs = Array.from(inspector.querySelectorAll<HTMLElement>('[role="tab"]'));

      if (workspace === null || viewport === null || diagram === null) {
        throw new Error('The Electrical workspace layout regions are missing.');
      }

      const viewportBounds = viewport.getBoundingClientRect();
      const diagramBounds = diagram.getBoundingClientRect();
      const tabTops = tabs.map((tab) => tab.getBoundingClientRect().top);

      return {
        viewportFitsDiagram: viewport.scrollWidth <= viewport.clientWidth + 1,
        diagramIsVisible:
          diagramBounds.left >= viewportBounds.left - 1 &&
          diagramBounds.right <= viewportBounds.right + 1,
        tabsFitHorizontally: tabList === null || tabList.scrollWidth <= tabList.clientWidth + 1,
        tabsStayOnOneRow: tabTops.length === 5 && Math.max(...tabTops) - Math.min(...tabTops) <= 1,
        tabLabelsDoNotWrap: tabs.every((tab) => getComputedStyle(tab).whiteSpace === 'nowrap'),
        tabWhiteSpace: tabs.map((tab) => getComputedStyle(tab).whiteSpace),
        tabLabelsFit: tabs.every((tab) => tab.scrollWidth <= tab.clientWidth + 1),
        tabMeasurements: tabs.map((tab) => ({
          label: tab.textContent,
          clientWidth: tab.clientWidth,
          scrollWidth: tab.scrollWidth,
        })),
        pageHasOverflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });

  for (const viewport of [
    { name: 'inspector-layout-1280x800', width: 1280, height: 800 },
    { name: 'inspector-layout-1920x1080', width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');

    const inspector = page.getByTestId('inspector-panel');
    const diagram = page.getByTestId('electrical-diagram');
    const tabs = inspector.getByRole('tab');
    await expect(inspector).toHaveAttribute('data-state', 'expanded');
    await expect(tabs).toHaveText(['Overview', 'Commands', 'Interlocks', 'Alarms', 'Trends']);

    const expanded = await readElectricalLayout();
    expect(expanded.viewportFitsDiagram).toBe(true);
    expect(expanded.diagramIsVisible).toBe(true);
    expect(expanded.tabsFitHorizontally).toBe(true);
    expect(expanded.tabsStayOnOneRow).toBe(true);
    expect(
      expanded.tabLabelsDoNotWrap,
      `Expanded tab layout at ${viewport.name}: ${JSON.stringify(expanded)}`,
    ).toBe(true);
    expect(
      expanded.tabLabelsFit,
      `Expanded tab labels at ${viewport.name}: ${JSON.stringify(expanded)}`,
    ).toBe(true);
    expect(expanded.pageHasOverflow).toBe(false);
    await expectLongLabelsWithinNodeBoundaries(page);
    await expectNodesDoNotOverlap(page);
    await page.screenshot({ path: testInfo.outputPath(`${viewport.name}-expanded.png`) });

    await page.getByRole('button', { name: 'Collapse equipment inspector' }).click();
    await expect(inspector).toHaveAttribute('data-state', 'collapsed');
    await expect(diagram).toHaveAttribute('data-zoom', '0.94');
    const collapsed = await readElectricalLayout();
    expect(collapsed.viewportFitsDiagram).toBe(true);
    expect(collapsed.diagramIsVisible).toBe(true);
    expect(collapsed.pageHasOverflow).toBe(false);
    await page.screenshot({ path: testInfo.outputPath(`${viewport.name}-collapsed.png`) });

    await page.getByRole('button', { name: 'Expand equipment inspector' }).click();
    await expect(inspector).toHaveAttribute('data-state', 'expanded');
    await expect(diagram).toHaveAttribute('data-zoom', '0.94');
    const restored = await readElectricalLayout();
    expect(restored.viewportFitsDiagram).toBe(true);
    expect(restored.diagramIsVisible).toBe(true);
    expect(restored.tabsFitHorizontally).toBe(true);
    expect(restored.tabsStayOnOneRow).toBe(true);
    expect(restored.tabLabelsDoNotWrap).toBe(true);
    expect(restored.tabLabelsFit).toBe(true);
    expect(restored.pageHasOverflow).toBe(false);

    await page.getByRole('button', { name: 'Zoom in schematic' }).click();
    await expect(diagram).toHaveAttribute('data-zoom', '1.10');
    await page.getByRole('button', { name: 'Zoom out schematic' }).click();
    await expect(diagram).toHaveAttribute('data-zoom', '0.94');
    await page.getByRole('button', { name: 'Reset View' }).click();
    await expect(diagram).toHaveAttribute('data-zoom', '1.00');
    await page.getByRole('button', { name: 'Fit View' }).click();
    await expect(diagram).toHaveAttribute('data-zoom', '0.94');
  }
});

test('uses the recovered Touch viewport to fit the complete Electrical one-line when the inspector collapses', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1200 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByTestId('interaction-selector').selectOption('touch');
  await page.keyboard.press('Escape');

  const inspector = page.getByTestId('inspector-panel');
  const diagram = page.getByTestId('electrical-diagram');

  const readViewport = async () =>
    diagram.evaluate((svg) => {
      const viewport = svg.closest<HTMLElement>('.diagram-viewport');
      if (viewport === null) throw new Error('Missing Electrical diagram viewport.');

      const viewportBounds = viewport.getBoundingClientRect();
      const diagramBounds = svg.getBoundingClientRect();
      const equipment = ['UPS-A', 'CRITICAL-LOAD', 'MECHANICAL-DISTRIBUTION'].map((id) => {
        const node = svg.querySelector<SVGGElement>(`[data-testid="equipment-symbol-${id}"]`);
        if (node === null) throw new Error(`Missing ${id} electrical equipment node.`);
        const bounds = node.getBoundingClientRect();
        return {
          id,
          left: bounds.left,
          right: bounds.right,
          top: bounds.top,
          bottom: bounds.bottom,
        };
      });

      return {
        viewport: viewportBounds.toJSON(),
        diagram: diagramBounds.toJSON(),
        viewportFitsDiagram: viewport.scrollWidth <= viewport.clientWidth + 1,
        noPageOverflow: document.documentElement.scrollWidth <= window.innerWidth,
        equipment,
      };
    });

  const expanded = await readViewport();
  await expect(inspector).toHaveAttribute('data-state', 'expanded');
  await expect(inspector.getByTestId('inspector-equipment-name')).toBeVisible();

  await page.getByRole('button', { name: 'Collapse equipment inspector' }).click();
  await expect(inspector).toHaveAttribute('data-state', 'collapsed');
  await expect(diagram).toHaveAttribute('data-zoom', '0.94');

  const collapsed = await readViewport();
  expect(collapsed.viewport.width).toBeGreaterThan(expanded.viewport.width + 200);
  expect(collapsed.viewportFitsDiagram).toBe(true);
  expect(collapsed.noPageOverflow).toBe(true);
  expect(collapsed.diagram.left).toBeGreaterThanOrEqual(collapsed.viewport.left - 1);
  expect(collapsed.diagram.right).toBeLessThanOrEqual(collapsed.viewport.right + 1);
  expect(collapsed.diagram.width).toBeGreaterThan(expanded.diagram.width + 200);
  for (const equipment of collapsed.equipment) {
    expect(equipment.left, `${equipment.id} is clipped on the left`).toBeGreaterThanOrEqual(
      collapsed.viewport.left + 8,
    );
    expect(equipment.right, `${equipment.id} is clipped on the right`).toBeLessThanOrEqual(
      collapsed.viewport.right - 8,
    );
    expect(equipment.top, `${equipment.id} is clipped at the top`).toBeGreaterThanOrEqual(
      collapsed.viewport.top + 8,
    );
    expect(equipment.bottom, `${equipment.id} is clipped at the bottom`).toBeLessThanOrEqual(
      collapsed.viewport.bottom - 8,
    );
  }
  await page.screenshot({
    path: testInfo.outputPath('electrical-touch-1920x1200-collapsed-fit.png'),
  });

  await page.getByRole('button', { name: 'Zoom in schematic' }).click();
  await expect(diagram).toHaveAttribute('data-zoom', '1.10');
  await page.getByRole('button', { name: 'Expand equipment inspector' }).click();
  await expect(inspector).toHaveAttribute('data-state', 'expanded');
  await expect(diagram).toHaveAttribute('data-zoom', '1.10');

  await page.getByRole('button', { name: 'Fit View' }).click();
  await expect(diagram).toHaveAttribute('data-zoom', '0.94');
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).resolves.toBe(true);
});

test('prioritizes the fixed Mechanical Studio P&ID without implying zero-flow movement', async ({
  page,
}, testInfo) => {
  for (const viewport of [
    { name: 'mechanical-pid-1280x800', width: 1280, height: 800 },
    { name: 'mechanical-pid-1536x864', width: 1536, height: 864 },
    { name: 'mechanical-pid-1920x1080', width: 1920, height: 1080 },
    { name: 'mechanical-pid-1920x1200', width: 1920, height: 1200 },
    { name: 'mechanical-pid-qhd', width: 2560, height: 1440 },
    { name: 'mechanical-pid-ultrawide', width: 3440, height: 1440 },
    { name: 'mechanical-pid-4k', width: 3840, height: 2160 },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');
    await page.getByRole('button', { name: 'Mechanical Studio' }).click();

    const panel = page.locator('.diagram-panel--mechanical');
    const diagram = page.getByTestId('mechanical-diagram');
    const inspector = page.getByTestId('inspector-panel');
    const motionHelp = page.getByTestId('mechanical-motion-guidance');

    await expect(panel).toBeVisible();
    await expect(panel.getByText('P&ID · LIVE KERNEL', { exact: true })).toBeVisible();
    await expect(panel.getByRole('heading', { name: 'Mechanical Studio schematic' })).toBeVisible();
    await expect(motionHelp).toHaveAttribute(
      'title',
      /Moving markers show an energized path or confirmed flow/,
    );
    await expect(panel.locator('.diagram-panel__meta-row > p')).toHaveCount(0);
    await expect(
      panel.getByRole('list', { name: 'Diagram state legend' }).getByRole('listitem'),
    ).toHaveCount(6);
    await expect(panel.locator('.diagram-controls button')).toHaveText([
      'Fit View',
      'Zoom In',
      'Zoom Out',
      'Reset View',
    ]);
    await expect(diagram).toHaveAttribute('viewBox', '0 112 1280 568');
    await expect(diagram.locator('[data-medium="fluid"] .connection__motion')).toHaveCount(0);
    await expect(
      diagram.locator('[data-medium="fluid"] .connection__base[marker-end]'),
    ).toHaveCount(0);

    const geometry = await diagram.evaluate((svg) => {
      const viewport = svg.closest<HTMLElement>('.diagram-viewport');
      const panel = svg.closest<HTMLElement>('.diagram-panel');
      const controlSignal = svg.querySelector<SVGPathElement>('.control-signal');
      const pumpSymbol = svg.querySelector<SVGGElement>('.schematic-symbol--pump');
      const labelPlate = (equipmentId: string): SVGRectElement => {
        const plate = svg.querySelector<SVGRectElement>(
          `[data-testid="equipment-symbol-${equipmentId}"] [data-node-label-boundary]`,
        );
        if (plate === null) throw new Error(`Missing label plate for ${equipmentId}.`);
        return plate;
      };
      const headerGeometry = (header: 'supply' | 'return', equipmentId: string) => {
        const label = svg.querySelector<SVGTextElement>(
          `[data-pipe-header="${header}"] .pipe-label`,
        );
        const rule = svg.querySelector<SVGLineElement>(
          `[data-pipe-header="${header}"] .pipe-label-rule`,
        );
        if (label === null || rule === null) throw new Error(`Missing ${header} header label.`);
        const labelBox = label.getBBox();
        const cardBox = labelPlate(equipmentId).getBBox();
        return {
          labelCenter: labelBox.x + labelBox.width / 2,
          cardCenter: cardBox.x + cardBox.width / 2,
          ruleCenter: (Number(rule.getAttribute('x1')) + Number(rule.getAttribute('x2'))) / 2,
        };
      };

      if (viewport === null || panel === null || controlSignal === null || pumpSymbol === null) {
        throw new Error('The Mechanical Studio P&ID layout regions are missing.');
      }

      const viewportBounds = viewport.getBoundingClientRect();
      const diagramBounds = svg.getBoundingClientRect();
      const cardBoxes = ['MECH-DIST', 'CHWP-1', 'CHILLER-1'].map((equipmentId) =>
        labelPlate(equipmentId).getBBox(),
      );
      const controlBounds = controlSignal.getBBox();
      const pumpBounds = pumpSymbol.getBBox();
      const controls = Array.from(panel.querySelectorAll<HTMLElement>('.diagram-controls button'));
      const legendItems = Array.from(panel.querySelectorAll<HTMLElement>('.diagram-legend__item'));
      const legendTops = legendItems.map((item) => item.getBoundingClientRect().top);
      const overlappingCards = cardBoxes.some((first, index) =>
        cardBoxes
          .slice(index + 1)
          .some(
            (second) =>
              first.x < second.x + second.width &&
              first.x + first.width > second.x &&
              first.y < second.y + second.height &&
              first.y + first.height > second.y,
          ),
      );

      return {
        viewportFitsDiagram: viewport.scrollWidth <= viewport.clientWidth + 1,
        diagramIsVisible:
          diagramBounds.left >= viewportBounds.left - 1 &&
          diagramBounds.right <= viewportBounds.right + 1 &&
          diagramBounds.top >= viewportBounds.top - 1 &&
          diagramBounds.bottom <= viewportBounds.bottom + 1,
        cardsTopAligned:
          Math.max(...cardBoxes.map((box) => box.y)) - Math.min(...cardBoxes.map((box) => box.y)) <=
          1,
        cardsDoNotOverlap: !overlappingCards,
        controlSignalReachesPump:
          controlBounds.x + controlBounds.width >= pumpBounds.x - 1 &&
          controlBounds.x + controlBounds.width <= pumpBounds.x + 1,
        supply: headerGeometry('supply', 'CHW-SUPPLY'),
        return: headerGeometry('return', 'CHW-RETURN'),
        controlsTouchViable: controls.every(
          (control) => control.getBoundingClientRect().height >= 44,
        ),
        legendIsSingleRow:
          legendTops.length > 0 && Math.max(...legendTops) - Math.min(...legendTops) <= 1,
        pageHasOverflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });

    expect(geometry.viewportFitsDiagram).toBe(true);
    expect(geometry.diagramIsVisible).toBe(true);
    expect(geometry.cardsTopAligned).toBe(true);
    expect(geometry.cardsDoNotOverlap).toBe(true);
    expect(geometry.controlSignalReachesPump).toBe(true);
    expect(Math.abs(geometry.supply.labelCenter - geometry.supply.cardCenter)).toBeLessThanOrEqual(
      1,
    );
    expect(Math.abs(geometry.supply.ruleCenter - geometry.supply.cardCenter)).toBeLessThanOrEqual(
      1,
    );
    expect(Math.abs(geometry.return.labelCenter - geometry.return.cardCenter)).toBeLessThanOrEqual(
      1,
    );
    expect(Math.abs(geometry.return.ruleCenter - geometry.return.cardCenter)).toBeLessThanOrEqual(
      1,
    );
    expect(geometry.controlsTouchViable).toBe(true);
    expect(geometry.legendIsSingleRow).toBe(true);
    expect(geometry.pageHasOverflow).toBe(false);
    await expectLongLabelsWithinNodeBoundaries(page);
    await expectNodesDoNotOverlap(page);
    await page.screenshot({ path: testInfo.outputPath(`${viewport.name}-expanded.png`) });

    await page.getByRole('button', { name: 'Collapse equipment inspector' }).click();
    await expect(inspector).toHaveAttribute('data-state', 'collapsed');
    await expect(diagram).toHaveAttribute('data-zoom', '0.94');
    await expect(
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).resolves.toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${viewport.name}-collapsed.png`) });

    await page.getByRole('button', { name: 'Expand equipment inspector' }).click();
    await expect(inspector).toHaveAttribute('data-state', 'expanded');
    await expect(diagram).toHaveAttribute('data-zoom', '0.94');
    await page.getByRole('button', { name: 'Zoom in schematic' }).click();
    await expect(diagram).toHaveAttribute('data-zoom', '1.10');
    await page.getByRole('button', { name: 'Zoom out schematic' }).click();
    await expect(diagram).toHaveAttribute('data-zoom', '0.94');
    await page.getByRole('button', { name: 'Reset View' }).click();
    await expect(diagram).toHaveAttribute('data-zoom', '1.00');
    await page.getByRole('button', { name: 'Fit View' }).click();
    await expect(diagram).toHaveAttribute('data-zoom', '0.94');
  }
});

test('uses a compact single-row operations header with a persistent alarm strip', async ({
  page,
}, testInfo) => {
  const viewports = [
    { name: 'header-1920x1080', width: 1920, height: 1080 },
    { name: 'header-1920x1200-touch', width: 1920, height: 1200, touch: true },
    { name: 'header-1536x864', width: 1536, height: 864 },
    { name: 'header-1280x800', width: 1280, height: 800 },
    { name: 'header-qhd', width: 2560, height: 1440 },
  ];

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');

    const settings = page.getByRole('button', { name: 'Settings' });
    await settings.click();
    await page
      .getByTestId('interaction-selector')
      .selectOption(viewport.touch === true ? 'touch' : 'auto');
    await page.keyboard.press('Escape');

    const header = page.locator('.hmi-header');
    const strip = page.getByTestId('persistent-alarm-strip');
    await expect(
      page.getByRole('dialog', { name: 'Display and interaction settings' }),
    ).toHaveCount(0);
    await expect(strip).toContainText('Clear');
    await expect(strip).toContainText('No active alarms');
    await expect(header.locator('#simulation-status-guidance')).toHaveClass(/visually-hidden/);

    const geometry = await header.evaluate((element) => {
      const boundsOf = (node: Element): DOMRect => node.getBoundingClientRect();
      const intersects = (first: DOMRect, second: DOMRect): boolean =>
        first.left < second.right &&
        first.right > second.left &&
        first.top < second.bottom &&
        first.bottom > second.top;
      const readouts = Array.from(
        element.querySelectorAll<HTMLElement>('.hmi-header__readouts > div'),
      ).filter((readout) => getComputedStyle(readout).display !== 'none');
      const commandControls = Array.from(
        element.querySelectorAll<HTMLElement>('.run-controls button'),
      );
      const readoutBounds = readouts.map(boundsOf);
      const commandBounds = commandControls.map(boundsOf);
      const status = element.querySelector<HTMLElement>('.hmi-header__readouts');
      const commands = element.querySelector<HTMLElement>('.run-controls');
      const operations = element.querySelector<HTMLElement>('[data-testid="header-operations"]');
      const settings = element.querySelector<HTMLElement>('.settings-popover__toggle');
      const statusBounds = status === null ? undefined : boundsOf(status);
      const commandRegionBounds = commands === null ? undefined : boundsOf(commands);
      const operationsBounds = operations === null ? undefined : boundsOf(operations);
      const settingsBounds = settings === null ? undefined : boundsOf(settings);

      return {
        headerFits: element.scrollWidth <= element.clientWidth + 1,
        pageFits: document.documentElement.scrollWidth <= window.innerWidth,
        readoutTexts: readouts.map((readout) => readout.textContent?.replace(/\s+/g, ' ').trim()),
        readoutsAreUnclipped: readouts.every((readout) => {
          const value = readout.querySelector<HTMLElement>('strong');
          return value !== null && value.scrollWidth <= value.clientWidth + 1;
        }),
        readoutsDoNotOverlap: readoutBounds.every((bounds, index) =>
          readoutBounds.slice(index + 1).every((otherBounds) => !intersects(bounds, otherBounds)),
        ),
        hasEmbraMark: element.querySelector('[data-testid="embra-mark"]') !== null,
        statusDoesNotOverlapCommands:
          statusBounds !== undefined && commandRegionBounds !== undefined
            ? !intersects(statusBounds, commandRegionBounds)
            : false,
        operationsContainCommands:
          operations !== null && commands !== null ? operations.contains(commands) : false,
        settingsIsVisible:
          settingsBounds !== undefined &&
          settingsBounds.left >= 0 &&
          settingsBounds.right <= window.innerWidth + 1 &&
          settingsBounds.height >= 44,
        settingsDoesNotOverlapCommands:
          settingsBounds !== undefined
            ? commandBounds.every((command) => !intersects(settingsBounds, command))
            : false,
        headerHeight: boundsOf(element).height,
        headerText: element.textContent?.replace(/\s+/g, ' ').trim(),
        commandControlsAreVisible: commandBounds.every(
          (bounds) => bounds.left >= 0 && bounds.right <= window.innerWidth + 1,
        ),
        commandControlsDoNotOverlap: commandBounds.every((bounds, index) =>
          commandBounds.slice(index + 1).every((otherBounds) => !intersects(bounds, otherBounds)),
        ),
        commandControlsStayInGroup:
          commandRegionBounds !== undefined
            ? commandBounds.every(
                (bounds) =>
                  bounds.left >= commandRegionBounds.left - 1 &&
                  bounds.right <= commandRegionBounds.right + 1,
              )
            : false,
        commandGroupIsRightAligned:
          operationsBounds !== undefined && commandRegionBounds !== undefined
            ? commandRegionBounds.right <= operationsBounds.right + 1
            : false,
        commandLabels: commandControls.map((control) => control.textContent?.trim()),
        commandTops: commandBounds.map((bounds) => bounds.top),
        commandHeights: commandBounds.map((bounds) => bounds.height),
      };
    });

    expect(geometry.headerFits).toBe(true);
    expect(geometry.pageFits).toBe(true);
    expect(geometry.readoutTexts).toContain('ViewElectrical Studio');
    expect(geometry.readoutTexts).toContain(
      'SimulationPausedTimers are paused. Run advances time; Step advances exactly 1s.',
    );
    expect(geometry.readoutTexts).toContain('Time00:00:00');
    expect(geometry.readoutTexts).toContain('Alarms0 Active');
    expect(geometry.readoutsAreUnclipped).toBe(true);
    expect(geometry.readoutsDoNotOverlap).toBe(true);
    expect(geometry.hasEmbraMark).toBe(true);
    expect(geometry.statusDoesNotOverlapCommands).toBe(true);
    expect(geometry.operationsContainCommands).toBe(true);
    expect(geometry.settingsIsVisible).toBe(true);
    expect(geometry.settingsDoesNotOverlapCommands).toBe(true);
    expect(geometry.headerText).toContain('Settings');
    expect(geometry.headerText).not.toContain('Resolved:');
    expect(geometry.headerText).not.toContain('Active: full');
    expect(geometry.headerText).not.toContain('Colorway');
    expect(geometry.commandTops).toHaveLength(5);
    expect(geometry.commandHeights.every((height) => height >= 44)).toBe(true);
    expect(geometry.commandControlsAreVisible).toBe(true);
    expect(geometry.commandControlsDoNotOverlap).toBe(true);
    expect(geometry.commandControlsStayInGroup).toBe(true);
    expect(geometry.commandGroupIsRightAligned).toBe(true);
    expect(geometry.commandLabels).toEqual(['Run', 'Pause', 'Step', 'Reset', '1×']);
    expect(
      Math.max(...geometry.commandTops) - Math.min(...geometry.commandTops),
    ).toBeLessThanOrEqual(1);
    expect(
      Math.max(...geometry.commandHeights) - Math.min(...geometry.commandHeights),
    ).toBeLessThanOrEqual(1);

    expect(geometry.headerHeight).toBeLessThanOrEqual(viewport.touch ? 60 : 56);

    if (viewport.name === 'header-1920x1080' || viewport.name === 'header-1920x1200-touch') {
      await page.screenshot({ path: testInfo.outputPath(`${viewport.name}.png`) });
    }
  }
});

test('moves persisted display preferences into an accessible Settings popover', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1200 });
  await page.goto('/');

  const settings = page.getByRole('button', { name: 'Settings' });
  const diagram = page.getByTestId('electrical-diagram');
  const geometryBefore = await diagram.evaluate((svg) => svg.getBoundingClientRect().toJSON());
  await expect(page.getByTestId('colorway-selector')).toHaveCount(0);

  await settings.click();
  const popover = page.getByRole('dialog', { name: 'Display and interaction settings' });
  await expect(settings).toHaveAttribute('aria-expanded', 'true');
  await expect(popover).toBeVisible();
  await expect(popover.getByText('Session settings')).toBeVisible();
  await expect(page.getByTestId('colorway-selector')).toHaveValue('command-gold');
  await expect(page.getByTestId('motion-selector')).toHaveValue('full');
  await expect(page.getByTestId('interaction-selector')).toHaveValue('auto');

  await page.getByTestId('colorway-selector').selectOption('indigo-command');
  await page.getByTestId('motion-selector').selectOption('off');
  await page.getByTestId('interaction-selector').selectOption('touch');
  await expect(page.locator('html')).toHaveAttribute('data-theme-family', 'indigo-command');
  await expect(page.locator('html')).toHaveAttribute('data-motion-mode', 'off');
  await expect(page.locator('html')).toHaveAttribute('data-interaction-mode', 'touch');

  const popoverGeometry = await popover.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const diagram = document.querySelector<SVGSVGElement>('[data-testid="electrical-diagram"]');
    if (diagram === null) throw new Error('Missing Electrical diagram.');
    return {
      insideViewport:
        bounds.left >= 0 &&
        bounds.top >= 0 &&
        bounds.right <= window.innerWidth &&
        bounds.bottom <= window.innerHeight,
      noPageOverflow: document.documentElement.scrollWidth <= window.innerWidth,
      diagram: diagram.getBoundingClientRect().toJSON(),
    };
  });
  expect(popoverGeometry.insideViewport).toBe(true);
  expect(popoverGeometry.noPageOverflow).toBe(true);
  expect(popoverGeometry.diagram.width).toBeCloseTo(geometryBefore.width, 1);
  expect(popoverGeometry.diagram.height).toBeCloseTo(geometryBefore.height, 1);

  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);
  await expect(settings).toBeFocused();
  await expect(settings).toHaveAttribute('aria-expanded', 'false');
  await page.screenshot({
    path: testInfo.outputPath('pass2-touch-1920x1200-inspector-expanded.png'),
  });

  const inspector = page.getByTestId('inspector-panel');
  await page.getByRole('button', { name: 'Collapse equipment inspector' }).click();
  await expect(inspector).toHaveAttribute('data-state', 'collapsed');
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).resolves.toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('pass2-touch-1920x1200-inspector-collapsed-settings-closed.png'),
  });
  await settings.click();
  await expect(popover).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('pass2-touch-1920x1200-inspector-collapsed-settings-open.png'),
  });
  await page.getByTestId('persistent-alarm-strip').click();
  await expect(popover).toHaveCount(0);
  await settings.focus();
  await page.keyboard.press('Enter');
  await expect(popover).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);
  await page.getByRole('button', { name: 'Expand equipment inspector' }).click();

  await page.reload();
  await settings.click();
  await expect(page.getByTestId('colorway-selector')).toHaveValue('indigo-command');
  await expect(page.getByTestId('motion-selector')).toHaveValue('off');
  await expect(page.getByTestId('interaction-selector')).toHaveValue('touch');
});

test('renders live electrical alarm, timeline, and failure-injection panels', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Active alarms' })).toBeVisible();
  await expect(page.getByText('No active electrical alarms', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Event timeline' })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Event timeline' })
      .getByText('Electrical simulation initialized', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Failure injection' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Utility loss' })).toBeEnabled();
});

test('presents stable, explicit armed states for existing failure-injection commands', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');

  const failurePanel = page.getByRole('region', { name: 'Failure injection' });
  const armedCount = page.getByTestId('failure-armed-count');
  const utilityLoss = failurePanel.getByRole('button', { name: /utility loss/i });
  const generatorStartFail = failurePanel.getByRole('button', { name: /generator start fail/i });

  await expect(armedCount).toHaveText('Available');
  await expect(utilityLoss).toHaveAttribute('aria-pressed', 'false');
  await expect(utilityLoss.locator('.failure-control__label')).toHaveText('Utility loss');
  await expect(utilityLoss.locator('.failure-control__state')).toHaveText('Available');
  await expect(utilityLoss.locator('.failure-control__indicator')).toBeVisible();
  await expect(failurePanel.getByRole('button', { name: /^clear /i })).toHaveCount(0);
  await expect(failurePanel.getByRole('button', { name: /clear all/i })).toHaveCount(0);

  const initialBounds = await utilityLoss.boundingBox();
  expect(initialBounds).not.toBeNull();
  expect(initialBounds!.height).toBeGreaterThanOrEqual(44);
  await failurePanel.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('pass5-failure-controls-0-armed-1920x1080.png'),
  });

  await utilityLoss.click();
  await expect(armedCount).toHaveText('1 armed failure');
  await expect(utilityLoss).toHaveAttribute('aria-pressed', 'true');
  await expect(utilityLoss.locator('.failure-control__label')).toHaveText('Utility loss');
  await expect(utilityLoss.locator('.failure-control__state')).toHaveText('Armed');
  await expect(page.getByText('UPS on battery', { exact: true })).toBeVisible();

  const armedBounds = await utilityLoss.boundingBox();
  expect(armedBounds).not.toBeNull();
  expect(armedBounds!.width).toBeCloseTo(initialBounds!.width, 1);
  expect(armedBounds!.height).toBeCloseTo(initialBounds!.height, 1);
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).resolves.toBe(true);
  await failurePanel.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('pass5-failure-controls-1-armed-1920x1080.png'),
  });

  await generatorStartFail.click();
  await expect(armedCount).toHaveText('2 armed failures');
  await expect(generatorStartFail.locator('.failure-control__label')).toHaveText(
    'Generator start fail',
  );
  await expect(generatorStartFail.locator('.failure-control__state')).toHaveText('Armed');
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).resolves.toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('pass5-failure-controls-2-armed-1920x1080.png'),
  });

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByTestId('colorway-selector').selectOption('emerald-signal');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-theme-family', 'emerald-signal');
  const colorwayState = await utilityLoss.evaluate((control) => {
    const activeStyles = getComputedStyle(control);
    const inactive = control.parentElement?.querySelector<HTMLElement>(
      '.failure-control[data-armed="false"]',
    );
    if (inactive === null || inactive === undefined)
      throw new Error('Missing inactive failure control.');
    const inactiveStyles = getComputedStyle(inactive);
    return {
      activeBorder: activeStyles.borderColor,
      inactiveBorder: inactiveStyles.borderColor,
      activeSurface: activeStyles.backgroundColor,
      inactiveSurface: inactiveStyles.backgroundColor,
    };
  });
  expect(colorwayState.activeBorder).not.toBe(colorwayState.inactiveBorder);
  expect(colorwayState.activeSurface).not.toBe(colorwayState.inactiveSurface);

  await page.setViewportSize({ width: 1536, height: 864 });
  await failurePanel.scrollIntoViewIfNeeded();
  const wideGridGeometry = await failurePanel.locator('.failure-controls').evaluate((controls) => ({
    columns: getComputedStyle(controls).gridTemplateColumns.split(' ').length,
    pageFits: document.documentElement.scrollWidth <= window.innerWidth,
  }));
  expect(wideGridGeometry.columns).toBe(2);
  expect(wideGridGeometry.pageFits).toBe(true);

  await page.setViewportSize({ width: 1280, height: 800 });
  await failurePanel.scrollIntoViewIfNeeded();
  const narrowGeometry = await failurePanel.locator('.failure-control').evaluateAll((controls) =>
    controls.map((control) => {
      const bounds = control.getBoundingClientRect();
      const label = control.querySelector<HTMLElement>('.failure-control__label');
      const state = control.querySelector<HTMLElement>('.failure-control__state');
      if (label === null || state === null) throw new Error('Failure-control state is incomplete.');
      return {
        height: bounds.height,
        insideViewport: bounds.left >= 0 && bounds.right <= window.innerWidth,
        labelFits: label.scrollWidth <= label.clientWidth,
        stateFits: state.scrollWidth <= state.clientWidth,
      };
    }),
  );
  expect(narrowGeometry.every((control) => control.height >= 44)).toBe(true);
  expect(narrowGeometry.every((control) => control.insideViewport)).toBe(true);
  expect(narrowGeometry.every((control) => control.labelFits && control.stateFits)).toBe(true);
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).resolves.toBe(true);
  await page.screenshot({ path: testInfo.outputPath('pass5-failure-controls-1280x800.png') });

  await page.setViewportSize({ width: 1920, height: 1200 });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByTestId('interaction-selector').selectOption('touch');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-interaction-mode', 'touch');
  await generatorStartFail.click();
  await expect(armedCount).toHaveText('1 armed failure');
  await failurePanel.scrollIntoViewIfNeeded();
  await expect(utilityLoss).toHaveAttribute('aria-pressed', 'true');
  await expect(utilityLoss.locator('.failure-control__state')).toHaveText('Armed');
  expect(
    await utilityLoss.evaluate((control) => control.getBoundingClientRect().height),
  ).toBeGreaterThanOrEqual(44);
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).resolves.toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('pass5-failure-controls-1920x1200-touch.png'),
  });

  await utilityLoss.click();
  await expect(armedCount).toHaveText('Available');
  await expect(utilityLoss).toHaveAttribute('aria-pressed', 'false');
  await expect(utilityLoss.locator('.failure-control__state')).toHaveText('Available');

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  const mechanicalPanel = page.getByRole('region', { name: 'Failure injection' });
  const valveFalseIndication = mechanicalPanel.getByRole('button', {
    name: /valve false indication/i,
  });
  await expect(armedCount).toHaveText('Available');
  await expect(valveFalseIndication.locator('.failure-control__label')).toHaveText(
    'Valve false indication',
  );
  await valveFalseIndication.click();
  await expect(armedCount).toHaveText('1 armed failure');
  await expect(valveFalseIndication).toHaveAttribute('aria-pressed', 'true');
  await expect(valveFalseIndication.locator('.failure-control__state')).toHaveText('Armed');
  await mechanicalPanel.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('pass5-mechanical-1-armed-1920x1080.png') });
  await valveFalseIndication.click();
  await expect(armedCount).toHaveText('Available');
  await expect(valveFalseIndication.locator('.failure-control__state')).toHaveText('Available');
});

test('routes electrical controls through the kernel and exposes rejection evidence', async ({
  page,
}) => {
  await page.goto('/');

  await page.getByRole('button', { name: /select generator breaker a/i }).click();
  await page.getByTestId('inspector-panel').getByRole('tab', { name: 'Commands' }).click();
  await page.getByTestId('inspector-panel').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('status')).toContainText(
    'cannot close until Generator A is available',
  );

  await page.getByRole('button', { name: /select generator a/i }).click();
  await page.getByTestId('inspector-panel').getByRole('tab', { name: 'Commands' }).click();
  await page.getByRole('button', { name: 'Start Generator A' }).click();
  await page.getByTestId('inspector-panel').getByRole('tab', { name: 'Overview' }).click();
  await expect(page.getByTestId('inspector-primary-state')).toHaveText('START REQUESTED');
  await page.getByRole('button', { name: 'Step' }).click();
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(page.getByTestId('inspector-panel').locator('.state-readout')).toContainText(
    'CRANKING',
  );
  await expect(page.getByText('Generator CRANKING', { exact: true })).toBeVisible();
});

test('drives electrical clock, transfer commands, and reset through the shared kernel', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('[data-build-marker="phase-5-integrated-scenario"]')).toBeVisible();
  const time = page.getByTestId('simulation-time');
  await expect(time).toHaveText('00:00:00');
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(time).toHaveText('00:00:01');
  await page.getByRole('button', { name: 'Simulation speed 1×' }).click();
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(time).toHaveText('00:00:03');
  await page.getByRole('button', { name: 'Utility loss' }).click();
  await expect(page.getByText('UPS on battery', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Simulation speed 2×' }).click();
  for (let count = 0; count < 5; count += 1) {
    await page.getByRole('button', { name: 'Step' }).click();
  }
  await expect(page.getByText('COMPLETE', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(time).toHaveText('00:00:00');
  await expect(page.getByText('No active electrical alarms', { exact: true })).toBeVisible();
});

test('runs the full utility transfer from the HMI through the shared kernel clock', async ({
  page,
}) => {
  await page.goto('/');

  await runNominalTransferFromHmi(page);

  await page.getByRole('button', { name: /select critical bus a/i }).click();
  const inspector = page.getByTestId('inspector-panel');
  await expect(inspector).toContainText('Active source');
  await expect(inspector).toContainText('Generator A');
  await page.getByRole('button', { name: /select mechanical distribution/i }).click();
  await expect(inspector).toContainText('Electrical availabilityEnergized');
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByTestId('simulation-time')).toHaveText('00:00:00');
  await expect(page.getByText('No active electrical alarms', { exact: true })).toBeVisible();
});

test('retains a six-row, keyboard and touch-scrollable event history without page growth', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const timeline = page.getByTestId('timeline-scroll-region');
  await page.getByRole('button', { name: 'Utility loss' }).click();
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(timeline).toContainText('Transfer COMPLETE');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();

  const firstMeasurements = await timeline.evaluate((element) => {
    const region = element.getBoundingClientRect();
    element.scrollTop = 0;
    const rows = Array.from(element.children).slice(0, 6);

    return {
      children: element.children.length,
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
      firstSixComplete: rows.every((row) => {
        const bounds = row.getBoundingClientRect();
        return bounds.top >= region.top && bounds.bottom <= region.bottom;
      }),
      pageHeight: document.documentElement.scrollHeight,
      touchAction: getComputedStyle(element).touchAction,
    };
  });

  expect(firstMeasurements.children).toBeGreaterThanOrEqual(7);
  expect(firstMeasurements.scrollHeight).toBeGreaterThan(firstMeasurements.clientHeight);
  expect(firstMeasurements.firstSixComplete).toBe(true);
  expect(firstMeasurements.touchAction).toBe('pan-y');

  await page.waitForTimeout(500);
  const preservedHistory = await timeline.evaluate((element) => ({
    scrollTop: element.scrollTop,
    pageHeight: document.documentElement.scrollHeight,
  }));
  expect(preservedHistory.scrollTop).toBeLessThanOrEqual(2);
  expect(preservedHistory.pageHeight).toBe(firstMeasurements.pageHeight);

  await timeline.focus();
  await timeline.press('End');
  const atLatest = await timeline.evaluate((element) => ({
    latestDistance: element.scrollHeight - element.scrollTop - element.clientHeight,
    firstEvent: element.firstElementChild?.textContent,
    latestEvent: element.lastElementChild?.textContent,
  }));
  expect(atLatest.latestDistance).toBeLessThanOrEqual(2);
  expect(atLatest.firstEvent).not.toBe(atLatest.latestEvent);

  await page.waitForTimeout(250);
  const autoScrolled = await timeline.evaluate(
    (element) => element.scrollHeight - element.scrollTop - element.clientHeight,
  );
  expect(autoScrolled).toBeLessThanOrEqual(2);
});

test('activates electrical and mechanical shared-kernel commands, alarms, and timeline entries', async ({
  page,
}) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Utility loss' }).click();
  const alarms = page.getByRole('region', { name: 'Active alarms' });
  await expect(alarms.getByText('Utility source unavailable', { exact: true })).toBeVisible();
  await expect(alarms.getByText('UPS on battery', { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Event timeline' })
      .getByText('Failure activated: Utility loss', { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await page.getByRole('button', { name: /select chiller 1/i }).click();
  await page.getByTestId('inspector-panel').getByRole('tab', { name: 'Commands' }).click();
  await expect(
    page.getByTestId('inspector-panel').getByRole('button', { name: 'Enable chiller' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.getByRole('button', { name: 'Pump start fail' }).click();
  await page.getByRole('button', { name: 'Step' }).click();
  await page.getByRole('button', { name: /Simulation speed 1/ }).click();
  for (let count = 0; count < 4; count += 1) {
    await page.getByRole('button', { name: 'Step' }).click();
  }
  await expect(page.getByRole('region', { name: 'Active alarms' })).toContainText(
    'Chilled-Water Pump 1 failed to start',
  );
});

test('keeps active alarms and their acknowledgement actions together in the operator console', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const alarmConsole = page.getByRole('region', { name: 'Active alarms' });
  const alarmList = page.getByTestId('active-alarm-list');
  const timeline = page.getByRole('region', { name: 'Event timeline' });
  await expect(alarmList).toHaveClass(/alarm-list--clear/);
  await expect(alarmConsole).toContainText('No active electrical alarms');
  const alarmStrip = page.getByTestId('persistent-alarm-strip');
  const clearStripHeight = await alarmStrip.evaluate(
    (strip) => strip.getBoundingClientRect().height,
  );
  await expect(alarmStrip).toContainText('Clear');
  await expect(alarmStrip.getByRole('button', { name: 'Acknowledge' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Utility loss' }).click();
  await expect(alarmConsole.getByText('4 active', { exact: true })).toBeVisible();
  await expect(alarmList).toHaveClass(/alarm-list--active/);
  await expect(alarmList.locator('.alarm-row')).toHaveCount(4);
  await expect(alarmList.locator('.alarm-row__source').first()).toHaveText('Electrical');
  const firstAlarmTitle = await alarmList.locator('.alarm-row__content strong').first().innerText();
  const firstAlarmSeverity = await alarmList.locator('.alarm-severity').first().innerText();
  await expect(alarmStrip).toContainText(firstAlarmSeverity);
  await expect(page.getByTestId('persistent-alarm-strip-title')).toHaveText(firstAlarmTitle);
  await expect(alarmStrip).toContainText('Electrical');
  await expect(alarmStrip).toContainText('4 active alarms');
  await expect(alarmStrip.getByRole('button', { name: 'Acknowledge' })).toBeVisible();
  await expect(page.getByRole('button', { name: /ack all/i })).toHaveCount(0);
  expect(await alarmStrip.evaluate((strip) => strip.getBoundingClientRect().height)).toBeCloseTo(
    clearStripHeight,
    1,
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath('pass2-electrical-active-1280x800.png') });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath('pass2-electrical-active-1920x1080.png') });
  await page.setViewportSize({ width: 1920, height: 1200 });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByTestId('interaction-selector').selectOption('touch');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-interaction-mode', 'touch');
  const stripAcknowledge = alarmStrip.getByRole('button', { name: 'Acknowledge' });
  await expect(stripAcknowledge).toBeVisible();
  const touchAcknowledgeGeometry = await stripAcknowledge.evaluate((button) => {
    const bounds = button.getBoundingClientRect();
    const styles = getComputedStyle(button);
    return {
      background: styles.backgroundColor,
      borderWidth: styles.borderTopWidth,
      height: bounds.height,
      insideViewport: bounds.left >= 0 && bounds.right <= window.innerWidth,
      pageFits: document.documentElement.scrollWidth <= window.innerWidth,
    };
  });
  expect(touchAcknowledgeGeometry.height).toBeGreaterThanOrEqual(44);
  expect(touchAcknowledgeGeometry.insideViewport).toBe(true);
  expect(touchAcknowledgeGeometry.pageFits).toBe(true);
  expect(touchAcknowledgeGeometry.borderWidth).toBe('1px');
  expect(touchAcknowledgeGeometry.background).not.toBe('rgba(0, 0, 0, 0)');
  await page.screenshot({
    path: testInfo.outputPath('pass2-electrical-active-1920x1200-touch.png'),
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(
    await alarmList
      .getByRole('button', { name: 'Acknowledge' })
      .evaluateAll((buttons) => buttons.every((button) => button.closest('.alarm-row') !== null)),
  ).toBe(true);
  expect(await page.getByLabel('Alarm acknowledgement controls').count()).toBe(0);

  const utilityAlarm = page.getByTestId('alarm-row-utility-source-unavailable');
  await alarmStrip.getByRole('button', { name: 'Acknowledge' }).click();
  await expect(utilityAlarm).toContainText('Active Acknowledged');
  await expect(utilityAlarm.getByRole('button', { name: 'Acknowledge' })).toHaveCount(0);
  await expect(alarmStrip.getByRole('button', { name: 'Acknowledge' })).toHaveCount(0);
  await expect(page.getByTestId('alarm-row-ups-on-battery')).toContainText('Active Unacknowledged');
  const electricalTimelineContext = timeline
    .locator('.timeline-event__context')
    .filter({ hasText: 'Electrical' })
    .first();
  await expect(electricalTimelineContext).toContainText('Electrical');
  await expect(electricalTimelineContext).toContainText(/Causation hmi-command/);

  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath('pass2-mechanical-1920x1080-clear.png') });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Valve false indication' }).click();
  await expect(alarmList.locator('.alarm-row')).toHaveCount(1);
  await expect(alarmList.locator('.alarm-row__source')).toHaveText('Mechanical');

  for (const label of [
    'Pump false running',
    'Valve stuck',
    'Cooling capacity limit',
    'CRAH fan fail',
  ]) {
    await page.getByRole('button', { name: label }).click();
  }

  await expect(alarmList.locator('.alarm-row')).toHaveCount(5);
  const scrollMeasurements = await alarmList.evaluate((list) => ({
    clientHeight: list.clientHeight,
    scrollHeight: list.scrollHeight,
    touchAction: getComputedStyle(list).touchAction,
    rowsDoNotOverlap: [...list.querySelectorAll<HTMLElement>('.alarm-row')].every(
      (row, index, rows) => {
        if (index === 0) return true;
        const previous = rows[index - 1];
        return (
          previous !== undefined &&
          previous.getBoundingClientRect().bottom <= row.getBoundingClientRect().top
        );
      },
    ),
  }));
  expect(scrollMeasurements.scrollHeight).toBeGreaterThan(scrollMeasurements.clientHeight);
  expect(scrollMeasurements.touchAction).toBe('pan-y');
  expect(scrollMeasurements.rowsDoNotOverlap).toBe(true);

  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 1536, height: 864 },
    { width: 1920, height: 1080 },
    { width: 1920, height: 1200 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(alarmConsole).toBeVisible();
    await expect(timeline).toBeVisible();
    await expect(
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).resolves.toBe(true);

    const cardMeasurements = await alarmList.evaluate((list) =>
      [...list.querySelectorAll<HTMLElement>('.alarm-row')].every((card) => {
        const cardBounds = card.getBoundingClientRect();
        const title = card.querySelector<HTMLElement>('.alarm-row__content strong');
        const detail = card.querySelector<HTMLElement>('.alarm-row__content p');
        const state = card.querySelector<HTMLElement>('.alarm-row__state > span');
        const acknowledge = card.querySelector<HTMLButtonElement>('.alarm-row__action button');
        if (!title || !detail || !state || !acknowledge) return false;

        const titleBounds = title.getBoundingClientRect();
        const detailBounds = detail.getBoundingClientRect();
        const stateBounds = state.getBoundingClientRect();
        const acknowledgeBounds = acknowledge.getBoundingClientRect();
        const staysWithinCard = [titleBounds, detailBounds, stateBounds, acknowledgeBounds].every(
          (bounds) =>
            bounds.left >= cardBounds.left - 1 &&
            bounds.right <= cardBounds.right + 1 &&
            bounds.top >= cardBounds.top - 1 &&
            bounds.bottom <= cardBounds.bottom + 1,
        );

        const noOverlap = [titleBounds, detailBounds, stateBounds, acknowledgeBounds].every(
          (bounds, index, allBounds) =>
            allBounds.every(
              (otherBounds, otherIndex) =>
                index === otherIndex ||
                bounds.right <= otherBounds.left + 1 ||
                otherBounds.right <= bounds.left + 1 ||
                bounds.bottom <= otherBounds.top + 1 ||
                otherBounds.bottom <= bounds.top + 1,
            ),
        );

        return (
          staysWithinCard &&
          noOverlap &&
          titleBounds.bottom <= detailBounds.top + 1 &&
          title.scrollWidth <= title.clientWidth &&
          detail.scrollWidth <= detail.clientWidth &&
          state.scrollWidth <= state.clientWidth &&
          acknowledge.scrollWidth <= acknowledge.clientWidth &&
          acknowledgeBounds.height >= 44
        );
      }),
    );
    expect(cardMeasurements).toBe(true);
  }

  const panelBounds = await page.evaluate(() => {
    const panels = document.querySelector<HTMLElement>('.workspace-panels');
    const timelinePanel = document.querySelector<HTMLElement>('.operations-panel--timeline');
    if (!panels || !timelinePanel) throw new Error('Missing operations panel');
    const workspace = panels.getBoundingClientRect();
    const timelineBounds = timelinePanel.getBoundingClientRect();
    return {
      workspace,
      timeline: timelineBounds,
    };
  });
  expect(panelBounds.timeline.left).toBeLessThanOrEqual(panelBounds.workspace.left + 1);
  expect(panelBounds.timeline.right).toBeGreaterThanOrEqual(panelBounds.workspace.right - 1);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath('pass2-mechanical-1920x1080-active.png') });
});

test('uses flat operator controls without changing active alarm or event behavior', async ({
  page,
}, testInfo) => {
  const alarmConsole = page.getByRole('region', { name: 'Active alarms' });
  const alarmList = page.getByTestId('active-alarm-list');
  const timeline = page.getByRole('region', { name: 'Event timeline' });

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await alarmConsole.scrollIntoViewIfNeeded();
  await expect(alarmList).toHaveClass(/alarm-list--clear/);
  await page.screenshot({ path: testInfo.outputPath('pass4-electrical-clear-1920x1080.png') });

  await page.getByRole('button', { name: 'Utility loss' }).click();
  await expect(alarmList.locator('.alarm-row')).toHaveCount(4);
  await expect(alarmList.locator('.alarm-severity').allTextContents()).resolves.toEqual(
    expect.arrayContaining(['CRITICAL', 'WARNING']),
  );
  await expect(alarmList.locator('.alarm-row__state').first()).toContainText(
    'Active Unacknowledged',
  );
  await expect(alarmList.getByRole('button', { name: 'Acknowledge' }).first()).toBeVisible();
  await alarmConsole.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('pass4-electrical-4-alarms-1920x1080.png'),
  });

  const acknowledgeVisual = await alarmList
    .getByRole('button', { name: 'Acknowledge' })
    .first()
    .evaluate((button) => {
      const styles = getComputedStyle(button);
      return {
        borderWidth: styles.borderTopWidth,
        boxShadow: styles.boxShadow,
        disabled: (button as HTMLButtonElement).disabled,
        height: button.getBoundingClientRect().height,
      };
    });
  expect(acknowledgeVisual.borderWidth).toBe('1px');
  expect(acknowledgeVisual.boxShadow).toBe('none');
  expect(acknowledgeVisual.disabled).toBe(false);
  expect(acknowledgeVisual.height).toBeGreaterThanOrEqual(44);
  await expect(page.getByRole('button', { name: /ack all/i })).toHaveCount(0);

  await page.locator('.scenario-actions').scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('pass4-flat-scenario-actions-1920x1080.png') });

  await page.getByTestId('equipment-symbol-MAIN-A').click();
  const inspector = page.getByTestId('inspector-panel');
  await inspector.getByRole('tab', { name: 'Commands' }).click();
  await expect(inspector.getByRole('button', { name: 'Trip' })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('pass4-flat-faceplate-commands-1920x1080.png'),
  });

  const wideGeometry = await alarmList
    .locator('.alarm-row')
    .first()
    .evaluate((row) => {
      const card = row.getBoundingClientRect();
      const content = row.querySelector<HTMLElement>('.alarm-row__content');
      const state = row.querySelector<HTMLElement>('.alarm-row__state');
      const acknowledge = row.querySelector<HTMLButtonElement>('.alarm-row__action button');
      if (!content || !state || !acknowledge) throw new Error('Alarm row is incomplete.');
      const bounds = [content, state, acknowledge].map((element) =>
        element.getBoundingClientRect(),
      );
      return {
        columns: getComputedStyle(row).gridTemplateColumns.split(' ').length,
        withinCard: bounds.every(
          (item) =>
            item.left >= card.left - 1 &&
            item.right <= card.right + 1 &&
            item.top >= card.top - 1 &&
            item.bottom <= card.bottom + 1,
        ),
        noOverlap: bounds.every((item, index, allBounds) =>
          allBounds.every(
            (other, otherIndex) =>
              index === otherIndex ||
              item.right <= other.left + 1 ||
              other.right <= item.left + 1 ||
              item.bottom <= other.top + 1 ||
              other.bottom <= item.top + 1,
          ),
        ),
        titleFits: content.scrollWidth <= content.clientWidth,
        acknowledgeHeight: acknowledge.getBoundingClientRect().height,
      };
    });
  expect(wideGeometry.columns).toBe(3);
  expect(wideGeometry.withinCard).toBe(true);
  expect(wideGeometry.noOverlap).toBe(true);
  expect(wideGeometry.titleFits).toBe(true);
  expect(wideGeometry.acknowledgeHeight).toBeGreaterThanOrEqual(44);

  await timeline.scrollIntoViewIfNeeded();
  await expect(timeline.locator('.timeline-columns')).toHaveText(
    /Time[\s\S]*Tag[\s\S]*Event[\s\S]*Source/,
  );
  await expect(timeline).toContainText('Failure activated: Utility loss');
  await expect(timeline).toContainText('Alarm Activated: Utility source unavailable');
  await expect(timeline.locator('.timeline-event__context').first()).toContainText(
    /Causation hmi-command/,
  );
  await page.screenshot({ path: testInfo.outputPath('pass4-timeline-events-1920x1080.png') });

  await page.setViewportSize({ width: 1280, height: 800 });
  await alarmConsole.scrollIntoViewIfNeeded();
  const narrowGeometry = await alarmList
    .locator('.alarm-row')
    .first()
    .evaluate((row) => {
      const content = row.querySelector<HTMLElement>('.alarm-row__content');
      const state = row.querySelector<HTMLElement>('.alarm-row__state');
      const acknowledge = row.querySelector<HTMLButtonElement>('.alarm-row__action button');
      if (!content || !state || !acknowledge) throw new Error('Alarm row is incomplete.');
      const contentBounds = content.getBoundingClientRect();
      const stateBounds = state.getBoundingClientRect();
      const acknowledgeBounds = acknowledge.getBoundingClientRect();
      return {
        columns: getComputedStyle(row).gridTemplateColumns.split(' ').length,
        stacked:
          contentBounds.bottom <= stateBounds.top + 1 &&
          stateBounds.bottom <= acknowledgeBounds.top + 1,
        pageFits: document.documentElement.scrollWidth <= window.innerWidth,
        listScrolls: row.parentElement!.scrollHeight > row.parentElement!.clientHeight,
      };
    });
  expect(narrowGeometry.columns).toBe(1);
  expect(narrowGeometry.stacked).toBe(true);
  expect(narrowGeometry.pageFits).toBe(true);
  expect(narrowGeometry.listScrolls).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('pass4-electrical-4-alarms-1280x800.png'),
  });

  await page.setViewportSize({ width: 1920, height: 1200 });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByTestId('interaction-selector').selectOption('touch');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-interaction-mode', 'touch');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath('pass4-flat-touch-header-1920x1200.png') });
  await alarmConsole.scrollIntoViewIfNeeded();
  const touchAcknowledge = alarmList.getByRole('button', { name: 'Acknowledge' }).first();
  await expect(touchAcknowledge).toBeVisible();
  await expect(touchAcknowledge).toHaveJSProperty('disabled', false);
  expect(
    await touchAcknowledge.evaluate((button) => button.getBoundingClientRect().height),
  ).toBeGreaterThanOrEqual(44);
  await page.screenshot({
    path: testInfo.outputPath('pass4-electrical-4-alarms-1920x1200-touch.png'),
  });

  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await page.getByRole('button', { name: 'Valve false indication' }).click();
  await expect(alarmList).toContainText('Valve position disagreement');
  await alarmConsole.scrollIntoViewIfNeeded();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.screenshot({ path: testInfo.outputPath('pass4-mechanical-warning-1920x1080.png') });
});

test('activates, clears, and resets valve false indication through the Mechanical Studio HMI', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await page.getByRole('button', { name: /select control valve/i }).click();

  const inspector = page.getByTestId('inspector-panel');
  const overview = inspector.getByTestId('faceplate-overview');
  const stateValue = (label: string) =>
    overview.getByText(label, { exact: true }).locator('xpath=following-sibling::dd');
  const alarms = page.getByRole('region', { name: 'Active alarms' });
  const timeline = page.getByRole('region', { name: 'Event timeline' });

  await expect(stateValue('Commanded')).toHaveText('100% open');
  await expect(stateValue('Physical')).toHaveText('100% open');
  await expect(stateValue('Indicated')).toHaveText('100% open');
  await expect(stateValue('Controller observed')).toHaveText('100% open');

  await expect(page.getByRole('button', { name: 'Valve false indication' })).toBeVisible();
  await page.getByRole('button', { name: 'Valve false indication' }).click();

  await expect(stateValue('Commanded')).toHaveText('100% open');
  await expect(stateValue('Physical')).toHaveText('100% open');
  await expect(stateValue('Indicated')).toHaveText('0% open');
  await expect(stateValue('Controller observed')).toHaveText('100% open');
  await expect(page.getByTestId('faceplate-divergence-summary')).toContainText(
    'Physical differs from Indicated',
  );
  await expect(alarms).toContainText('Valve position disagreement');
  await expect(timeline).toContainText('Failure activated: Valve false indication');
  await expect(timeline).toContainText('Alarm Activated');
  await expect(timeline).toContainText('Domain Mechanical State');

  await page.getByRole('button', { name: 'Valve false indication' }).click();
  await expect(stateValue('Indicated')).toHaveText('100% open');
  await expect(page.getByTestId('faceplate-divergence-summary')).toHaveCount(0);
  await expect(alarms).not.toContainText('Valve position disagreement');
  await expect(timeline).toContainText('Failure Cleared');
  await expect(timeline).toContainText('Alarm Cleared');

  await page.getByRole('button', { name: 'Valve false indication' }).click();
  await expect(alarms).toContainText('Valve position disagreement');
  await page.getByRole('button', { name: 'Reset', exact: true }).click();

  await expect(page.getByRole('button', { name: 'Valve false indication' })).toBeVisible();
  await expect(stateValue('Commanded')).toHaveText('100% open');
  await expect(stateValue('Physical')).toHaveText('100% open');
  await expect(stateValue('Indicated')).toHaveText('100% open');
  await expect(stateValue('Controller observed')).toHaveText('100% open');
  await expect(page.getByTestId('faceplate-divergence-summary')).toHaveCount(0);
  await expect(alarms).not.toContainText('Valve position disagreement');
});

test('renders fixed engineering symbols for every electrical and mechanical device', async ({
  page,
}) => {
  await page.goto('/');

  for (const equipmentId of [
    'UTILITY-A',
    'MAIN-A',
    'TRANSFORMER-A',
    'CRITICAL-BUS-A',
    'GENERATOR-A',
    'GEN-BREAKER-A',
    'UPS-A',
    'CRITICAL-LOAD',
    'MECHANICAL-DISTRIBUTION',
  ]) {
    await expect(page.getByTestId(`equipment-symbol-${equipmentId}`)).toBeVisible();
  }

  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  for (const equipmentId of [
    'MECH-DIST',
    'CHWP-1',
    'CHILLER-1',
    'CHW-SUPPLY',
    'CHW-VALVE-1',
    'CRAH-1',
    'CHW-RETURN',
  ]) {
    await expect(page.getByTestId(`equipment-symbol-${equipmentId}`)).toBeVisible();
  }
});

test('contains long equipment labels and keeps schematic node boundaries separate', async ({
  page,
}) => {
  await page.goto('/');
  await expectLongLabelsWithinNodeBoundaries(page);
  await expectNodesDoNotOverlap(page);

  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await expect(page.getByTestId('equipment-symbol-MECH-DIST')).toContainText('Mechanical');
  await expect(page.getByTestId('equipment-symbol-CHWP-1')).toContainText('Chilled-Water');
  await expect(page.getByTestId('equipment-symbol-CHW-SUPPLY')).toContainText('Supply');
  await expect(page.getByTestId('equipment-symbol-CHW-RETURN')).toContainText('Return');
  await expectLongLabelsWithinNodeBoundaries(page);
  await expectNodesDoNotOverlap(page);
});

test('uses diagram zoom controls and restores the default view', async ({ page }) => {
  await page.goto('/');

  const diagram = page.getByTestId('electrical-diagram');
  await expect(diagram).toHaveAttribute('data-zoom', '1.00');
  await page.getByRole('button', { name: 'Zoom in schematic' }).click();
  await expect(diagram).toHaveAttribute('data-zoom', '1.16');
  await page.getByRole('button', { name: 'Fit View' }).click();
  await expect(diagram).toHaveAttribute('data-zoom', '0.94');
  await page.getByRole('button', { name: 'Reset View' }).click();
  await expect(diagram).toHaveAttribute('data-zoom', '1.00');
});

test('prioritizes the Electrical Studio one-line workspace at supported resolutions', async ({
  page,
}, testInfo) => {
  for (const viewport of [
    { name: 'electrical-workspace-1280x800', width: 1280, height: 800 },
    { name: 'electrical-workspace-1536x864', width: 1536, height: 864 },
    { name: 'electrical-workspace-1920x1080', width: 1920, height: 1080 },
    { name: 'electrical-workspace-1920x1200', width: 1920, height: 1200 },
    { name: 'electrical-workspace-qhd', width: 2560, height: 1440 },
    { name: 'electrical-workspace-ultrawide', width: 3440, height: 1440 },
    { name: 'electrical-workspace-4k', width: 3840, height: 2160 },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');

    const panel = page.locator('.diagram-panel--electrical');
    const legend = panel.getByRole('list', { name: 'Diagram state legend' });
    const diagram = page.getByTestId('electrical-diagram');

    await expect(panel).toBeVisible();
    await expect(page.getByTestId('electrical-motion-guidance')).toHaveAttribute(
      'title',
      /Moving markers show an energized path or confirmed flow/,
    );
    await expect(panel.locator('.diagram-panel__meta-row > p')).toHaveCount(0);
    await expect(legend.getByRole('listitem')).toHaveCount(6);
    await expect(diagram).toHaveAttribute('viewBox', '34 -14 1204 642');

    const geometry = await panel.evaluate((element) => {
      const intersects = (first: DOMRect, second: DOMRect): boolean =>
        first.left < second.right &&
        first.right > second.left &&
        first.top < second.bottom &&
        first.bottom > second.top;
      const toolbar = element.querySelector<HTMLElement>('.diagram-panel__toolbar');
      const title = element.querySelector<HTMLElement>('.diagram-panel__title-group');
      const controlGroup = element.querySelector<HTMLElement>('.diagram-controls');
      const controls = Array.from(
        element.querySelectorAll<HTMLElement>('.diagram-controls button'),
      );
      const legendItems = Array.from(
        element.querySelectorAll<HTMLElement>('.diagram-legend__item'),
      );
      const viewportRegion = element.querySelector<HTMLElement>('.diagram-viewport');
      const diagram = element.querySelector<SVGSVGElement>('.studio-diagram');
      const firstName = element.querySelector<SVGTextElement>('.schematic-node__name');
      const inspector = document.querySelector<HTMLElement>('[data-testid="inspector-panel"]');
      if (
        toolbar === null ||
        title === null ||
        controlGroup === null ||
        viewportRegion === null ||
        diagram === null ||
        firstName === null ||
        inspector === null
      ) {
        throw new Error('The Electrical Studio workspace regions are missing.');
      }

      const toolbarBounds = toolbar.getBoundingClientRect();
      const titleBounds = title.getBoundingClientRect();
      const controlGroupBounds = controlGroup.getBoundingClientRect();
      const viewportBounds = viewportRegion.getBoundingClientRect();
      const diagramBounds = diagram.getBoundingClientRect();
      const inspectorBounds = inspector.getBoundingClientRect();
      const legendTops = legendItems.map((item) => item.getBoundingClientRect().top);
      // At 4K the viewport can be wider than the readable one-line canvas.
      // The Electrical-only CSS cap preserves full-height legibility instead
      // of stretching labels and equipment symbols across the entire screen.
      const readableDiagramWidth = Math.min(viewportBounds.width, 2800);

      return {
        toolbarHeight: toolbarBounds.height,
        controlsTouchViable: controls.every(
          (control) => control.getBoundingClientRect().height >= 44,
        ),
        controlsAlignedRight: controlGroupBounds.right <= toolbarBounds.right + 1,
        titleDoesNotOverlapControls: !intersects(titleBounds, controlGroupBounds),
        legendIsSingleRow:
          legendTops.length > 0 && Math.max(...legendTops) - Math.min(...legendTops) <= 1,
        diagramFitsAvailableViewport:
          diagramBounds.width >= readableDiagramWidth - 2 &&
          diagramBounds.width <= viewportBounds.width + 1 &&
          diagramBounds.height <= viewportBounds.height + 1,
        cardNameFontSize: Number.parseFloat(getComputedStyle(firstName).fontSize),
        viewportDoesNotOverlapInspector: !intersects(viewportBounds, inspectorBounds),
        pageHasOverflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });

    expect(geometry.toolbarHeight).toBeLessThanOrEqual(56);
    expect(geometry.controlsTouchViable).toBe(true);
    expect(geometry.controlsAlignedRight).toBe(true);
    expect(geometry.titleDoesNotOverlapControls).toBe(true);
    expect(geometry.legendIsSingleRow).toBe(true);
    expect(
      geometry.diagramFitsAvailableViewport,
      `Electrical workspace geometry at ${viewport.name}: ${JSON.stringify(geometry)}`,
    ).toBe(true);
    expect(geometry.cardNameFontSize).toBeGreaterThanOrEqual(14);
    expect(geometry.viewportDoesNotOverlapInspector).toBe(true);
    expect(geometry.pageHasOverflow).toBe(false);
    await expectLongLabelsWithinNodeBoundaries(page);
    await expectNodesDoNotOverlap(page);
    await page.screenshot({ path: testInfo.outputPath(`${viewport.name}.png`) });
  }
});

test('renders state-derived electrical motion without crossing an open breaker', async ({
  page,
}) => {
  await page.goto('/');

  const utilityMain = page.locator('[data-connection-id="utility-main"]');
  const transformerBus = page.locator('[data-connection-id="transformer-bus"]');
  await expect(utilityMain).toHaveAttribute('data-motion-state', 'static');
  await expect(utilityMain.locator('.connection__motion')).toHaveCount(1);
  await expect(transformerBus).toHaveAttribute('data-motion-state', 'static');

  await page.getByRole('button', { name: 'Run' }).click();
  await expect(utilityMain).toHaveAttribute('data-motion-state', 'active');
  await expect(utilityMain.locator('.connection__motion')).toHaveCSS(
    'animation-name',
    'electrical-path-motion',
  );

  await page.getByRole('button', { name: /select main breaker a/i }).click();
  await page.getByTestId('inspector-panel').getByRole('tab', { name: 'Commands' }).click();
  await page.getByTestId('inspector-panel').getByRole('button', { name: 'Open' }).click();
  await page.getByRole('button', { name: 'Step' }).click();

  await expect(utilityMain).toHaveAttribute('data-motion-state', 'static');
  await expect(transformerBus).toHaveAttribute('data-motion-state', 'inactive');
  await expect(transformerBus.locator('.connection__motion')).toHaveCount(0);
});

test('renders shared-kernel mechanical flow after the deterministic restart sequence', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Mechanical Studio' }).click();

  await page.getByRole('button', { name: 'Step' }).click();
  await page.getByRole('button', { name: /Simulation speed 1/ }).click();
  for (let count = 0; count < 6; count += 1) {
    await page.getByRole('button', { name: 'Step' }).click();
  }

  const fluidConnections = page.locator('[data-medium="fluid"]');
  await expect(fluidConnections).toHaveCount(6);
  await expect(
    fluidConnections.evaluateAll((connections) =>
      connections.every((connection) => connection.dataset.motionState === 'static'),
    ),
  ).resolves.toBe(true);
  await expect(page.locator('[data-medium="fluid"] .connection__motion')).toHaveCount(6);
  await expect(
    page.getByText('Moving markers show an energized path or confirmed flow'),
  ).toBeVisible();
});

test('supports full, reduced, and off motion with reduced-motion media support', async ({
  page,
}) => {
  await page.goto('/');
  const root = page.locator('html');
  const utilityMain = page.locator('[data-connection-id="utility-main"]');

  await page.getByRole('button', { name: 'Run' }).click();
  await expect(root).toHaveAttribute('data-motion-mode', 'full');
  await expect(utilityMain).toHaveAttribute('data-motion-state', 'active');
  await openSettings(page);
  const motion = page.getByTestId('motion-selector');

  await motion.selectOption('reduced');
  await expect(root).toHaveAttribute('data-motion-preference', 'reduced');
  await expect(root).toHaveAttribute('data-motion-mode', 'reduced');
  await expect(utilityMain.locator('.connection__motion')).toHaveCSS(
    'animation-name',
    'electrical-path-motion',
  );

  await motion.selectOption('off');
  await expect(root).toHaveAttribute('data-motion-mode', 'off');
  await expect(utilityMain).toHaveAttribute('data-motion-state', 'static');

  await motion.selectOption('full');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(root).toHaveAttribute('data-motion-mode', 'reduced');
});

test('resolves and persists interaction mode without changing selected equipment', async ({
  page,
}) => {
  await page.goto('/');
  const root = page.locator('html');

  await expect(root).toHaveAttribute('data-interaction-preference', 'auto');
  await expect(root).toHaveAttribute('data-interaction-mode', 'desktop');
  await page.getByRole('button', { name: /select generator a/i }).click();
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');
  await openSettings(page);
  const interaction = page.getByTestId('interaction-selector');

  await interaction.selectOption('touch');
  await expect(root).toHaveAttribute('data-interaction-preference', 'touch');
  await expect(root).toHaveAttribute('data-interaction-mode', 'touch');
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');
  await page.waitForTimeout(100);
  await page.reload();
  await openSettings(page);
  await expect(interaction).toHaveValue('touch');
  await expect(root).toHaveAttribute('data-interaction-mode', 'touch');

  await interaction.selectOption('auto');
  await expect(root).toHaveAttribute('data-interaction-preference', 'auto');
});

test('keeps faceplate selection while switching accessible tabs', async ({ page }) => {
  await page.goto('/');
  const faceplate = page.getByTestId('inspector-panel');
  await page.getByRole('button', { name: /select generator a/i }).click();
  await faceplate.getByRole('tab', { name: 'Commands' }).click();
  await expect(faceplate.getByRole('tab', { name: 'Commands' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(faceplate.getByRole('button', { name: 'Start Generator A' })).toBeVisible();
  await faceplate.getByRole('tab', { name: 'Interlocks' }).click();
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');
  await expect(faceplate.getByText('Controller context')).toBeVisible();
});

test('aligns persisted preference controls and keeps the faceplate to one bounded scroll region', async ({
  page,
}, testInfo) => {
  for (const viewport of [
    { width: 1920, height: 1080, name: 'preferences-and-faceplate-1920x1080' },
    { width: 1920, height: 1200, name: 'preferences-and-faceplate-1920x1200' },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await openSettings(page);

    const controlGeometry = await page.locator('.preference-control').evaluateAll((controls) =>
      controls.map((control) => {
        const label = control.querySelector<HTMLElement>('.preference-control__label');
        const field = control.querySelector<HTMLElement>('.preference-control__field');
        const status = control.querySelector<HTMLElement>('.preference-control__status');
        const swatch = control.querySelector<HTMLElement>('.theme-selector__swatch');
        const fieldBounds = field?.getBoundingClientRect();
        const swatchBounds = swatch?.getBoundingClientRect();

        return {
          labelTop: label?.getBoundingClientRect().top,
          fieldTop: fieldBounds?.top,
          fieldHeight: fieldBounds?.height,
          hasHelperStatus: status !== null,
          swatchInsideField:
            swatchBounds === undefined || fieldBounds === undefined
              ? true
              : swatchBounds.left >= fieldBounds.left &&
                swatchBounds.right <= fieldBounds.right &&
                swatchBounds.top >= fieldBounds.top &&
                swatchBounds.bottom <= fieldBounds.bottom,
        };
      }),
    );

    expect(controlGeometry).toHaveLength(3);
    const fieldHeights = controlGeometry
      .map((control) => control.fieldHeight)
      .filter((value): value is number => value !== undefined);
    expect(fieldHeights).toHaveLength(3);
    expect(Math.max(...fieldHeights) - Math.min(...fieldHeights)).toBeLessThanOrEqual(1);
    expect(fieldHeights.every((height) => height >= 44)).toBe(true);
    expect(controlGeometry.every((control) => !control.hasHelperStatus)).toBe(true);
    expect(controlGeometry.every((control) => control.swatchInsideField)).toBe(true);
    await closeSettings(page);

    const overflow = await page.getByTestId('inspector-panel').evaluate((faceplate) => {
      const tabList = faceplate.querySelector<HTMLElement>('[data-testid="faceplate-tabs"]');
      const content = faceplate.querySelector<HTMLElement>('[data-testid="faceplate-content"]');
      const overview = faceplate.querySelector<HTMLElement>('[data-testid="faceplate-overview"]');
      const nestedVerticalRegions = Array.from(faceplate.querySelectorAll<HTMLElement>('*')).filter(
        (element) => {
          if (element === content) return false;
          const style = getComputedStyle(element);
          return (
            /(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 1
          );
        },
      );

      return {
        faceplateHorizontal: faceplate.scrollWidth <= faceplate.clientWidth + 1,
        tabHorizontal: tabList !== null && tabList.scrollWidth <= tabList.clientWidth + 1,
        contentHorizontal: content !== null && content.scrollWidth <= content.clientWidth + 1,
        overviewHorizontal: overview !== null && overview.scrollWidth <= overview.clientWidth + 1,
        contentNeedsVerticalScroll:
          content !== null && content.scrollHeight > content.clientHeight + 1,
        nestedVerticalRegions: nestedVerticalRegions.length,
      };
    });

    expect(overflow.faceplateHorizontal).toBe(true);
    expect(overflow.tabHorizontal).toBe(true);
    expect(overflow.contentHorizontal).toBe(true);
    expect(overflow.overviewHorizontal).toBe(true);
    expect(overflow.contentNeedsVerticalScroll).toBe(false);
    expect(overflow.nestedVerticalRegions).toBe(0);
    await page.screenshot({ path: testInfo.outputPath(`${viewport.name}.png`) });

    if (viewport.height === 1200) {
      await openSettings(page);
      await page.getByTestId('interaction-selector').selectOption('touch');
      await closeSettings(page);
      await expect(page.locator('.hmi-shell')).toHaveAttribute('data-interaction-mode', 'touch');
      await page.screenshot({ path: testInfo.outputPath(`${viewport.name}-touch.png`) });
    }
  }
});

test('keeps faceplate tabs keyboard-accessible without horizontal overflow at safe height', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 930 });
  await page.goto('/');

  const faceplate = page.getByTestId('inspector-panel');
  const tabs = faceplate.getByRole('tab');
  await expect(tabs).toHaveCount(5);
  await expect(tabs).toHaveText(['Overview', 'Commands', 'Interlocks', 'Alarms', 'Trends']);

  const overview = faceplate.getByRole('tab', { name: 'Overview' });
  const commands = faceplate.getByRole('tab', { name: 'Commands' });
  await overview.focus();
  await page.keyboard.press('ArrowRight');
  await expect(commands).toBeFocused();
  await expect(commands).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Home');
  await expect(overview).toBeFocused();
  await expect(overview).toHaveCSS('outline-style', 'solid');

  const safeHeightScrollGeometry = await faceplate.evaluate((element) => {
    const content = element.querySelector<HTMLElement>('[data-testid="faceplate-content"]');
    const tabs = element.querySelector<HTMLElement>('[data-testid="faceplate-tabs"]');
    const verticalRegions = Array.from(element.querySelectorAll<HTMLElement>('*')).filter(
      (child) => {
        const style = getComputedStyle(child);
        return /(auto|scroll)/.test(style.overflowY) && child.scrollHeight > child.clientHeight + 1;
      },
    );

    return {
      horizontal: element.scrollWidth <= element.clientWidth + 1,
      tabHorizontal: tabs !== null && tabs.scrollWidth <= tabs.clientWidth + 1,
      contentHorizontal: content !== null && content.scrollWidth <= content.clientWidth + 1,
      verticalRegions: verticalRegions.length,
    };
  });

  expect(safeHeightScrollGeometry.horizontal).toBe(true);
  expect(safeHeightScrollGeometry.tabHorizontal).toBe(true);
  expect(safeHeightScrollGeometry.contentHorizontal).toBe(true);
  expect(safeHeightScrollGeometry.verticalRegions).toBeLessThanOrEqual(1);
  await page.screenshot({ path: testInfo.outputPath('faceplate-1920x930.png') });
});

test('separates Generator A state from its secondary reading in themes and interaction modes', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await page.getByRole('button', { name: /select generator a/i }).click();
  const faceplate = page.getByTestId('inspector-panel');
  await faceplate.getByRole('tab', { name: 'Commands' }).click();
  await page.getByRole('button', { name: 'Start Generator A' }).click();
  await faceplate.getByRole('tab', { name: 'Overview' }).click();
  await openSettings(page);

  const generator = page.getByTestId('equipment-symbol-GENERATOR-A');
  for (const theme of [
    { colorway: 'verdant-alloy', name: 'generator-verdant-alloy-dark' },
    { colorway: 'indigo-command', name: 'generator-indigo-command-dark' },
    { colorway: 'polar-crystal', name: 'generator-polar-crystal-dark' },
  ]) {
    await page.getByTestId('colorway-selector').selectOption(theme.colorway);
    await closeSettings(page);
    await expect(generator).toBeVisible();

    const stateGeometry = await generator.evaluate((node) => {
      const card = node.querySelector<SVGGraphicsElement>('[data-node-label-boundary]')?.getBBox();
      const primary = node.querySelector<SVGGraphicsElement>('[data-equipment-card-primary-state]');
      const secondary = node.querySelector<SVGGraphicsElement>(
        '[data-equipment-card-secondary-state]',
      );
      const primaryBounds = primary?.getBBox();
      const secondaryBounds = secondary?.getBBox();

      return {
        primaryText: primary?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
        secondaryText: secondary?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
        withinCard:
          card !== undefined && primaryBounds !== undefined && secondaryBounds !== undefined
            ? [primaryBounds, secondaryBounds].every(
                (bounds) =>
                  bounds.x >= card.x &&
                  bounds.y >= card.y &&
                  bounds.x + bounds.width <= card.x + card.width &&
                  bounds.y + bounds.height <= card.y + card.height,
              )
            : false,
        nonIntersecting:
          primaryBounds !== undefined && secondaryBounds !== undefined
            ? primaryBounds.y + primaryBounds.height <= secondaryBounds.y ||
              secondaryBounds.y + secondaryBounds.height <= primaryBounds.y ||
              primaryBounds.x + primaryBounds.width <= secondaryBounds.x ||
              secondaryBounds.x + secondaryBounds.width <= primaryBounds.x
            : false,
      };
    });

    expect(stateGeometry.primaryText).not.toBe('');
    expect(stateGeometry.secondaryText).not.toBe('');
    expect(stateGeometry.primaryText).not.toBe(stateGeometry.secondaryText);
    expect(stateGeometry.withinCard).toBe(true);
    expect(stateGeometry.nonIntersecting).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${theme.name}.png`) });
    await openSettings(page);
  }

  await page.getByTestId('interaction-selector').selectOption('touch');
  await closeSettings(page);
  await expect(faceplate.getByRole('tab', { name: 'Overview' })).toHaveCSS('min-height', '44px');
  await expectLongLabelsWithinNodeBoundaries(page);
});

test('captures representative tablet, desktop, QHD, 4K, and ultrawide views', async ({
  page,
}, testInfo) => {
  const captures = [
    { name: 'tablet-1920x1200', width: 1920, height: 1200 },
    { name: 'browser-safe-tablet-1920x1050', width: 1920, height: 1050 },
    { name: 'desktop-1920x1080', width: 1920, height: 1080 },
    { name: 'browser-safe-desktop-1920x930', width: 1920, height: 930 },
    { name: 'display-scaling-1536x864', width: 1536, height: 864 },
    { name: 'qhd-2560x1440', width: 2560, height: 1440 },
    { name: '4k-3840x2160', width: 3840, height: 2160 },
    { name: 'ultrawide-3440x1440', width: 3440, height: 1440 },
    { name: 'ultrawide-3840x1600', width: 3840, height: 1600 },
  ];

  for (const capture of captures) {
    await page.setViewportSize({ width: capture.width, height: capture.height });
    await page.goto('/');
    await expect(page.getByTestId('electrical-diagram')).toBeVisible();
    await expect(
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).resolves.toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${capture.name}.png`) });
  }
});

test('keeps theme, motion, interaction, and run controls available at primary targets', async ({
  page,
}) => {
  for (const viewport of [
    { width: 1920, height: 1200 },
    { width: 1920, height: 1080 },
    { width: 3840, height: 2160 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const controlBounds = await page
      .locator(
        '#colorway-preference, #motion-preference, #interaction-preference, .run-controls button',
      )
      .evaluateAll((controls) =>
        controls.map((control) => {
          const bounds = control.getBoundingClientRect();
          return bounds.width > 0 && bounds.height >= 44;
        }),
      );

    expect(controlBounds).not.toHaveLength(0);
    expect(controlBounds.every(Boolean)).toBe(true);
  }
});

test('keeps the HMI usable without page-level horizontal overflow at supported viewports', async ({
  page,
}) => {
  for (const viewport of [
    { width: 1920, height: 1080 },
    { width: 1920, height: 1200 },
    { width: 1920, height: 930 },
    { width: 2560, height: 1440 },
    { width: 2560, height: 1080 },
    { width: 3440, height: 1440 },
    { width: 3840, height: 2160 },
    { width: 1536, height: 864 },
    { width: 1366, height: 768 },
    { width: 1280, height: 800 },
    { width: 1024, height: 768 },
    { width: 800, height: 1280 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');

    await expect(page.getByTestId('electrical-diagram')).toBeVisible();
    await expect(page.getByTestId('inspector-equipment-name')).toBeVisible();
    await expect(
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).resolves.toBe(true);
    await expectLongLabelsWithinNodeBoundaries(page);
  }
});

test('keeps primary touch targets at least 44 CSS pixels', async ({ page }) => {
  await page.goto('/');

  const targetDimensions = await page.locator('[data-primary-target]').evaluateAll((elements) =>
    elements.map((element) => {
      const bounds = element.getBoundingClientRect();

      return { height: bounds.height, width: bounds.width };
    }),
  );

  expect(targetDimensions).not.toHaveLength(0);
  for (const target of targetDimensions) {
    expect(target.width).toBeGreaterThanOrEqual(44);
    expect(target.height).toBeGreaterThanOrEqual(44);
  }
});

test('uses the shared design-system treatment for prose and numeric faceplate rows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const foundation = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const rowMetrics = (selector: string) =>
      [...document.querySelectorAll<HTMLElement>(selector)].map((row) => {
        const label = row.querySelector<HTMLElement>('dt');
        const value = row.querySelector<HTMLElement>('dd');
        if (!label || !value) throw new Error(`Missing key/value content for ${selector}`);
        const rowBounds = row.getBoundingClientRect();
        const labelBounds = label.getBoundingClientRect();
        const valueBounds = value.getBoundingClientRect();
        return {
          labelRight: labelBounds.right,
          valueLeft: valueBounds.left,
          valueRight: valueBounds.right,
          rowRight: rowBounds.right,
          valueFontVariant: getComputedStyle(value).fontVariantNumeric,
          valueScrollWidth: value.scrollWidth,
          valueClientWidth: value.clientWidth,
        };
      });

    return {
      typography: [
        '--fs-micro',
        '--fs-xs',
        '--fs-sm',
        '--fs-md',
        '--fs-lg',
        '--fs-xl',
        '--fs-2xl',
      ].map((token) => root.getPropertyValue(token).trim()),
      spacing: ['--sp-1', '--sp-2', '--sp-3', '--sp-4', '--sp-5', '--sp-6'].map((token) =>
        root.getPropertyValue(token).trim(),
      ),
      target: root.getPropertyValue('--target-primary').trim(),
      divider: root.getPropertyValue('--border-divider').trim(),
      interactiveBorder: root.getPropertyValue('--border-interactive').trim(),
      proseRows: rowMetrics('.faceplate-status-details.key-value-list--prose > div'),
      numericRows: rowMetrics('.faceplate-measurements.key-value-list--numeric > div'),
      noHorizontalOverflow: document.documentElement.scrollWidth <= window.innerWidth,
    };
  });

  expect(foundation.typography).toEqual(['11px', '12px', '13px', '15px', '18px', '24px', '32px']);
  expect(foundation.spacing).toEqual(['4px', '8px', '12px', '16px', '24px', '32px']);
  expect(foundation.target).toBe('44px');
  expect(foundation.divider).not.toBe('');
  expect(foundation.divider).not.toBe(foundation.interactiveBorder);
  expect(foundation.noHorizontalOverflow).toBe(true);

  expect(foundation.proseRows).not.toHaveLength(0);
  for (const row of foundation.proseRows) {
    expect(row.labelRight).toBeLessThanOrEqual(row.valueLeft + 1);
    expect(row.valueRight).toBeLessThanOrEqual(row.rowRight + 1);
    expect(row.valueScrollWidth).toBeLessThanOrEqual(row.valueClientWidth);
  }

  expect(foundation.numericRows).not.toHaveLength(0);
  for (const row of foundation.numericRows) {
    expect(row.valueRight).toBeLessThanOrEqual(row.rowRight + 1);
    expect(row.valueFontVariant).toContain('tabular-nums');
    expect(row.valueScrollWidth).toBeLessThanOrEqual(row.valueClientWidth);
  }
});

test('supports keyboard navigation and a visible focus state', async ({ page }) => {
  await page.goto('/');

  const electricalStudio = page.getByRole('button', { name: 'Electrical Studio' });
  const mechanicalStudio = page.getByRole('button', { name: 'Mechanical Studio' });
  await electricalStudio.focus();
  await page.keyboard.press('Tab');
  await expect(mechanicalStudio).toBeFocused();
  await expect(mechanicalStudio).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('header-studio')).toHaveText('Mechanical Studio');

  const chiller = page.getByRole('button', { name: /select chiller 1/i });
  await chiller.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Chiller 1');
});

test('persists local studio preferences with the IndexedDB adapter', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await expect(page.getByTestId('header-studio')).toHaveText('Mechanical Studio');
  await page.waitForTimeout(100);
  await page.reload();

  await expect(page.getByTestId('header-studio')).toHaveText('Mechanical Studio');
});

test('falls back safely from corrupt persisted presentation preferences', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('critical-facilities-lab', 1);
      request.addEventListener('success', () => resolve(request.result));
      request.addEventListener('error', () => reject(request.error));
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('preferences', 'readwrite');
      const preferences = transaction.objectStore('preferences');
      preferences.put('not-a-studio', 'phase-1.active-studio');
      preferences.put('not-an-equipment-id', 'phase-1.selected-equipment.electrical');
      preferences.put('not-a-colorway', 'phase-3.colorway-preference');
      preferences.put('light', 'phase-3.appearance-preference');
      preferences.put('not-a-motion-mode', 'phase-3.motion-preference');
      preferences.put('not-an-interaction-mode', 'phase-3.interaction-preference');
      transaction.addEventListener('complete', () => resolve());
      transaction.addEventListener('error', () => reject(transaction.error));
    });
    database.close();
    localStorage.setItem('critical-facilities-lab.motion-preference', 'not-a-motion-mode');
    localStorage.setItem(
      'critical-facilities-lab.interaction-preference',
      'not-an-interaction-mode',
    );
  });

  await page.reload();
  await expect(page.getByTestId('header-studio')).toHaveText('Electrical Studio');
  await openSettings(page);
  await expect(page.getByTestId('colorway-selector')).toHaveValue('command-gold');
  await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'dark');
  await expect(page.getByTestId('motion-selector')).toHaveValue('full');
  await expect(page.getByTestId('interaction-selector')).toHaveValue('auto');
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Utility A');

  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('critical-facilities-lab', 1);
      request.addEventListener('success', () => resolve(request.result));
      request.addEventListener('error', () => reject(request.error));
    });
    const transaction = database.transaction('preferences', 'readwrite');
    transaction.objectStore('preferences').put('system', 'phase-3.appearance-preference');
    await new Promise<void>((resolve, reject) => {
      transaction.addEventListener('complete', () => resolve());
      transaction.addEventListener('error', () => reject(transaction.error));
    });
    database.close();
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'dark');
});

test('preserves presentation preferences through repeated shared-kernel resets', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await openSettings(page);
  await page.getByTestId('colorway-selector').selectOption('indigo-command');
  await page.getByTestId('motion-selector').selectOption('off');
  await page.getByTestId('interaction-selector').selectOption('touch');
  await closeSettings(page);

  for (let cycle = 0; cycle < 3; cycle += 1) {
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(page.getByTestId('simulation-time')).toHaveText('00:00:00');
    await expect(page.getByTestId('scenario-state')).toHaveText('Idle');
  }

  await page.reload();
  await expect(page.getByTestId('header-studio')).toHaveText('Mechanical Studio');
  await openSettings(page);
  await expect(page.getByTestId('colorway-selector')).toHaveValue('indigo-command');
  await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'dark');
  await expect(page.getByTestId('motion-selector')).toHaveValue('off');
  await expect(page.getByTestId('interaction-selector')).toHaveValue('touch');
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).resolves.toBe(true);
});

test('uses no required external runtime requests', async ({ page }) => {
  const externalRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== 'http://127.0.0.1:43173') {
      externalRequests.push(request.url());
    }
  });

  await page.goto('/');
  await page.waitForLoadState('networkidle');

  expect(externalRequests).toEqual([]);
});

test('clears stale service-worker caches and reloads the current production shell offline', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('header-studio')).toHaveText('Electrical Studio');

  await page.waitForFunction(async () => {
    if (!('serviceWorker' in navigator)) {
      return false;
    }

    await navigator.serviceWorker.ready;
    return true;
  });

  await page.evaluate(async () => {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((registration) => registration.unregister()));
    await Promise.all((await caches.keys()).map((cacheName) => caches.delete(cacheName)));
  });
  await page.waitForFunction(
    async () => (await navigator.serviceWorker.getRegistrations()).length === 0,
  );

  await page.goto('/', { waitUntil: 'networkidle' });
  await openSettings(page);
  await expect(page.getByTestId('colorway-selector')).toBeVisible();
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Utility A');
  await page.waitForFunction(
    async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated',
  );
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByTestId('header-studio')).toHaveText('Electrical Studio');
  await expect(page.locator('.simulation-state-readout strong')).toHaveText('Paused');
});

test('runs the Integrated Utility Failure scenario through both shared-kernel studios', async ({
  page,
}) => {
  await page.goto('/');
  const scenario = page.getByRole('region', { name: 'Integrated Utility Failure' });
  await expect(scenario).toBeVisible();
  await expect(scenario.getByRole('button', { name: 'Start scenario' })).toBeEnabled();
  await scenario.getByRole('button', { name: 'Start scenario' }).click();
  await expect(page.getByTestId('scenario-state')).toHaveText('Electrical Transfer');
  await expect(page.getByTestId('scenario-active-step')).toContainText('Utility A failure');

  await page.getByRole('button', { name: /simulation speed 1/i }).click();
  await page.getByRole('button', { name: /simulation speed 2/i }).click();
  for (let index = 0; index < 9; index += 1) {
    await page.getByRole('button', { name: 'Step', exact: true }).click();
  }

  await expect(page.getByTestId('scenario-state')).toHaveText('Complete');
  await expect(page.getByTestId('scenario-critical-interruption')).toHaveText('0 ms');
  await expect(scenario.getByText('Emergency Operation Stable')).toBeVisible();
  await expect(scenario.locator('[data-complete="true"]')).toHaveCount(9);
  await expect(page.getByTestId('timeline-scroll-region')).toContainText(
    'Domain Scenario Milestone Completed',
  );

  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await expect(page.getByTestId('header-studio')).toHaveText('Mechanical Studio');
  await page.getByRole('button', { name: /select chilled-water pump 1/i }).click();
  await expect(page.getByTestId('inspector-panel')).toContainText('RUNNING');
  await expect(page.getByTestId('timeline-scroll-region')).toContainText(
    'Mechanical restart: STARTING_PUMP',
  );
});

test('shows scenario failure, reset, keyboard focus, and compact layout without changing independent controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await page.getByRole('button', { name: 'Pump start fail' }).click();
  const scenario = page.getByRole('region', { name: 'Integrated Utility Failure' });
  await scenario.getByRole('button', { name: 'Start scenario' }).click();
  await page.getByRole('button', { name: /simulation speed 1/i }).click();
  await page.getByRole('button', { name: /simulation speed 2/i }).click();
  for (let index = 0; index < 9; index += 1) {
    await page.getByRole('button', { name: 'Step', exact: true }).click();
  }

  await expect(page.getByTestId('scenario-state')).toHaveText('Failed');
  await expect(page.getByTestId('scenario-blocking-reason')).toContainText('Pump');
  await expect(page.getByTestId('timeline-scroll-region')).toContainText(
    'Integrated scenario failed',
  );
  await scenario.getByRole('button', { name: 'Reset scenario' }).focus();
  await expect(scenario.getByRole('button', { name: 'Reset scenario' })).toHaveCSS(
    'outline-style',
    'solid',
  );
  const target = await scenario
    .getByRole('button', { name: 'Reset scenario' })
    .evaluate((button) => button.getBoundingClientRect());
  expect(target.width).toBeGreaterThanOrEqual(44);
  expect(target.height).toBeGreaterThanOrEqual(44);
  await scenario.getByRole('button', { name: 'Reset scenario' }).click();
  await expect(page.getByTestId('scenario-state')).toHaveText('Idle');
  await expect(page.getByTestId('scenario-blocking-reason')).toHaveText('None');
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).resolves.toBe(true);
});

test('presents Integrated Scenario as a responsive command center without changing its controls', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const scenario = page.getByRole('region', { name: 'Integrated Utility Failure' });
  const automation = page.getByRole('region', { name: 'Logic panel' });
  const alarms = page.getByRole('region', { name: 'Active alarms' });
  const timeline = page.getByRole('region', { name: 'Event timeline' });
  await expect(scenario).toBeVisible();
  await expect(automation).toContainText('Controller');
  await expect(automation).toContainText('Active step');
  await expect(automation).toContainText('State');
  await expect(alarms).toContainText('No active electrical alarms');
  await expect(timeline.locator('.timeline-columns')).toHaveText(
    /Time[\s\S]*Tag[\s\S]*Event[\s\S]*Source/,
  );
  await expect(scenario.locator('.scenario-milestones li')).toHaveCount(9);

  const layout = await page.evaluate(() => {
    const bounds = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) throw new Error(`Missing ${selector}`);
      return element.getBoundingClientRect().toJSON();
    };
    const milestoneHeights = [
      ...document.querySelectorAll<HTMLElement>('.scenario-milestones li'),
    ].map((item) => item.getBoundingClientRect().height);
    const actionBounds = [
      ...document.querySelectorAll<HTMLElement>('.scenario-actions button'),
    ].map((button) => button.getBoundingClientRect().toJSON());
    return {
      scenario: bounds('.scenario-panel'),
      automation: bounds('.operations-panel--automation'),
      alarms: bounds('.operations-panel--alarms'),
      timeline: bounds('.operations-panel--timeline'),
      milestoneHeights,
      actionBounds,
      noHorizontalOverflow: document.documentElement.scrollWidth <= window.innerWidth,
    };
  });

  expect(layout.noHorizontalOverflow).toBe(true);
  expect(layout.scenario.width).toBeGreaterThan(layout.automation.width);
  expect(layout.scenario.right).toBeLessThanOrEqual(layout.automation.left + 1);
  expect(layout.automation.right).toBeLessThanOrEqual(layout.alarms.left + 1);
  expect(layout.timeline.top).toBeGreaterThanOrEqual(
    Math.max(layout.scenario.bottom, layout.automation.bottom, layout.alarms.bottom),
  );
  expect(layout.timeline.left).toBeLessThanOrEqual(layout.scenario.left + 1);
  expect(layout.timeline.right).toBeGreaterThanOrEqual(layout.alarms.right - 1);
  expect(
    Math.max(...layout.milestoneHeights) - Math.min(...layout.milestoneHeights),
  ).toBeLessThanOrEqual(1);
  expect(layout.actionBounds).toHaveLength(4);
  expect(layout.actionBounds.every((button) => button.height >= 44)).toBe(true);
  expect(
    Math.max(...layout.actionBounds.map((button) => button.y)) -
      Math.min(...layout.actionBounds.map((button) => button.y)),
  ).toBeLessThanOrEqual(1);

  const activeStep = automation.locator('.automation-readouts__active-step dd');
  await page.getByRole('button', { name: 'Utility loss' }).click();
  await expect(activeStep).toHaveText('VALIDATING_UTILITY_LOSS');
  await expect(activeStep.locator('wbr')).toHaveCount(1);
  await automation.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('pass4-automation-electrical-1280x800.png'),
  });

  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await page.getByTestId('equipment-symbol-CHW-SUPPLY').click();
  await expect(automation.locator('.automation-readouts__controller dd')).toHaveText(
    'Header monitor · evaluated',
  );
  await expect(automation.locator('.automation-readouts__active-step dd')).toHaveText(
    'WAITING_FOR_POWER',
  );
  await expect(automation.locator('.automation-readouts__active-step dd wbr')).toHaveCount(1);

  const verifyAutomationReadouts = async () => {
    const readoutGeometry = await automation
      .locator('.automation-readouts')
      .evaluate((readouts) => {
        const metrics = (selector: string) => {
          const element = readouts.querySelector<HTMLElement>(selector);
          if (!element) throw new Error(`Missing automation readout ${selector}`);
          const style = getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return {
            clientWidth: element.clientWidth,
            scrollWidth: element.scrollWidth,
            height: rect.height,
            lineHeight: Number.parseFloat(style.lineHeight),
            whiteSpace: style.whiteSpace,
            overflowWrap: style.overflowWrap,
            left: rect.left,
            right: rect.right,
          };
        };
        const panel = readouts.closest<HTMLElement>('.operations-panel');
        if (!panel) throw new Error('Missing Automation panel.');
        const panelBounds = panel.getBoundingClientRect();
        return {
          controller: metrics('.automation-readouts__controller dd'),
          activeStep: metrics('.automation-readouts__active-step dd'),
          activeStepWithinPanel: (() => {
            const activeStep = readouts.querySelector<HTMLElement>(
              '.automation-readouts__active-step dd',
            );
            if (!activeStep) throw new Error('Missing active Automation step.');
            const bounds = activeStep.getBoundingClientRect();
            return bounds.left >= panelBounds.left - 1 && bounds.right <= panelBounds.right + 1;
          })(),
          noHorizontalOverflow: document.documentElement.scrollWidth <= window.innerWidth,
        };
      });

    expect(readoutGeometry.noHorizontalOverflow).toBe(true);
    expect(readoutGeometry.activeStepWithinPanel).toBe(true);
    expect(readoutGeometry.activeStep.scrollWidth).toBeLessThanOrEqual(
      readoutGeometry.activeStep.clientWidth,
    );
    expect(readoutGeometry.activeStep.height).toBeGreaterThanOrEqual(
      readoutGeometry.activeStep.lineHeight,
    );
    expect(readoutGeometry.activeStep.whiteSpace).toBe('normal');
    expect(readoutGeometry.activeStep.overflowWrap).toBe('anywhere');
    expect(readoutGeometry.controller.scrollWidth).toBeLessThanOrEqual(
      readoutGeometry.controller.clientWidth,
    );
    expect(readoutGeometry.controller.height).toBeLessThanOrEqual(
      readoutGeometry.controller.lineHeight * 2 + 1,
    );
  };

  await verifyAutomationReadouts();
  await automation.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('pass4-automation-mechanical-1280x800.png'),
  });

  for (const viewport of [
    { width: 1536, height: 864 },
    { width: 1920, height: 1080 },
    { width: 1920, height: 1200 },
    { width: 2560, height: 1440 },
    { width: 3440, height: 1440 },
    { width: 3840, height: 2160 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(scenario).toBeVisible();
    await expect(timeline).toBeVisible();
    await expect(
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).resolves.toBe(true);
    await verifyAutomationReadouts();
  }

  await page.setViewportSize({ width: 1920, height: 1200 });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByTestId('interaction-selector').selectOption('touch');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-interaction-mode', 'touch');
  await verifyAutomationReadouts();
});
