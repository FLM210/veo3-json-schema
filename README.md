# veo3-json-schema

> **Disclaimer:** Independent community open-source toolkit maintained by rxopy.online — not affiliated with, sponsored by, or endorsed by Google LLC, Google DeepMind, or Google Veo.

A **zero-dependency** JSON Schema Draft-07 specification, TypeScript type library, Node.js and Python CLI validators, and **25 schema-validated, production-ready JSON prompt presets** designed for structured Veo 3.1 video prompt engineering and CI/CD validation.

## Quick Try

Want to assemble, tweak, and copy valid Veo 3.1 JSON prompts visually without setting up a local toolchain? Try the free browser-local builder (zero login, runs 100% locally in your browser):
[Free Veo 3.1 JSON Prompt Builder](https://video.rxopy.online/tools/veo-3-1-json-prompt-generator/)

---

## Why Structured JSON Prompts?

Free-form text prompts drift quickly across teammates, automated pipelines, and batch experiments. Storing prompts as validated JSON gives teams:

- **Deterministic cinematography grammar** — explicit `camera.movement`, `shot_size`, `angle`, and `lens_mm` values instead of ambiguous adjectives.
- **Synchronized audio direction** — dedicated fields for `dialogue`, `sfx`, `ambience`, and `music` so sound design is never an afterthought.
- **Git-friendly diffs & CI validation** — lint prompt libraries automatically in pull requests using either Node.js (`>=18`) or Python (`>=3.10`) with **zero external packages**.
- **Strict aspect ratio & duration guardrails** — catches unsupported `aspect_ratio` (`16:9` / `9:16`) or `duration_seconds` (`4` / `6` / `8`) typos before hitting downstream generation scripts.

> **Transparency Note:** Every preset in `presets/` is a **schema-validated production-ready JSON prompt preset** verified by both the Node.js and Python validators against `schema/veo3-prompt.schema.json`. These files are structured prompt blueprints for engineering workflows and do not claim pre-rendered output verification on Vertex AI APIs.

---

## Quick Start

### Clone the Repository

```bash
git clone https://github.com/FLM210/veo3-json-schema.git
cd veo3-json-schema
```

No `npm install` or `pip install` is required — both validators rely strictly on standard runtime APIs.

### Node.js CLI Validator (`bin/veo3-validate.mjs`)

```bash
# Validate all 25 presets in strict mode
node bin/veo3-validate.mjs --strict presets

# Validate a single prompt file
node bin/veo3-validate.mjs presets/saas-product-demo/01-analytics-dashboard-reveal.json

# Output machine-readable JSON for CI pipelines
node bin/veo3-validate.mjs --strict --json presets

# List discovered prompt presets with metadata
node bin/veo3-validate.mjs --list presets
```

### Python 3 CLI Validator (`python/veo3_validate.py`)

```bash
# Validate all 25 presets in strict mode
python3 python/veo3_validate.py --strict presets

# Validate a single file with JSON output
python3 python/veo3_validate.py --json presets/cinematic-broll/01-rainy-neon-alley-reflections.json

# List discovered prompt presets
python3 python/veo3_validate.py --list presets
```

### CLI Flags & Exit Codes

| Flag | Description |
| :--- | :--- |
| `--strict` | Rejects unknown properties at every object depth and whitespace-only strings. |
| `--json` | Emits a structured JSON validation report (or JSON preset inventory with `--list`). |
| `--list` | Lists discovered `.json` prompt files along with category, aspect ratio, duration, and title. |
| `--schema <path>` | Validates against a custom Draft-07 schema file instead of `schema/veo3-prompt.schema.json`. |
| `-h`, `--help` | Prints usage information and exits `0`. |
| `-v`, `--version` | Prints CLI version (`1.0.0`) and exits `0`. |

- **Exit code `0`**: All validated files passed (or `--list` / `--help` / `--version` succeeded).
- **Exit code `1`**: One or more schema errors, invalid JSON syntax, unknown flags, or missing paths.

---

## Schema Reference

Schema `$id`:

```text
https://raw.githubusercontent.com/FLM210/veo3-json-schema/main/schema/veo3-prompt.schema.json
```

### Top-Level Fields

| Field | Type | Required | Constraints / Notes |
| :--- | :--- | :---: | :--- |
| `version` | `string` | Yes | Semver-like version string matching `^[0-9]+\.[0-9]+(\.[0-9]+)?$` (e.g. `"1.0"`). |
| `title` | `string` | Yes | 4–120 characters. |
| `category` | `string` | Yes | Enum: `saas-product-demo`, `ecommerce-commercial`, `cinematic-broll`, `talking-head-ugc`, `social-vertical-9x16`. |
| `aspect_ratio` | `string` | Yes | Enum: `"16:9"`, `"9:16"`. |
| `duration_seconds` | `integer` | Yes | Enum: `4`, `6`, `8`. |
| `subject` | `string` | Yes | 15–800 characters describing primary subject, materials, wardrobe, or product. |
| `action` | `string` | Yes | 15–800 characters describing chronological motion and transitions. |
| `environment` | `string` | Yes | 15–800 characters describing setting, props, and atmosphere. |
| `camera` | `object` | Yes | Structured cinematography object (see below). |
| `lighting` | `string` | Yes | 10–600 characters describing key light, color temp, shadows, and reflections. |
| `color_palette` | `string[]` | Yes | 2–8 unique color descriptions (3–60 chars each). |
| `style` | `string` | Yes | 10–600 characters describing visual aesthetic, texture, and pacing. |
| `audio` | `object` | Yes | Structured sound-design object (see below). |
| `negative_constraints` | `string[]` | Yes | 1–15 unique exclusions (3–120 chars each). |
| `notes` | `string` | No | 5–1000 characters of production notes or adaptation guidance. |
| `tags` | `string[]` | No | 1–10 unique lowercase hyphenated tags (`^[a-z0-9-]+$`). |

### Nested `camera` Object

| Field | Type | Required | Allowed Values / Range |
| :--- | :--- | :---: | :--- |
| `movement` | `string` | Yes | `static`, `slow-push-in`, `slow-pull-out`, `dolly-in`, `dolly-out`, `tracking-left`, `tracking-right`, `orbit-left`, `orbit-right`, `pan-left`, `pan-right`, `tilt-up`, `tilt-down`, `handheld-subtle`, `handheld-energetic`, `crane-up`, `crane-down`, `macro-glide`, `aerial-glide` |
| `shot_size` | `string` | Yes | `extreme-close-up`, `close-up`, `medium-close-up`, `medium`, `medium-wide`, `wide`, `extreme-wide`, `overhead-flatlay`, `insert-macro` |
| `angle` | `string` | Yes | `eye-level`, `low-angle`, `high-angle`, `overhead`, `dutch-angle`, `over-the-shoulder`, `three-quarter`, `pov` |
| `lens_mm` | `integer` | Yes | `14` to `200` (35mm equivalent focal length). |
| `depth_of_field` | `string` | No | `shallow`, `medium`, `deep` |
| `stabilization` | `string` | No | `locked-tripod`, `gimbal-smooth`, `slider-motorized`, `natural-handheld`, `drone-stabilized` |

### Nested `audio` Object

| Field | Type | Required | Constraints / Notes |
| :--- | :--- | :---: | :--- |
| `dialogue` | `string` | Yes | Spoken line with delivery cues, or `""` when there is no speech (max 600 chars). |
| `sfx` | `string[]` | Yes | 1–10 unique sound effects / foley cues timed to motion. |
| `ambience` | `string` | Yes | 5–300 characters describing environmental bed / room tone. |
| `music` | `string` | Yes | 4–300 characters describing score instrumentation, or `"none"`. |

---

## 25 Schema-Validated Presets Index

All 25 presets are 100% original, brand-neutral, IP-free, and schema-validated in `--strict` mode.

| # | Category | Preset File | Ratio | Duration | Camera Setup |
| :-: | :--- | :--- | :-: | :-: | :--- |
| 1 | `saas-product-demo` | `presets/saas-product-demo/01-analytics-dashboard-reveal.json` | 16:9 | 6s | `slow-push-in`, `medium-close-up`, 50mm |
| 2 | `saas-product-demo` | `presets/saas-product-demo/02-collaborative-code-editor-flow.json` | 16:9 | 8s | `tracking-right`, `medium`, 35mm |
| 3 | `saas-product-demo` | `presets/saas-product-demo/03-mobile-fintech-onboarding.json` | 9:16 | 6s | `handheld-subtle`, `close-up`, 40mm |
| 4 | `saas-product-demo` | `presets/saas-product-demo/04-workflow-automation-node-canvas.json` | 16:9 | 8s | `dolly-in`, `medium-wide`, 65mm |
| 5 | `saas-product-demo` | `presets/saas-product-demo/05-team-workspace-dark-mode-launch.json` | 16:9 | 4s | `slow-pull-out`, `medium`, 85mm |
| 6 | `ecommerce-commercial` | `presets/ecommerce-commercial/01-ceramic-espresso-pour-macro.json` | 16:9 | 6s | `macro-glide`, `insert-macro`, 100mm |
| 7 | `ecommerce-commercial` | `presets/ecommerce-commercial/02-minimalist-skincare-serum-dropper.json` | 16:9 | 6s | `slow-push-in`, `extreme-close-up`, 90mm |
| 8 | `ecommerce-commercial` | `presets/ecommerce-commercial/03-wireless-headphones-studio-orbit.json` | 16:9 | 8s | `orbit-right`, `medium-close-up`, 75mm |
| 9 | `ecommerce-commercial` | `presets/ecommerce-commercial/04-running-shoe-rain-splash-hero.json` | 16:9 | 4s | `tracking-left`, `close-up`, 50mm |
| 10 | `ecommerce-commercial` | `presets/ecommerce-commercial/05-mechanical-keyboard-studio-unboxing.json` | 16:9 | 8s | `slow-push-in`, `overhead-flatlay`, 35mm |
| 11 | `cinematic-broll` | `presets/cinematic-broll/01-rainy-neon-alley-reflections.json` | 16:9 | 8s | `dolly-in`, `wide`, 35mm |
| 12 | `cinematic-broll` | `presets/cinematic-broll/02-alpine-sunrise-ridge-aerial-glide.json` | 16:9 | 8s | `aerial-glide`, `extreme-wide`, 24mm |
| 13 | `cinematic-broll` | `presets/cinematic-broll/03-artisan-sourdough-bakery-morning-steam.json` | 16:9 | 6s | `slow-push-in`, `close-up`, 65mm |
| 14 | `cinematic-broll` | `presets/cinematic-broll/04-coastal-lighthouse-storm-waves.json` | 16:9 | 6s | `pan-right`, `wide`, 50mm |
| 15 | `cinematic-broll` | `presets/cinematic-broll/05-vintage-watchmaker-workbench-macro.json` | 16:9 | 8s | `macro-glide`, `insert-macro`, 105mm |
| 16 | `talking-head-ugc` | `presets/talking-head-ugc/01-founder-home-office-product-pitch.json` | 16:9 | 8s | `slow-push-in`, `medium-close-up`, 50mm |
| 17 | `talking-head-ugc` | `presets/talking-head-ugc/02-cafe-window-freelancer-tip.json` | 9:16 | 6s | `handheld-subtle`, `medium-close-up`, 28mm |
| 18 | `talking-head-ugc` | `presets/talking-head-ugc/03-kitchen-counter-morning-routine-hook.json` | 9:16 | 6s | `static`, `medium`, 26mm |
| 19 | `talking-head-ugc` | `presets/talking-head-ugc/04-creator-studio-software-walkthrough-intro.json` | 16:9 | 8s | `static`, `medium-close-up`, 35mm |
| 20 | `talking-head-ugc` | `presets/talking-head-ugc/05-park-bench-walking-vlog-takeaway.json` | 9:16 | 8s | `handheld-subtle`, `medium-close-up`, 24mm |
| 21 | `social-vertical-9x16` | `presets/social-vertical-9x16/01-iced-matcha-latte-layer-pour.json` | 9:16 | 6s | `slow-push-in`, `close-up`, 65mm |
| 22 | `social-vertical-9x16` | `presets/social-vertical-9x16/02-workspace-glow-up-transition.json` | 9:16 | 6s | `tilt-down`, `medium-wide`, 28mm |
| 23 | `social-vertical-9x16` | `presets/social-vertical-9x16/03-bookshop-rainy-window-aesthetic.json` | 9:16 | 8s | `slow-pull-out`, `medium-close-up`, 50mm |
| 24 | `social-vertical-9x16` | `presets/social-vertical-9x16/04-street-food-wok-flame-sizzle.json` | 9:16 | 4s | `handheld-energetic`, `close-up`, 35mm |
| 25 | `social-vertical-9x16` | `presets/social-vertical-9x16/05-minimal-packing-flatlay-sequence.json` | 9:16 | 6s | `static`, `overhead-flatlay`, 28mm |

---

## TypeScript Usage Example

Import the type definitions directly from `types/veo3-prompt.d.ts`:

```ts
import type { Veo3Prompt } from "veo3-json-schema";

export const heroShot: Veo3Prompt = {
  version: "1.0",
  title: "Minimalist Ceramic Pour-Over Teaser",
  category: "ecommerce-commercial",
  aspect_ratio: "16:9",
  duration_seconds: 6,
  subject: "A matte cream ceramic pour-over dripper resting on a clear borosilicate carafe.",
  action: "Hot water pours in a steady spiral from a gooseneck kettle, blooming fresh grounds.",
  environment: "Sunlit Scandinavian wood countertop with soft morning shadows.",
  camera: {
    movement: "slow-push-in",
    shot_size: "close-up",
    angle: "three-quarter",
    lens_mm: 85,
    depth_of_field: "shallow",
    stabilization: "slider-motorized",
  },
  lighting: "Warm 3500K side window light highlighting rising steam against soft wood tones.",
  color_palette: ["warm cream (#F5F0E6)", "roasted coffee (#3B2416)", "oak gold (#C49A6C)"],
  style: "Clean commercial tabletop cinematography with natural organic film texture.",
  audio: {
    dialogue: "",
    sfx: ["gentle gooseneck water stream into bloomed coffee bed"],
    ambience: "Quiet morning kitchen room tone.",
    music: "none",
  },
  negative_constraints: ["recognizable brand logos", "watermarks", "flickering steam"],
};
```

---

## Running Tests

Both test suites use built-in test runners with zero third-party packages:

```bash
# Validate all 25 presets strictly
npm run validate

# Run Node.js test suite (node --test)
npm test

# Run Python unittest suite
python3 -m unittest discover -s test -p "test_*.py" -v
```

---

## Browser Visual Builder

Prefer editing camera lenses, audio tracks, and negative constraints in a visual form before exporting validated JSON? Open our free browser-local tool (zero login, browser-local, free JSON builder):
https://video.rxopy.online/tools/veo-3-1-json-prompt-generator/

---

## Contributing & Contact

Contributions of original, brand-neutral presets and validator improvements are welcome via pull request. Please run both `npm test` and the Python `unittest` suite before opening a PR, and ensure all presets pass `--strict` validation.

- **Security / Maintainer Contact:** `support@rxopy.online`
- **License:** [MIT License](./LICENSE) — Copyright (c) 2026 rxopy.online
