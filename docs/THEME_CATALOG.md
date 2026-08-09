# Theme Catalog

The offline HMI has one theme preference boundary. It stores a colorway and an
appearance preference through the Phase 0 IndexedDB preference adapter.

## Production colorways

1. Verdant Alloy
2. Command Gold
3. Emerald Signal
4. Polar Crystal
5. Tungsten Gold
6. Azure Lab
7. Arc Violet
8. Crimson Steel
9. Neon Pulse
10. Indigo Command

Each colorway supports Light, Dark, and System appearance. System retains the
selected colorway and uses the browser color-scheme preference only to resolve
Light or Dark. New installations start with Command Gold Dark.

The document root exposes `data-theme-family`, `data-appearance-preference`,
and `data-resolved-appearance`; CSS uses those attributes and semantic custom
properties rather than per-component palettes.

Operational state tokens are not colorway accents. Alarm, warning, manual,
bad-quality, unavailable, selected, energized, electrical-motion, and
confirmed-flow meanings stay fixed across every colorway.

Retired combined theme preferences are migrated once to the Command Gold
colorway while preserving their light, dark, or system intent. The obsolete
preference is then removed.
