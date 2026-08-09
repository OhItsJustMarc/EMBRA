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
  '--state-selected',
] as const;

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

async function expectCurrentBrandAsset(
  page: Page,
  variant: 'icon' | 'wordmark',
  appearance: 'light' | 'dark',
): Promise<void> {
  await expect
    .poll(() =>
      page
        .getByTestId('emma-brand')
        .locator('img')
        .evaluate((image) => (image as HTMLImageElement).currentSrc),
    )
    .toMatch(new RegExp(`emma-${variant}-${appearance}\\.png$`));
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
  await expect(page.getByTestId('colorway-selector')).toBeVisible();
  await expect(page.getByTestId('appearance-selector')).toBeVisible();
  await expect(page.getByText('Equipment faceplate', { exact: true })).toBeVisible();
  await expect(page.locator('[data-build-marker="phase-5-integrated-scenario"]')).toBeVisible();
  await expect(
    page.getByRole('contentinfo', { name: 'Application release identity' }),
  ).toContainText('EMMA MVP 0.1');
});

test('offers the ten neutral colorways with a separate appearance preference', async ({ page }) => {
  await page.goto('/');

  const colorwaySelector = page.getByTestId('colorway-selector');
  const appearanceSelector = page.getByTestId('appearance-selector');
  await expect(colorwaySelector).toHaveValue('command-gold');
  await expect(appearanceSelector).toHaveValue('dark');
  await expect(colorwaySelector.locator('option')).toHaveCount(10);
  await expect(colorwaySelector.locator('option')).toHaveText(
    colorways.map((colorway) => colorway.label),
  );
  await expect(appearanceSelector.locator('option')).toHaveText(['Light', 'Dark', 'System']);

  for (const colorway of colorways) {
    await expect(colorwaySelector.locator(`option[value="${colorway.id}"]`)).toHaveCount(1);
  }
});

test('selects every light and dark colorway, applies root attributes, and keeps operational tokens fixed', async ({
  page,
}) => {
  await page.goto('/');
  const colorwaySelector = page.getByTestId('colorway-selector');
  const appearanceSelector = page.getByTestId('appearance-selector');
  const initialOperationalTokens = await page.evaluate((tokenNames) => {
    const styles = getComputedStyle(document.documentElement);
    return Object.fromEntries(
      tokenNames.map((name) => [name, styles.getPropertyValue(name).trim()]),
    );
  }, operationalTokenNames);

  for (const colorway of colorways) {
    await colorwaySelector.selectOption(colorway.id);

    for (const appearance of ['light', 'dark'] as const) {
      await appearanceSelector.selectOption(appearance);
      await expect(page.locator('html')).toHaveAttribute('data-theme-family', colorway.id);
      await expect(page.locator('html')).toHaveAttribute('data-appearance-preference', appearance);
      await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', appearance);
      await expect(colorwaySelector).toHaveValue(colorway.id);
      await expect(appearanceSelector).toHaveValue(appearance);

      const themeState = await page.evaluate((tokenNames) => {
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
            tokenNames.map((name) => [name, rootStyles.getPropertyValue(name).trim()]),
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
          surfaceOne: resolveColor(rootStyles.getPropertyValue('--surface-1')),
          surfaceThree: resolveColor(rootStyles.getPropertyValue('--surface-3')),
          diagramBackground: resolveColor(rootStyles.getPropertyValue('--diagram-background')),
        };
      }, operationalTokenNames);

      expect(themeState.operationalTokens).toEqual(initialOperationalTokens);
      expect(themeState.header).toBe(themeState.surfaceOne);
      expect(themeState.navigation).toBe(themeState.surfaceOne);
      expect(themeState.inspector).toBe(themeState.surfaceOne);
      expect(themeState.selector).toBe(themeState.surfaceThree);
      expect(themeState.controls).toBe(themeState.surfaceThree);
      expect(themeState.viewport).toBe(themeState.diagramBackground);
      expect(themeState.canvasFill).toBe(themeState.diagramBackground);
    }
  }
});

test('selects transparent header branding from resolved appearance independently of colorway', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  const colorwaySelector = page.getByTestId('colorway-selector');
  const appearanceSelector = page.getByTestId('appearance-selector');
  const brand = page.getByTestId('emma-brand');

  for (const colorway of colorways) {
    await colorwaySelector.selectOption(colorway.id);
    for (const appearance of ['light', 'dark'] as const) {
      await appearanceSelector.selectOption(appearance);
      await expect(brand).toHaveAttribute('data-brand-appearance', appearance);
      await expectCurrentBrandAsset(page, 'wordmark', appearance);
    }
  }

  await page.emulateMedia({ colorScheme: 'light' });
  await appearanceSelector.selectOption('system');
  await expect(brand).toHaveAttribute('data-brand-appearance', 'light');
  await expectCurrentBrandAsset(page, 'wordmark', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(brand).toHaveAttribute('data-brand-appearance', 'dark');
  await expectCurrentBrandAsset(page, 'wordmark', 'dark');

  for (const [colorway, appearance] of [
    ['polar-crystal', 'light'],
    ['command-gold', 'dark'],
    ['crimson-steel', 'dark'],
    ['neon-pulse', 'light'],
    ['indigo-command', 'dark'],
  ] as const) {
    await colorwaySelector.selectOption(colorway);
    await appearanceSelector.selectOption(appearance);
    await page.screenshot({ path: testInfo.outputPath(`emma-${colorway}-${appearance}.png`) });
  }
});

test('keeps the EMMA header brand proportional, non-overlapping, and state-safe across its fallback', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1200 });
  await page.goto('/');
  await page.getByRole('button', { name: /select generator a/i }).click();
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  const path = page.locator('[data-connection-id="utility-main"]');
  await expect(path).toHaveAttribute('data-motion-state', 'active');

  const geometry = await page.evaluate(() => {
    const brand = document.querySelector<HTMLElement>('[data-testid="emma-brand"]');
    const image = brand?.querySelector<HTMLImageElement>('img');
    const readouts = document.querySelector<HTMLElement>('.hmi-header__readouts');
    const selectors = [
      document.querySelector<HTMLElement>('#appearance-preference'),
      document.querySelector<HTMLElement>('#motion-preference'),
      document.querySelector<HTMLElement>('#interaction-preference'),
      ...Array.from(document.querySelectorAll<HTMLElement>('.run-controls button')),
    ];
    if (
      brand === null ||
      image == null ||
      readouts === null ||
      selectors.some((node) => node === null)
    ) {
      throw new Error('The required header brand or operational controls are missing.');
    }
    const brandBounds = brand.getBoundingClientRect();
    const overlaps = (candidate: HTMLElement): boolean => {
      const bounds = candidate.getBoundingClientRect();
      return (
        brandBounds.left < bounds.right &&
        brandBounds.right > bounds.left &&
        brandBounds.top < bounds.bottom &&
        brandBounds.bottom > bounds.top
      );
    };
    const imageBounds = image.getBoundingClientRect();

    return {
      appearance: brand.dataset.brandAppearance,
      source: image.currentSrc,
      objectFit: getComputedStyle(image).objectFit,
      imageRatio: imageBounds.width / imageBounds.height,
      intrinsicRatio: image.naturalWidth / image.naturalHeight,
      brandInsideHeader: brandBounds.top >= 0 && brandBounds.bottom <= window.innerHeight,
      overlapsReadouts: overlaps(readouts),
      overlapsControls: selectors.map((selector) => overlaps(selector!)),
      noPageOverflow: document.documentElement.scrollWidth <= window.innerWidth,
    };
  });

  expect(geometry.appearance).toBe('dark');
  expect(geometry.source).toMatch(/emma-wordmark-dark\.png$/);
  expect(geometry.objectFit).toBe('contain');
  expect(Math.abs(geometry.imageRatio - geometry.intrinsicRatio)).toBeLessThanOrEqual(0.1);
  expect(geometry.brandInsideHeader).toBe(true);
  expect(geometry.overlapsReadouts).toBe(false);
  expect(geometry.overlapsControls.every((overlap) => !overlap)).toBe(true);
  expect(geometry.noPageOverflow).toBe(true);
  await page.getByTestId('interaction-selector').selectOption('touch');
  await page.screenshot({
    path: testInfo.outputPath('emma-header-dark-wordmark-touch-1920x1200.png'),
  });

  const beforeAppearanceChange = await page.getByTestId('emma-brand').boundingBox();
  await page.getByTestId('appearance-selector').selectOption('light');
  await expect(page.getByTestId('emma-brand')).toHaveAttribute('data-brand-appearance', 'light');
  await expectCurrentBrandAsset(page, 'wordmark', 'light');
  const afterAppearanceChange = await page.getByTestId('emma-brand').boundingBox();
  expect(beforeAppearanceChange).not.toBeNull();
  expect(afterAppearanceChange).not.toBeNull();
  expect(
    Math.abs(beforeAppearanceChange!.width - afterAppearanceChange!.width),
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(beforeAppearanceChange!.height - afterAppearanceChange!.height),
  ).toBeLessThanOrEqual(1);
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');
  await expect(path).toHaveAttribute('data-motion-state', 'active');
  await page.screenshot({ path: testInfo.outputPath('emma-header-light-wordmark-1920x1200.png') });

  await page.setViewportSize({ width: 1536, height: 864 });
  await expectCurrentBrandAsset(page, 'icon', 'light');
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).resolves.toBe(true);
  await page.screenshot({ path: testInfo.outputPath('emma-header-icon-fallback-1536x864.png') });
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
});

test('keeps primary and secondary text readable in every resolved colorway', async ({ page }) => {
  await page.goto('/');
  const colorwaySelector = page.getByTestId('colorway-selector');
  const appearanceSelector = page.getByTestId('appearance-selector');

  for (const colorway of colorways) {
    await colorwaySelector.selectOption(colorway.id);

    for (const appearance of ['light', 'dark'] as const) {
      await appearanceSelector.selectOption(appearance);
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
  }
});

test('persists colorway and appearance preferences while system retains the family', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');

  const colorwaySelector = page.getByTestId('colorway-selector');
  const appearanceSelector = page.getByTestId('appearance-selector');
  await colorwaySelector.focus();
  await page.keyboard.press('End');
  await expect(colorwaySelector).toHaveValue('indigo-command');
  await appearanceSelector.selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme-family', 'indigo-command');
  await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'dark');

  await page.waitForTimeout(100);
  await page.reload();
  await expect(colorwaySelector).toHaveValue('indigo-command');
  await expect(appearanceSelector).toHaveValue('dark');

  await page.emulateMedia({ colorScheme: 'light' });
  await appearanceSelector.selectOption('system');
  await expect(page.locator('html')).toHaveAttribute('data-appearance-preference', 'system');
  await expect(page.locator('html')).toHaveAttribute('data-theme-family', 'indigo-command');
  await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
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
  await expect(page.getByTestId('colorway-selector')).toHaveValue('command-gold');
  await expect(page.getByTestId('appearance-selector')).toHaveValue('dark');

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

  await page.getByTestId('colorway-selector').selectOption('indigo-command');
  await page.getByTestId('appearance-selector').selectOption('dark');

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
  const colorwaySelector = page.getByTestId('colorway-selector');
  const appearanceSelector = page.getByTestId('appearance-selector');
  const captures = [
    ['verdant-alloy', 'dark'],
    ['command-gold', 'dark'],
    ['emerald-signal', 'dark'],
    ['polar-crystal', 'light'],
    ['tungsten-gold', 'dark'],
    ['azure-lab', 'dark'],
    ['arc-violet', 'dark'],
    ['crimson-steel', 'dark'],
    ['neon-pulse', 'light'],
    ['indigo-command', 'dark'],
    ['indigo-command', 'light'],
  ] as const;

  for (const [colorway, appearance] of captures) {
    await colorwaySelector.selectOption(colorway);
    await appearanceSelector.selectOption(appearance);
    await expect(page.locator('html')).toHaveAttribute('data-theme-family', colorway);
    await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', appearance);
    await expectLongLabelsWithinNodeBoundaries(page);
    await expect(
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).resolves.toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`${colorway}-${appearance}-electrical.png`),
    });
  }

  await page.emulateMedia({ colorScheme: 'dark' });
  await appearanceSelector.selectOption('system');
  await expect(page.locator('html')).toHaveAttribute('data-resolved-appearance', 'dark');
  await page.screenshot({ path: testInfo.outputPath('indigo-command-system-dark.png') });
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
  await expect(page.getByTestId('electrical-diagram')).toHaveAttribute('data-zoom', '0.86');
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
  await expect(page.getByTestId('electrical-diagram')).toHaveAttribute('data-zoom', '0.86');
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

test('keeps concise operational header values readable and controls separated at supported widths', async ({
  page,
}, testInfo) => {
  const viewports = [
    { name: 'header-1920x1080', width: 1920, height: 1080 },
    { name: 'header-1920x930', width: 1920, height: 930 },
    { name: 'header-1920x1200-touch', width: 1920, height: 1200, touch: true },
    { name: 'header-1920x1050', width: 1920, height: 1050 },
    { name: 'header-1536x864', width: 1536, height: 864 },
    { name: 'header-2560x1440', width: 2560, height: 1440 },
    { name: 'header-3840x2160', width: 3840, height: 2160 },
    { name: 'header-3440x1440', width: 3440, height: 1440 },
    { name: 'header-3840x1600', width: 3840, height: 1600 },
    { name: 'header-1280x800', width: 1280, height: 800 },
    { name: 'header-1024x768', width: 1024, height: 768 },
  ];

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');
    if (viewport.touch) {
      await page.getByTestId('interaction-selector').selectOption('touch');
    }

    const header = page.locator('.hmi-header');
    const readouts = header.locator('.hmi-header__readouts');
    await expect(readouts.locator('strong')).toHaveText([
      'Electrical Studio',
      'Training',
      'Paused',
      '00:00:00',
      '0 Active',
    ]);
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
      );
      const preferenceControls = Array.from(
        element.querySelectorAll<HTMLElement>('.preference-control'),
      );
      const commandControls = Array.from(
        element.querySelectorAll<HTMLElement>('.run-controls button'),
      );
      const readoutBounds = readouts.map(boundsOf);
      const preferenceBounds = preferenceControls.map(boundsOf);
      const commandBounds = commandControls.map(boundsOf);
      const brand = element.querySelector<HTMLElement>('[data-testid="emma-brand"]');
      const identity = element.querySelector<HTMLElement>('.hmi-header__identity-context');
      const status = element.querySelector<HTMLElement>('.hmi-header__readouts');
      const preferences = element.querySelector<HTMLElement>('.hmi-header__display-controls');
      const commands = element.querySelector<HTMLElement>('.run-controls');
      const statusBounds = status === null ? undefined : boundsOf(status);
      const preferenceRegionBounds = preferences === null ? undefined : boundsOf(preferences);
      const commandRegionBounds = commands === null ? undefined : boundsOf(commands);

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
        brandDoesNotOverlapTitle:
          brand !== null && identity !== null
            ? !intersects(boundsOf(brand), boundsOf(identity))
            : false,
        brandDoesNotOverlapStatus:
          brand !== null && statusBounds !== undefined
            ? !intersects(boundsOf(brand), statusBounds)
            : false,
        identityText: identity?.textContent?.replace(/\s+/g, ' ').trim(),
        statusLabelTops: readouts.map(
          (readout) => readout.querySelector<HTMLElement>('span')?.getBoundingClientRect().top,
        ),
        statusValueTops: readouts.map(
          (readout) => readout.querySelector<HTMLElement>('strong')?.getBoundingClientRect().top,
        ),
        preferencesDoNotOverlapCommands: preferenceBounds.every((bounds) =>
          commandBounds.every((command) => !intersects(bounds, command)),
        ),
        statusDoesNotOverlapCommands:
          statusBounds !== undefined && commandRegionBounds !== undefined
            ? !intersects(statusBounds, commandRegionBounds)
            : false,
        commandGapFromOperationalRegion:
          statusBounds !== undefined &&
          preferenceRegionBounds !== undefined &&
          commandRegionBounds !== undefined
            ? commandRegionBounds.left - Math.max(statusBounds.right, preferenceRegionBounds.right)
            : undefined,
        preferenceAlignment: preferenceControls.map((control) => ({
          labelTop: control
            .querySelector<HTMLElement>('.preference-control__label')
            ?.getBoundingClientRect().top,
          fieldTop: control
            .querySelector<HTMLElement>('.preference-control__field')
            ?.getBoundingClientRect().top,
          fieldHeight: control
            .querySelector<HTMLElement>('.preference-control__field')
            ?.getBoundingClientRect().height,
          statusTop: control
            .querySelector<HTMLElement>('.preference-control__status')
            ?.getBoundingClientRect().top,
        })),
        commandTops: commandBounds.map((bounds) => bounds.top),
        commandHeights: commandBounds.map((bounds) => bounds.height),
      };
    });

    expect(geometry.headerFits).toBe(true);
    expect(geometry.pageFits).toBe(true);
    expect(geometry.readoutTexts).toEqual([
      'ViewElectrical Studio',
      'ModeTraining',
      'SimulationPausedTimers are paused. Run advances time; Step advances exactly 1s.',
      'Time00:00:00',
      'Alarms0 Active',
    ]);
    expect(geometry.readoutsAreUnclipped).toBe(true);
    expect(geometry.readoutsDoNotOverlap).toBe(true);
    expect(geometry.brandDoesNotOverlapTitle).toBe(true);
    expect(geometry.brandDoesNotOverlapStatus).toBe(true);
    expect(geometry.identityText).toBe('Critical Facilities Lab');
    expect(geometry.preferencesDoNotOverlapCommands).toBe(true);
    expect(geometry.statusDoesNotOverlapCommands).toBe(true);
    expect(geometry.preferenceAlignment).toHaveLength(4);
    expect(geometry.commandTops).toHaveLength(5);
    expect(geometry.commandHeights.every((height) => height >= 44)).toBe(true);
    expect(
      Math.max(...geometry.commandTops) - Math.min(...geometry.commandTops),
    ).toBeLessThanOrEqual(1);
    expect(
      Math.max(...geometry.commandHeights) - Math.min(...geometry.commandHeights),
    ).toBeLessThanOrEqual(1);

    for (const values of [geometry.statusLabelTops, geometry.statusValueTops]) {
      expect(values.every((value): value is number => value !== undefined)).toBe(true);
      const numericValues = values.filter((value): value is number => value !== undefined);
      expect(Math.max(...numericValues) - Math.min(...numericValues)).toBeLessThanOrEqual(1);
    }

    if (viewport.width >= 1121) {
      expect(geometry.commandGapFromOperationalRegion).toBeGreaterThanOrEqual(0);
      expect(geometry.commandGapFromOperationalRegion).toBeLessThanOrEqual(24);
    }

    if (viewport.width >= 1536) {
      const labels = geometry.preferenceAlignment.map((control) => control.labelTop);
      const fields = geometry.preferenceAlignment.map((control) => control.fieldTop);
      const statuses = geometry.preferenceAlignment.map((control) => control.statusTop);
      const heights = geometry.preferenceAlignment.map((control) => control.fieldHeight);
      for (const values of [labels, fields, statuses, heights]) {
        expect(values.every((value): value is number => value !== undefined)).toBe(true);
        const numericValues = values.filter((value): value is number => value !== undefined);
        expect(Math.max(...numericValues) - Math.min(...numericValues)).toBeLessThanOrEqual(1);
      }
    }

    if (
      viewport.name === 'header-1920x1080' ||
      viewport.name === 'header-1920x1200-touch' ||
      viewport.name === 'header-1536x864' ||
      viewport.name === 'header-2560x1440' ||
      viewport.name === 'header-1280x800' ||
      viewport.name === 'header-1024x768'
    ) {
      await page.screenshot({ path: testInfo.outputPath(`${viewport.name}.png`) });
    }

    if (viewport.name === 'header-1920x1080') {
      await page.getByTestId('appearance-selector').selectOption('light');
      await page.screenshot({ path: testInfo.outputPath('header-1920x1080-light.png') });
      await page.getByTestId('appearance-selector').selectOption('dark');
      await page.screenshot({ path: testInfo.outputPath('header-1920x1080-dark.png') });
    }
  }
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
  await expect(
    page.getByTestId('inspector-panel').getByText('START REQUESTED', { exact: true }),
  ).toBeVisible();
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
      .getByText('Failure activated: utility-unavailable', { exact: true }),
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
  await expect(alarms).toContainText('Valve position disagreement');
  await expect(timeline).toContainText('Failure activated: valve-false-indication');
  await expect(timeline).toContainText('Alarm Activated');
  await expect(timeline).toContainText('Domain Mechanical State');

  await page.getByRole('button', { name: 'Clear Valve false indication' }).click();
  await expect(stateValue('Indicated')).toHaveText('100% open');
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
  await expect(diagram).toHaveAttribute('data-zoom', '0.86');
  await page.getByRole('button', { name: 'Reset View' }).click();
  await expect(diagram).toHaveAttribute('data-zoom', '1.00');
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
  const motion = page.getByTestId('motion-selector');
  const utilityMain = page.locator('[data-connection-id="utility-main"]');

  await page.getByRole('button', { name: 'Run' }).click();
  await expect(root).toHaveAttribute('data-motion-mode', 'full');
  await expect(utilityMain).toHaveAttribute('data-motion-state', 'active');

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
  const interaction = page.getByTestId('interaction-selector');
  const root = page.locator('html');

  await expect(root).toHaveAttribute('data-interaction-preference', 'auto');
  await expect(root).toHaveAttribute('data-interaction-mode', 'desktop');
  await page.getByRole('button', { name: /select generator a/i }).click();
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');

  await interaction.selectOption('touch');
  await expect(root).toHaveAttribute('data-interaction-preference', 'touch');
  await expect(root).toHaveAttribute('data-interaction-mode', 'touch');
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');
  await page.waitForTimeout(100);
  await page.reload();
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
          statusTop: status?.getBoundingClientRect().top,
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

    expect(controlGeometry).toHaveLength(4);
    for (const property of ['labelTop', 'fieldTop', 'statusTop'] as const) {
      const values = controlGeometry
        .map((control) => control[property])
        .filter((value): value is number => value !== undefined);
      expect(values).toHaveLength(4);
      expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
    }
    const fieldHeights = controlGeometry
      .map((control) => control.fieldHeight)
      .filter((value): value is number => value !== undefined);
    expect(fieldHeights).toHaveLength(4);
    expect(Math.max(...fieldHeights) - Math.min(...fieldHeights)).toBeLessThanOrEqual(1);
    expect(fieldHeights.every((height) => height >= 44)).toBe(true);
    expect(controlGeometry.every((control) => control.swatchInsideField)).toBe(true);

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
      await page.getByTestId('interaction-selector').selectOption('touch');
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

  const generator = page.getByTestId('equipment-symbol-GENERATOR-A');
  for (const theme of [
    { colorway: 'verdant-alloy', appearance: 'dark', name: 'generator-verdant-alloy-dark' },
    { colorway: 'indigo-command', appearance: 'dark', name: 'generator-indigo-command-dark' },
    { colorway: 'polar-crystal', appearance: 'light', name: 'generator-polar-crystal-light' },
  ]) {
    await page.getByTestId('colorway-selector').selectOption(theme.colorway);
    await page.getByTestId('appearance-selector').selectOption(theme.appearance);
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
  }

  await page.getByTestId('interaction-selector').selectOption('touch');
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
        '#colorway-preference, #appearance-preference, #motion-preference, #interaction-preference, .run-controls button',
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
    await expect(page.getByRole('heading', { name: 'Inspection detail' })).toBeVisible();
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
      preferences.put('not-an-appearance', 'phase-3.appearance-preference');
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
  await expect(page.getByTestId('colorway-selector')).toHaveValue('command-gold');
  await expect(page.getByTestId('appearance-selector')).toHaveValue('dark');
  await expect(page.getByTestId('motion-selector')).toHaveValue('full');
  await expect(page.getByTestId('interaction-selector')).toHaveValue('auto');
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Utility A');
});

test('preserves presentation preferences through repeated shared-kernel resets', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Mechanical Studio' }).click();
  await page.getByTestId('colorway-selector').selectOption('indigo-command');
  await page.getByTestId('appearance-selector').selectOption('light');
  await page.getByTestId('motion-selector').selectOption('off');
  await page.getByTestId('interaction-selector').selectOption('touch');

  for (let cycle = 0; cycle < 3; cycle += 1) {
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(page.getByTestId('simulation-time')).toHaveText('00:00:00');
    await expect(page.getByTestId('scenario-state')).toHaveText('Idle');
  }

  await page.reload();
  await expect(page.getByTestId('header-studio')).toHaveText('Mechanical Studio');
  await expect(page.getByTestId('colorway-selector')).toHaveValue('indigo-command');
  await expect(page.getByTestId('appearance-selector')).toHaveValue('light');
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
  await expect(page.getByTestId('colorway-selector')).toBeVisible();
  await expect(page.getByText('Equipment faceplate', { exact: true })).toBeVisible();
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
