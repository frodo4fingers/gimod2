# GIMod 2.0 — Lessons

### vite.config must import defineConfig from vitest/config
- **What**: Adding a `test:` block to a vite.config typed via `vite`'s `defineConfig` is a TS error.
- **Why**: The `test` field only exists on Vitest's config type, not Vite's.
- **Rule**: For Vite + Vitest projects, `import { defineConfig } from 'vitest/config'`.

### TS 5.7 made TypedArrays generic over their backing buffer
- **What**: `Uint8ClampedArray` defaults to `<ArrayBufferLike>`, which `new ImageData(data, …)` rejects (it wants `<ArrayBuffer>`; `ArrayBufferLike` includes `SharedArrayBuffer`).
- **Why**: TS 5.7 typed-array generics.
- **Rule**: Type canvas/`ImageData` pixel fields as `Uint8ClampedArray<ArrayBuffer>`.

### Biome lints everything; exclude tool dirs
- **What**: `biome check .` failed on `.claude/settings.local.json`.
- **Why**: Biome formats all JSON by default.
- **Rule**: Add `.claude` to Biome `files.ignore`; gitignore `.claude/settings.local.json`.

### This environment: the user runs npm, not the assistant
- **What**: The sandbox swallows `npm` / `vite` / `vitest` output (and global CLAUDE.md forbids the assistant running tests/builds).
- **Why**: SIGINT/code-130 + unreliable output.
- **Rule**: Assistant writes code + tests; user runs `! npm …` and pastes results. Batch test+impl together to collapse the TDD "see red first" step and cut round-trips (the red is guaranteed when the module doesn't exist yet).

### Pixel-region contours: crack-following, not Moore pixel-tracing
- **What**: Chose pixel-edge crack following for Material contours.
- **Why**: Deterministic and hand-verifiable (a single pixel → its 4 corners), avoids Moore's off-by-one stopping-criterion bugs — critical when you can't run the tests yourself.
- **Rule**: Prefer crack/edge following for rectilinear pixel-region boundaries.

### Working style: recommendations inline, not question modals
- **What**: User rejected the `AskUserQuestion` modal twice, then answered the same questions fine conversationally.
- **Why**: They treat the modal as friction and prefer to react to stated recommendations.
- **Rule**: State recommended picks inline and invite "go"; reserve modals for genuinely load-bearing choices. Proceed autonomously on reversible work (git init, scaffolding, doc commits) without asking.
