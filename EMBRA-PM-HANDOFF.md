# EMBRA — Project Manager Handoff

Single source of truth for anyone (or anything) managing EMBRA. Everything below is either a
locked decision, a verified fact about the codebase, or an explicitly open question.

Last consolidated from a brand + UI/UX + marketing working session. Where a claim came from
reading the repository directly, it says so.

---

## 0. How to load this into ChatGPT

**Recommended — ChatGPT Projects.** Create a Project called EMBRA. Upload _this file only_ as a
project file, and paste §1 into the Project's custom instructions. Then start every thread inside
that Project. ChatGPT will carry the instructions on every message and can retrieve from this file
on demand.

**Why one file.** Uploading twenty documents makes retrieval worse, not better — the model
retrieves fragments and loses the connections between them. One structured file that it can search
by heading beats a folder of overlapping sources.

**What not to upload.** Skip the posters, banners, PNGs and HTML. ChatGPT cannot use them as
source material and they crowd retrieval. Every _decision_ they encode is written out in text
below; the files themselves are listed in §8 as an inventory only.

**Keeping it current.** Update this file rather than adding new ones, and re-upload to replace.
If it ever conflicts with something older, this file wins.

---

## 1. Project instruction block — paste into ChatGPT

> You are the project manager for EMBRA, an offline critical-facilities training platform.
> The attached PM handoff is the authoritative source for product state, brand and constraints.
>
> **Hard rules — do not violate these:**
>
> 1. **Never describe a roadmap capability as shipping.** Only MVP 0.1 exists. Everything from
>    0.2 onward is planned. If you are unsure whether something exists, say so and ask.
> 2. **Never claim EMBRA replaces professional engineering software** — short-circuit, arc-flash,
>    coordination, power-flow, hydraulic, refrigerant, CFD, manufacturer-certified simulation,
>    or design/commissioning tools. It is an operational training platform.
> 3. **EMBRA is a name, not an acronym.** It does not stand for anything. Never expand it.
>    It derives from _ember_. The old name was EMMA; that is retired.
> 4. **You do not edit the git repository.** All code and docs changes are made by Codex.
>    You may read, reference, plan and write task specifications for Codex to execute.
> 5. **Brand colour never appears on the one-line canvas.** Status colours are reserved.
>
> **Tone:** technically credible, engineering-focused, ambitious but not hype-driven, accessible
> to technical and non-technical stakeholders. Precise about limits.
>
> **Your job:** maintain the roadmap, break phases into gate-checked tasks, write Codex task
> specifications, track open decisions, and flag when a request conflicts with the rules above.

---

## 2. Product — what EMBRA is

An offline-capable training platform for the electrical and mechanical systems behind critical
facilities: data centers, hospitals, anywhere continuity is the product.

**Vision:** _Build your data center. Validate it. Operate it. Break it. Diagnose it. Recover it._

**The premise it exists to solve:** critical facilities are built so they never go down, which
means there is nowhere to learn what happens when one does. You cannot rehearse a failed utility
transfer on a live plant. The substitute — a binder, a classroom, and a first real outage at 3 a.m.
— is exposure, not training.

**Positioning ladder:**

| Release | Scope                                      |
| ------- | ------------------------------------------ |
| 0.1     | Core Simulator Foundation — **COMPLETE**   |
| 0.2     | Reference Facility Expansion — **CURRENT** |
| 0.3     | Scenario Library                           |
| 0.4     | Procedures & Guided Operations             |
| 0.5     | Assessment & Learner Performance           |
| 0.6     | Data Hall & Thermal Operations             |
| 0.7     | Advanced Failures & Automation             |
| 0.8     | Training Content & Instructor Tools        |
| 0.9     | 1.0 Release Candidate                      |
| 1.0     | Public EMBRA 1.0                           |

MVP 0.2 expands one built-in reference facility. It does not authorize topology builders,
custom-facility authoring, or custom-definition import/export; those are deferred to EMBRA 2.0+.

**Target users:** aspiring critical-facilities professionals, data center technicians,
critical-facilities engineers, operations teams, trainers and instructors, and organisations
building internal training programmes.

---

## 3. Brand — locked

| Element          | Decision                                                                   |
| ---------------- | -------------------------------------------------------------------------- |
| Name             | **EMBRA**. Not an acronym. From _ember_ — the live point left in the dark. |
| Product line     | **Critical Facilities Lab**, set beneath EMBRA, never instead of it.       |
| Slogan           | **Trained under load.**                                                    |
| Support line     | _Train without risk. Operate without guesswork._                           |
| Structure colour | `#FFC233` Command Gold                                                     |
| Break colour     | `#3D6DFF`                                                                  |
| Ground           | `#070C13`                                                                  |
| Appearance       | Dark only. No light theme exists or is planned.                            |

**The mark.** A broken E: spine and three arms cut from solid rectangles, with the middle arm
genuinely parted and a live point standing in the break. Structure carries the colorway; the break
carries live system state. Two cuts exist — primary at ≥32 px, a redrawn heavier cut at ≤31 px,
because the primary's 3.5-unit gaps fall under a pixel at favicon size and the arm fuses solid.

**Rules that must not drift:**

- Never close the break. It is the entire idea.
- The structure never takes a status colour. The break never keeps brand colour during an alarm.
- The support line's two clauses stay parallel: `without risk` / `without guesswork`.
- When rendered together, "Train without risk." takes `#6E8296` and "Operate without guesswork."
  takes `#EEF4FA` — the sentence steps from simulator to live plant.
- The lockup is mark + EMBRA + slogan. Nothing else, ever. Other lines are page copy.

---

## 4. Current state — MVP 0.1 (verified against the repository)

**Stack.** React 19 + Vite + TypeScript. Plain CSS, single stylesheet. Offline PWA with `idb` for
persistence. Vitest, Playwright, and Python test suites. Portable Windows distribution.

**Repository release baseline:** `critical-facilities-lab`, tag `v0.1.0` at commit `dde7dfa`.
MVP 0.2 planning is prepared on `mvp-0.2-reference-facility`; no 0.2 runtime behavior exists yet.

**Source layout:** `src/app` (shell, components, theme), `src/electrical`, `src/mechanical`,
`src/simulation` (kernel), `src/scenario`, `src/platform/persistence`.

**Working capability:**

- Deterministic shared simulation kernel across both domains
- Electrical Studio and Mechanical Studio
- Integrated electrical→mechanical scenario
- Breaker, generator, UPS, pump, valve, chiller and CRAH behaviour
- Automation and controllers, permissives and interlocks
- Failure injection; alarm and event management
- Replay and checksum determinism
- Run / pause / step / speed controls; equipment faceplates
- Responsive SCADA-style HMI, desktop and tablet layouts
- Ten selectable colorways, dark-only by design
- Offline operation, local persistence, portable Windows build
- Automated regression, offline, accessibility, packaging and browser tests

**What it proves:** an electrical failure propagates through emergency power recovery into
mechanical recovery inside one deterministic environment.

**Architectural constraints (ADRs) carried forward:**

- **ADR 0001** — browser-only offline runtime. No required backend, cloud, telemetry or account.
- **ADR 0002** — persistence behind IndexedDB adapters, versioned and validated.
- **ADR 0003** — simulation logic lives outside React, in the headless kernel.
- **ADR 0004** — local Python server binds `127.0.0.1` only, no domain routes.

---

## 5. MVP 0.2 freeze findings — open and actionable

The frozen planned authority is `project-input/mvp-0.2/`; MVP 0.2 remains planned until its own
release gate. The source classification is recorded in `docs/MVP_0_2_SPEC_FREEZE_AUDIT.md`.

1. **UPS authority blocker.** `content/facilities/mvp01-facility.json` retains
   `UPS-A.ratingKw: 1000`, while `src/electrical/definitions.ts` and released electrical tests
   use 750 kW. The frozen 0.2 value is 750 kW per UPS. 0.2A must designate one definition
   authority and reconcile the stale JSON before executable expanded definitions are accepted.
2. **Duplicated-value blocker.** JSON, TypeScript definitions, tests, presentation adapters, and
   historical documents duplicate engineering values. 0.2A must derive projections from one fixed
   definition authority rather than replicate values.
3. **Historical single-train scope.** MVP 0.1's one-train, 45 L/s, 900 kW chiller / 800 kW CRAH,
   and 300 kW mechanical references remain historical. The planned A/B common-loop facility
   supersedes them only for new 0.2 work.
4. **UPS mode mapping.** MVP 0.1 UPS state names are historical behavior, not aliases for the
   planned double-conversion, requested/forced bypass, and output-unavailable modes. Mapping is
   0.2B work.

### Historical UI review notes

The following retained notes predate accepted UI remediation. They are historical review evidence,
not a current release blocker or a 0.2 architecture requirement.

Found by reading `src/app/styles.css` and measuring colour distances in CIELAB. These are
**not** style opinions; each is a measured defect in a safety-relevant display. All four are token
changes, no component refactor.

### Priority 1 — status palette

| Finding                                                                       | Measured | Fix                                                            |
| ----------------------------------------------------------------------------- | -------- | -------------------------------------------------------------- |
| `--state-normal` and `--state-de-energized` are the same hex `#89969c`        | 0.0 ΔE   | Split — proposed `#C6D2DE` / `#6E8296`, 30.7 ΔE                |
| `energized` vs `de-energized` — the most consequential distinction in the app | 21.1 ΔE  | Proposed `#3FE08F` vs `#6E8296` = 74.9 ΔE                      |
| `alarm` vs `trip`                                                             | 8.5 ΔE   | Same red, separate by **form** — open-breaker glyph            |
| `normal` vs `unavailable`                                                     | 5.7 ΔE   | Separate by **form** — 45° hatch + 55% opacity                 |
| `energized` vs `running`                                                      | 16.2 ΔE  | Running becomes cyan `#25C2D6` (different domains, lower risk) |

**Why two states should stop using colour entirely:** giving `unavailable` its own grey pushed it
to 2.09:1 contrast — unreadable. Three near-synonyms and two reds are more distinctions than hue
can carry on one canvas. Hatching and glyphs are standard one-line conventions.

### Priority 1 — colorway zoning

All ten colorways override `--diagram-background`, `--diagram-line`, `--diagram-bus` and
`--grid-line`. The schematic's own conductors change colour with the theme, so the operator's
reference for "de-energized conductor" shifts underneath them. **Confine colorways to chrome.**

Credit where due: no colorway overrides a `--state-*` token. That protection is already correct.

### Priority 2 — accent collisions

Seven of ten colorway accents collide with a status colour; three more are tight. The default,
Command Gold `#d5ae55`, is **7.4 ΔE from warning `#d4a049`** — effectively the same colour.

Root cause is a budget problem: eight status colours leave only 210° of the hue wheel free.
Moving `manual` and `bad-data` to badges (both are annunciator events, not continuous conditions)
returns 40° and opens a clean 210–340° band.

### Priority 2 — chrome wearing semantic colour

- Simulation pill is **green while paused** — green means energized six inches below.
- Alarm counter is **amber at "0 ACTIVE"** — trains operators to discount amber.
- Canvas selection ring uses `--state-selected` cyan; selection is an affordance, not a state.

### Priority 3 — debt

- 168 lines of unreachable light-mode CSS. Ten `[data-resolved-appearance='light']` blocks exist,
  but `AppearancePreference` is the literal type `'dark'` and `resolveTheme` always returns dark.
- One 3,328-line stylesheet holding tokens, colorways and component rules together.
- `content/facilities/mvp01-facility.json` lists `UPS-A` at `ratingKw: 1000`, but
  `electricalEngineering.upsCapacityKw` is `750`. Every other paired value matches — evidence the
  JSON is kept in sync by convention, not read as authoritative.

---

## 6. Open decisions — product/engineering owner

### Current freeze decisions

1. **0.2A definition authority:** select the one source that owns frozen 0.2 equipment, ratings,
   connectivity, and baseline state before implementation begins.
2. **Legacy asset compatibility:** retained lowercase `emma-*.png` files, their generator, and
   the branding source input exist only because package and asset regression tests assert them.
   They are not current-facing product branding and require a separately scoped compatibility
   decision.

### Historical product questions

1. **Thermal fidelity (0.8).** Bounded deterministic approximation, or closer to real physics?
   The former fits the architecture; the latter probably does not.
2. **Classroom mode (0.9).** Same-machine read-only instructor view, or true multi-device?
   Multi-device reopens ADR 0004 and possibly 0001, and needs a new ADR before any code.
3. **LMS sync.** The only item that genuinely requires a backend and an account. If in scope,
   it must be an optional add-on the product never requires.
4. **Repository naming cleanup.** Lowercase `emma-*.png` asset filenames, the `EmmaBrand`
   component, and `project-input/branding/emma-branding-source.png` still carry the old name.
   Renaming touches nine PNGs, a generator script, an asset test, a component and its imports.
   Not started. Docs prose has already been renamed (see §7).

---

## 7. Working rules

**Repository edits go through Codex.** Claude and ChatGPT read, reference and plan; Codex writes.

**Current post-release state:** `v0.1.0` at `dde7dfa` is the released baseline. MVP 0.2 is
planned. EMBRA is a product name, not an acronym; current-facing prose must not expand it.
`project-input/mvp-0.2/` is the frozen planning authority. The next approved implementation gate
after its task-file transition is 0.2A — Electrical Architecture Expansion only.

### Historical rename notes

**Historical repository state at handoff (superseded):** an EMMA→EMBRA rename was applied to docs prose — 9
occurrences across `docs/BRANDING.md`, `docs/PHASE_3_ELECTRICAL_STUDIO_LOGIC.md`,
`docs/PORTABLE_DISTRIBUTION.md` and `docs/RELEASE_CANDIDATE_CHECKLIST.md`. Those changes are
**unstaged**, mixed with other uncommitted work on `phase6-uiux-claude-adoption`. Asset filenames
and the `EmmaBrand` component were deliberately left alone.

**Historical corrective item (resolved in the release baseline):** `docs/RELEASE_CANDIDATE_CHECKLIST.md` line 3 still reads "EMBRA is the
**Electrical & Mechanical Mastery Application**". The expansion has been dropped as a decision —
that sentence needs replacing with "EMBRA is a training platform for critical facilities."

**Marketing tense rule.** Every capability is tagged `[NOW]`, `[PLANNED · 0.x]`, `[1.0 VISION]`
or `[NOT IN SCOPE]`. Planned capabilities are also written in future tense so the claim survives
the tags being stripped.

**Zoning rule (applies to code and to any UI mockup).** The one-line canvas may reference status
tokens only. Brand accents belong to chrome: nav, toolbars, buttons, focus rings. Canvas selection
uses a neutral, never an accent.

**Acceptance test for the zoning rule:** screenshot the canvas in two different colorways with a
node selected and diff them. They must be pixel-identical.

---

## 8. Asset inventory

Produced in the working session. Listed for reference — do not upload these to ChatGPT.

| Group     | Contents                                                                                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Mark      | 2 cuts × 8 colorways, 5 live states, on-light variants, app tiles 512/192/180, maskable, favicons, `SPEC.md` with full geometry                                                |
| Theme     | `embra-theme.css`, `embra-theme.ts`, `AGENTS.md`, Figma variables JSON (colorways as modes), Codex task prompt                                                                 |
| Brand     | `BRAND.md` (canonical), brand definition page                                                                                                                                  |
| Banners   | 2560×800, 1920×1080, 1200×630, 1080×1080 + source                                                                                                                              |
| Website   | Single-file landing page with favicons and OG tags wired                                                                                                                       |
| Posters   | 12 concepts at A2 150 dpi, 6 digital ad units, roadmap infographic, explainer poster                                                                                           |
| Marketing | 12-piece kit (vision, homepage, roadmap page, 1.0 page, differentiators, audiences, 30-sec and 2-min pitches, deck copy, LinkedIn post, FAQ) + standalone 32-question FAQ page |
| Review    | UI/UX findings with interactive before/after                                                                                                                                   |

**Placeholder to replace before anything ships:** `embra.io` appears throughout as the URL, and
`hello@embra.io` as the contact. Neither is real.

---

## 9. Suggested first tasks for the PM

1. **Write the Codex task spec for the status palette fix.** Highest consequence, lowest risk,
   roughly a dozen token changes. Include the pixel-diff acceptance test.
2. **Decide the three open items in §6** — they gate 0.8, 0.9 and the architecture.
3. **Sequence 0.2.** It is the foundation for 0.3–0.5 and the highest-leverage next phase; the
   gate should be a second, structurally different facility running with no source change.
4. **Close the naming cleanup** as a single scoped Codex task rather than letting it drift.
5. **Replace the placeholder domain and contact** before any marketing asset is published.
