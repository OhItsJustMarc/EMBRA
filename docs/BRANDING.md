# EMMA Branding Assets

## Runtime assets

The application serves the following transparent PNG assets from
`public/assets/brand/`:

| Asset family      | Light                       | Dark                       | Dimensions            |
| ----------------- | --------------------------- | -------------------------- | --------------------- |
| Horizontal lockup | `emma-horizontal-light.png` | `emma-horizontal-dark.png` | 830 x 405 / 830 x 400 |
| Header wordmark   | `emma-wordmark-light.png`   | `emma-wordmark-dark.png`   | 510 x 112             |
| Portrait icon     | `emma-icon-light.png`       | `emma-icon-dark.png`       | 300 x 360             |
| Compact badge     | `emma-badge-light.png`      | `emma-badge-dark.png`      | 315 x 330             |

They are generated from the supplied source board at
`project-input/branding/emma-branding-source.png`. The source board is build
input only and is never served or referenced by the runtime UI.

## Generation

Run `python scripts/generate_brand_assets.py` in an environment with Pillow
available. The build-only script uses bounded source crops, an appearance-aware
soft alpha matte, and explicit alpha erasures for presentation-board labels and
dividers. It writes 8-bit RGBA PNGs with transparent safety padding; no image
processing package is loaded by the browser application.

Validate the exported PNG structure with `npm.cmd run test:assets`.

## Runtime behavior

`EmmaBrand` is the sole application component for these assets. It selects
light or dark files from the resolved appearance, independently of the neutral
colorway. The operational header uses the wordmark above 1740 CSS pixels and
the portrait icon at narrower supported desktop/tablet widths. The assets are
non-interactive, use intrinsic dimensions, and preserve their aspect ratio with
`object-fit: contain`.

The current Phase 3 application has no splash, About, or application
information panel. The horizontal lockups and badges are retained as validated
production assets for a future already-approved branding surface; no additional
workflow was added for them.
