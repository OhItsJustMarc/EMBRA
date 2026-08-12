# Theme Catalog

The offline HMI has one dark-only theme preference boundary. It stores the selected
colorway through the Phase 0 IndexedDB preference adapter and safely resolves retired
appearance values to dark.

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

Each colorway is dark-only. New installations start with Command Gold. Persisted
Light or System values are retained only long enough to migrate safely to dark; they
never cause a light rendering.

The document root exposes `data-theme-family`, `data-appearance-preference`,
and `data-resolved-appearance`; CSS uses those attributes and semantic custom
properties rather than per-component palettes.

Operational state tokens are not colorway accents. Alarm, warning, manual,
bad-quality, unavailable, selected, energized, electrical-motion, and
confirmed-flow meanings stay fixed across every colorway.

Retired combined theme preferences are migrated once to the Command Gold colorway.
The obsolete preference is then removed.
