# Codex task — replace the EMMA brand assets with the EMBRA inline mark

## Why

The current `EmmaBrand` component loads PNGs from `/assets/brand/emma-*.png`. That approach
cannot support the new mark, because the mark's break element carries live system state and
must be recolourable at runtime. As raster it would need one file per state per colorway —
8 colorways × 6 states = 48 images, none of which respond to a theme change.

The replacement renders inline SVG. No network request, nothing extra in the service worker
cache, crisp at every size, and it follows the active colorway through CSS custom properties.

## Do

1. Add `src/app/components/EmbraMark.tsx` (provided). It exports `EmbraMark` and `EmbraLockup`.

2. Replace every usage of `EmmaBrand` with `EmbraMark` or `EmbraLockup`:
   - header / title bar → `<EmbraLockup size={28} />`
   - compact or icon-only placements → `<EmbraMark size={24} />`
   - splash → `<EmbraLockup size={96} showSlogan />`

3. Delete `src/app/components/EmmaBrand.tsx` and its imports once nothing references it.

4. Update `tests/unit/App.test.tsx` and any test using `data-testid="emma-brand"`.
   The new components do not emit that testid — add `data-testid="embra-mark"` if a hook
   is needed, or assert on the accessible name "EMBRA".

5. Leave `public/assets/brand/emma-*.png`, `scripts/generate_brand_assets.py`,
   `tests/assets/test_brand_assets.py` and `project-input/branding/` **in place for now**.
   Removing them is a separate task — the asset test currently gates the release checklist
   and will fail if the files disappear without the test being updated in the same change.

6. Replace the favicon and PWA icons from the EMBRA production asset set:
   `favicon.ico`, `favicon-32.png`, `apple-touch-icon-180.png`,
   `embra-tile-192.png`, `embra-tile-512.png`, `embra-maskable-512.png`.
   Update `index.html` link tags and the web manifest icons array.

## Constraints

- The structure element never takes a status colour. The break never keeps brand colour
  during an alarm. Both rules are already encoded in the component's `STATE_COLORS` map —
  do not add per-call colour overrides that could bypass them.
- Do not close or trim the break. The 24-unit break against a 17-unit arm overhangs on
  purpose; flush is wrong.
- The component reads `--brand-structure` and `--brand-terminal`. If those tokens do not
  exist yet in the stylesheet, add them to `:root` and to each colorway block, structure
  only — do **not** put status colours inside a colorway block.

## Gate

- The mark renders in the header at the current colorway's accent with no console errors.
- Switching colorway changes the mark's structure colour and nothing else.
- Passing `state="alarm"` turns the break red and desaturates the structure.
- At `size={16}` the small cut renders and the break is still visibly open.
- `npm run test` and `npm run test:e2e` pass, including the offline reload spec.
