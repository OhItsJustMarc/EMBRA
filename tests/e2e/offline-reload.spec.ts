import { expect, test, type Page } from '@playwright/test';

const themePresets = [
  { id: 'matrix-dark', canvas: '#06130d', mode: 'dark' },
  { id: 'equinix-dark', canvas: '#111116', mode: 'dark' },
  { id: 'cobalt-dark', canvas: '#07111f', mode: 'dark' },
  { id: 'reactor-dark', canvas: '#061210', mode: 'dark' },
  { id: 'graphite-dark', canvas: '#0d0f12', mode: 'dark' },
  { id: 'matrix-light', canvas: '#edf8f0', mode: 'light' },
  { id: 'equinix-light', canvas: '#f7f4f5', mode: 'light' },
  { id: 'blueprint-light', canvas: '#edf3fa', mode: 'light' },
  { id: 'cleanroom-light', canvas: '#eef7f5', mode: 'light' },
  { id: 'paper-light', canvas: '#f4f1e8', mode: 'light' },
] as const;

const newThemeIds = [
  'cobalt-dark',
  'reactor-dark',
  'graphite-dark',
  'blueprint-light',
  'cleanroom-light',
  'paper-light',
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

test('serves the current Phase 1 HMI from the Vite production preview', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Electrical Studio schematic' })).toBeVisible();
  await expect(page.getByTestId('theme-selector')).toBeVisible();
  await expect(page.getByText('Equipment faceplate', { exact: true })).toBeVisible();
});

test('offers grouped dark and light theme presets without replacing Follow system', async ({
  page,
}) => {
  await page.goto('/');

  const selector = page.getByTestId('theme-selector');
  await expect(selector).toHaveValue('system');
  await expect(selector.locator('optgroup')).toHaveCount(2);
  await expect(selector.locator('optgroup').nth(0)).toHaveAttribute('label', 'DARK');
  await expect(selector.locator('optgroup').nth(1)).toHaveAttribute('label', 'LIGHT');

  for (const preset of themePresets) {
    await expect(selector.locator(`option[value="${preset.id}"]`)).toHaveCount(1);
  }
});

test('selects all theme presets, applies root attributes, and keeps operational tokens fixed', async ({
  page,
}) => {
  await page.goto('/');
  const selector = page.getByTestId('theme-selector');
  const initialOperationalTokens = await page.evaluate((tokenNames) => {
    const styles = getComputedStyle(document.documentElement);
    return Object.fromEntries(
      tokenNames.map((name) => [name, styles.getPropertyValue(name).trim()]),
    );
  }, operationalTokenNames);

  for (const preset of themePresets) {
    await selector.selectOption(preset.id);
    await expect(page.locator('html')).toHaveAttribute('data-theme', preset.id);
    await expect(page.locator('html')).toHaveAttribute('data-theme-mode', preset.mode);
    await expect(selector).toHaveValue(preset.id);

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
        canvas: rootStyles.getPropertyValue('--canvas').trim(),
        operationalTokens: Object.fromEntries(
          tokenNames.map((name) => [name, rootStyles.getPropertyValue(name).trim()]),
        ),
        header: getComputedStyle(document.querySelector<HTMLElement>('.hmi-header')!)
          .backgroundColor,
        navigation: getComputedStyle(document.querySelector<HTMLElement>('.studio-navigation')!)
          .backgroundColor,
        inspector: getComputedStyle(document.querySelector<HTMLElement>('.equipment-faceplate')!)
          .backgroundColor,
        selector: getComputedStyle(document.querySelector<HTMLSelectElement>('#theme-preference')!)
          .backgroundColor,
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

    expect(themeState.canvas).toBe(preset.canvas);
    expect(themeState.operationalTokens).toEqual(initialOperationalTokens);
    expect(themeState.header).toBe(themeState.surfaceOne);
    expect(themeState.navigation).toBe(themeState.surfaceOne);
    expect(themeState.inspector).toBe(themeState.surfaceOne);
    expect(themeState.selector).toBe(themeState.surfaceThree);
    expect(themeState.controls).toBe(themeState.surfaceThree);
    expect(themeState.viewport).toBe(themeState.diagramBackground);
    expect(themeState.canvasFill).toBe(themeState.diagramBackground);
  }
});

test('persists a selected preset and supports keyboard and Follow system selection', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');

  const selector = page.getByTestId('theme-selector');
  await selector.focus();
  await page.keyboard.press('End');
  await expect(selector).toHaveValue('paper-light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper-light');

  await page.waitForTimeout(100);
  await page.reload();
  await expect(selector).toHaveValue('paper-light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper-light');

  await selector.selectOption('system');
  await expect(page.locator('html')).toHaveAttribute('data-theme-preference', 'system');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'matrix-light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'matrix-dark');
});

test('captures both studios for every newly added theme without label overflow', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  const selector = page.getByTestId('theme-selector');

  for (const themeId of newThemeIds) {
    await selector.selectOption(themeId);
    await expect(page.locator('html')).toHaveAttribute('data-theme', themeId);
    await expectLongLabelsWithinNodeBoundaries(page);
    await expect(
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).resolves.toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${themeId}-electrical.png`) });

    await page.getByRole('button', { name: 'Mechanical Studio' }).click();
    await expectLongLabelsWithinNodeBoundaries(page);
    await page.screenshot({ path: testInfo.outputPath(`${themeId}-mechanical.png`) });

    await page.getByRole('button', { name: 'Electrical Studio' }).click();
  }
});

test('updates the compact faceplate when mocked equipment is selected', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: /select generator a/i }).click();
  const faceplate = page.getByTestId('inspector-panel');
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Generator A');
  await expect(faceplate.getByText('Automatic standby')).toBeVisible();
  await expect(faceplate.getByText('Permissives')).toBeVisible();
  await expect(faceplate.getByText('Commands unavailable')).toBeVisible();
});

test('collapses and expands the equipment inspector without losing the selected device', async ({
  page,
}) => {
  await page.goto('/');

  const inspector = page.getByTestId('inspector-panel');
  await page.getByRole('button', { name: 'Collapse equipment inspector' }).click();
  await expect(inspector).toHaveAttribute('data-collapsed', 'true');
  await expect(page.getByRole('button', { name: 'Expand equipment inspector' })).toBeVisible();

  await page.getByRole('button', { name: 'Expand equipment inspector' }).click();
  await expect(inspector).toHaveAttribute('data-collapsed', 'false');
  await expect(page.getByTestId('inspector-equipment-name')).toHaveText('Utility A');
});

test('renders alarm, timeline, and failure-injection panels', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Active alarms' })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Active alarms' })
      .getByText('Training workspace uses mocked state', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Event timeline' })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Event timeline' })
      .getByText('Training session opened', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Failure injection' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Utility loss' })).toBeDisabled();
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

test('keeps the HMI usable without page-level horizontal overflow at supported viewports', async ({
  page,
}) => {
  for (const viewport of [
    { width: 1920, height: 1080 },
    { width: 1366, height: 768 },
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
  await expect(page.getByTestId('theme-selector')).toBeVisible();
  await expect(page.getByText('Equipment faceplate', { exact: true })).toBeVisible();
  await page.waitForFunction(
    async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated',
  );
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByTestId('header-studio')).toHaveText('Electrical Studio');
  await expect(page.getByText(/read-only mocked state/i)).toBeVisible();
});
