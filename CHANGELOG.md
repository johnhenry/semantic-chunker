# Changelog

## 0.1.0 (2026-12-26)

### Added

- `@huggingface/transformers` 4 is accepted: the optional peer range is now `^3.1.2 || ^4.0.0`. Version 3 keeps working. Refs #21.

### Fixed

- `semantic` with `split` inserted spaces inside words when rejoining the pieces of one sentence. Pieces are now rejoined as they were cut.
- `overlap` with `maxChunkSize` cut chunks mid-word into fragments. The size limit now includes the overlapped text: chunks are split at segment boundaries to make room, and overlap segments that cannot fit are dropped.
- `"Agentic"` never evaluated the boundary between the first and second segments.
- `"ChangePoint"` could not select the last position, and returned nothing for a three-segment input.
- Empty input: `semantic` and `full` no longer yield `[""]` or call `embed("")`; they yield nothing, as `sentence` does.
- `embed/ollama` imports `ollama/browser` instead of the Node entry.

Chunk output can differ from 0.0.3 for `split`, for `overlap` with `maxChunkSize`, and for the `"Agentic"` and `"ChangePoint"` methods.

### Documentation

- Readme: the `embed` convenience in `embed/xenova` (which needs `@xenova/transformers` 2) is noted as superseded; `xenova({ transformers })` with `@huggingface/transformers` is the recommended path. `embed` itself is unchanged. Refs #21.
- Readme: documented `hardSplit` on `sentence` and `full`, noted how `"MA"`, `"LM"` and the median-based methods behave, scoped the adapter import paths, and no longer says the unscoped package is deprecated (npm does not mark it so).

### Internal

- The `@huggingface/transformers` devDependency moved to `^4.3.2`, which clears the `tar` audit finding. The five left come only from `@xenova/transformers` 2. Added an integration test for the `xenova` adapter on `@huggingface/transformers`. Refs #21.
- **`npm ci` works on Linux again.** `onnxruntime-node` (via the `@huggingface/transformers` devDependency) downloads CUDA binaries from GitHub releases in its Linux install script, and those assets now return 404. A project `.npmrc` sets `onnxruntime-node-install-cuda=skip`; CPU inference does not use them. Not part of the published package. Closes #20.

### Upgrading

- `^0.0.3` matches only `0.0.3`; change the range.
- Chunks can differ from 0.0.3 for `split`, for `overlap` with `maxChunkSize`,
  and for `"Agentic"` and `"ChangePoint"`. If you store chunks or their
  embeddings, chunk those texts again instead of mixing old and new ones.
- `semantic` and `full` yield nothing for empty input. Before, they yielded
  one empty chunk.

## 0.0.3 -- `hardSplit: "word"` (2026-10-20)

### Added

- **`hardSplit` option** (`"char"` default, or `"word"`) on `semantic`, `sentence` and `full`. With `"word"`, `split` and the `maxChunkSize` fallback break at whitespace instead of mid-word; only a single word longer than the limit is still cut. Additive, default unchanged. Closes #17.

## 0.0.2 -- `embed/xenova` forwards pipeline options (2026-09-26)

### Added

- **`xenova({ ..., pipelineOptions })`.** #12's factory rewrite called
  `pipeline("feature-extraction", model)` with no options object, so a
  caller had no way to reach `progress_callback` (per-file download
  progress), `dtype`/`quantized`, `device` (e.g. `"webgpu"`), or
  `cache_dir` -- options the underlying `@huggingface/transformers`/
  `@xenova/transformers` `pipeline()` call already supports. Consumers like
  ORRERY's Chunker Scope room used to show real per-file download progress
  and had to fall back to an indeterminate bar after the factory rewrite.
  `pipelineOptions` is spread into the `pipeline()` call as its third
  argument (`pipeline("feature-extraction", model, { ...pipelineOptions })`)
  when provided. **Not breaking**: omitting `pipelineOptions` calls
  `pipeline()` with exactly the same two arguments as before, so existing
  callers are unaffected. Closes #13.

### Tests

- `test/unit/embed-xenova.test.mjs`: added a regression test asserting that
  `pipelineOptions: { progress_callback, dtype: "q8" }` passed to `xenova()`
  arrives at the mocked `pipeline()` call as its third argument, plus a test
  confirming that omitting `pipelineOptions` still calls `pipeline()` with
  only the task and model (no third argument), matching pre-#13 behavior.

## 0.0.1 -- `embed/xenova` is browser-safe (2026-09-26)

### Fixed

- **`embed/xenova` was Node-only and did real work at *import* time.** It
  imported `@xenova/transformers` by bare specifier (unresolvable via a URL
  or most bundler/CDN setups), read `process.env.HF_ACCESS_TOKEN` at module
  scope (`process` doesn't exist in a browser), and top-level-awaited
  loading a hardcoded `Supabase/gte-small` pipeline, so merely importing the
  module blocked on a network download with no way to pick a different
  model. `embed/xenova.mjs` is now a factory, `xenova({ model, transformers
  })`: it takes the model id and an already-imported `pipeline` function (or
  the whole imported transformers module) as parameters instead of importing
  a transformers package itself, and does no work -- no network, no
  `process` access, no top-level await -- until the embed function it
  returns is actually invoked. **Not breaking**: the original `import {
  embed } from ".../embed/xenova"` call shape still works unchanged as a
  Node-only convenience -- same signature, same default model, same
  `HF_ACCESS_TOKEN` env var -- it now just does its `@xenova/transformers`
  import and pipeline creation lazily on first call instead of eagerly at
  import time. Closes #11.
- **Single-segment chunks that still exceeded `maxChunkSize` after
  segment-boundary splitting were returned as-is.** `enforceChunkSize` can
  only split at existing segment boundaries, so a chunk that was already one
  oversized segment had nowhere left to split. `createChunker` now falls
  back to hard character-level splitting (`splitter.mjs`) for any chunk
  still over `maxChunkSize`, automatically whenever the option is set.
  Fixed in 53282fd (#7), closes #4.
- **The hard character split could cut a UTF-16 surrogate pair in half**,
  producing invalid Unicode in the output. Split boundaries now shift
  forward by one code unit when they would land between a high and low
  surrogate. Fixed in 53282fd (#7), closes #5.
- **`"MAD"` and `"Hampel"` had no guard against `mad === 0`**, unlike
  `"ModifiedZScore"`, which already guarded it. A window with an exact-zero
  median absolute deviation flagged any nonzero deviation — including float
  noise — as significant. Both now apply the same `|| 1` guard
  `"ModifiedZScore"` already used. Fixed in 53282fd (#7), closes #6.

### Added

- `xenova({ model, transformers, accessToken })`, a factory export from
  `embed/xenova.mjs` alongside the existing `embed`/default export. Usable
  in a browser (or any non-Node runtime) since the caller supplies their own
  already-imported `pipeline`/transformers module. Closes #11.
- `examples/` directory with four numbered, self-asserting examples
  (strategies compared, dropoff-method comparison, size limits & overlap,
  env-gated xenova run) plus `example:NN` / `examples` npm scripts and a CI
  smoke step for the offline ones. Fixed in 9042c30 (#3).
- `CHANGELOG.md` (history previously lived inline in the readme). Fixed in
  9042c30 (#3).
- Readme link to the documentation site section at
  [opensource.johnhenry.me/semantic-chunker](https://opensource.johnhenry.me/semantic-chunker/).
  Fixed in 9042c30 (#3).

### Tests

- `test/unit/embed-xenova.test.mjs` added: imports `embed/xenova.mjs` with
  `globalThis.process` deleted (simulating a browser) and a `fetch` spy,
  asserting the import neither throws nor makes a network call; exercises
  `xenova({ transformers })` with a mocked `pipeline` (no work before first
  invocation, pipeline cached across calls, `accessToken` applied via
  `env.HF_ACCESS_TOKEN`, a clear `TypeError` when `transformers` is missing)
  and wires it into the semantic chunker end-to-end. Ran the full real
  `test:integration` suite (network + real `@xenova/transformers`,
  `@huggingface/transformers`) to confirm the Node `embed` convenience and
  the Agentic method still work unchanged.
- Regression tests added for all three fixes above, across
  `test/unit/{chunkers,dropoffs,utilities}.test.mjs`; the pre-existing
  MAD/Hampel spike tests and `examples/02`'s assertions (which assumed the
  unguarded, buggy zero-bound behavior) were updated to match the fix.

## 0.0.0 -- npm scope migration (2026-08-25)

Renamed from the unscoped `semantic-chunker` (last release 0.0.4)
to `@johnhenry/semantic-chunker` on import into the @johnhenry
family. Same library, same API — the version line restarts at 0.0.0: a new
address and era, not a maturity signal.

---

## History as unscoped `semantic-chunker`

### [0.0.4]

- Fixed: `package.json` `exports` map lacked a `types` condition, so
  TypeScript consumers using `moduleResolution: "NodeNext"` (or `"Node16"`)
  couldn't find the shipped type declarations
  ([#1](https://github.com/johnhenry/semantic-chunker/issues/1))

### [0.0.3]

- Fixed: `MAD` detection method crashed with a `ReferenceError`; the full
  chunker yielded an unresolved Promise as the embedding; cosine similarity
  returned `NaN` for zero/empty vectors
- Added: `method`/`methodOptions` options exposing eleven boundary detection
  methods (including the new `Agentic` method)
- Added: `overlap`, `maxChunkSize`, `minChunkSize` chunk-shaping options
- Added: `splitMode` option (`sentence`, `paragraph`, `markdown`)
- Added: embed adapters as subpath exports (`embed/xenova`, `embed/ollama`)
  backed by optional peer dependencies
- Added: offline unit test suite, gated integration tests, CI, and
  TypeScript checking
- Changed: accurate type definitions; `engines.node` >= 20.6.0; slimmer npm
  package

### [0.0.2]

- Demo fixed minor issues with demo and docs

### [0.0.1]

- Demo is more robust and outputs markdown
- Fix documentation for `options.split`
- Add options.split to full chunker

### [0.0.0]

- Initial release: semantic, sentence, and full chunkers; readme with usage
  examples and API documentation; basic test suite
