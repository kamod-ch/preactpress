# PreactPress Performance Benchmarks

Reproducible benchmark suite for measuring PreactPress scaling across project sizes.

## What is measured

| Metric              | Description                                                           |
| ------------------- | --------------------------------------------------------------------- |
| Cold build          | Full production build after clearing `dist/` and `.preactpress/cache` |
| Warm build          | Second build reusing cache from cold build                            |
| Dev server start    | Time until first successful HTTP response                             |
| Page update         | Time until a touched Markdown page reflects in dev SSR                |
| Peak memory         | Peak RSS during in-process production build                           |
| Search index size   | `dist/preactpress-search.json` bytes                                  |
| HTML output size    | Sample page (`/docs/section-001/page-0001`) HTML bytes                |
| JavaScript per page | Sum of script `src` assets referenced by sample HTML                  |
| Lighthouse baseline | Static HTML/JS/CSS sizes and asset counts (not Chrome Lighthouse)     |

Build timings exclude Shiki's one-time module and grammar initialization. That startup cost is shared by every build in a process, is independent of the PreactPress build cache, and is too sensitive to shared CI runner load for a stable regression gate.

## Project sizes

| Profile   | Pages  | When it runs                                                                             |
| --------- | ------ | ---------------------------------------------------------------------------------------- |
| `pr`      | 100    | Pull requests and the fast local check                                                   |
| `planned` | 1,000  | Weekly schedule, or a manual workflow run                                                |
| `manual`  | 10,000 | Manual workflow run only. Adds one shared include, one MDX page, and version frontmatter |

The 100-page and 1,000-page files in `results/baseline.ci.json` and `results/baseline.ci.1000.json` are recorded CI baselines. A local run does not replace them. Compare a result only with a baseline that has the same page count and the same kind of environment. Static HTML, JavaScript, and CSS sizes are not browser measurements.

The 1,000-page and 10,000-page profiles were not remeasured for the incremental-build change. Run the small profile with:

```bash
node benchmarks/scripts/run-benchmark.mjs --profile pr --skip-dev --repetitions 2
```

`--repetitions` reports the median, the sample count, and the spread of cold and warm builds. The manual profile has a 180 minute budget and is not part of pull-request CI.

## Quick start

From the PreactPress package root:

```bash
pnpm run build
node benchmarks/scripts/generate-fixture.mjs --pages 100
node benchmarks/scripts/run-benchmark.mjs --sizes 100 --skip-dev
```

Full local run (slow — includes dev-server measurements):

```bash
node benchmarks/scripts/run-benchmark.mjs
```

CI mode (100 pages, no dev server, median of three samples to reduce shared-runner noise):

```bash
node benchmarks/scripts/run-benchmark.mjs --ci --skip-dev --repetitions 3
```

## Directory layout

```
benchmarks/
  fixtures/           # Minimal site template + generated docs/
  scripts/
    generate-fixture.mjs
    run-benchmark.mjs
    compare-results.mjs
    lib/
  results/            # JSON + Markdown output (gitignored except baseline)
  thresholds.json     # Regression thresholds for CI
  README.md
```

## Output

Each run writes:

- `results/benchmark-<timestamp>.json` — machine-readable metrics + environment metadata
- `results/benchmark-<timestamp>.md` — human-readable summary with scaling table

Compare against a baseline:

```bash
node benchmarks/scripts/compare-results.mjs \
  results/benchmark-latest.json \
  results/baseline.json
```

Exit code `1` when any metric exceeds configured regression thresholds.

## Regression thresholds

Configured in `thresholds.json`. Default relative allowance is **+15–25%** vs baseline depending on metric. Thresholds apply **per page count** — never compare 100-page results against 10,000-page baselines.

Update baseline after intentional improvements:

```bash
# Local machine (same hardware as previous baseline)
cp results/benchmark-<timestamp>.json results/baseline.json

# GitHub Actions CI (after a green benchmark run on main)
cp results/ci-latest.json results/baseline.ci.json
```

## Benchmark environment

Document these when publishing results:

- Node.js version
- OS / CPU / RAM
- Git commit
- Whether dev-server tests ran (network + filesystem dependent)
- Same-machine comparison only

The JSON report includes an `environment` block automatically.

## CI

GitHub Actions job `benchmark` runs on Node 22:

1. Build PreactPress
2. Generate 100-page fixture
3. Run three cold + warm build samples and report their medians
4. Compare against committed `results/baseline.ci.json` (GitHub Actions hardware)

Local developers comparing on their own machine should use `results/baseline.json` instead — absolute timings are not comparable across machines.

Dev-server and 1k+ page sizes are intended for local/scheduled runs due to CI time limits.

## Avoiding misleading comparisons

- **Same fixture size only** — scaling ratios are computed within one run.
- **Same machine only** — absolute timings vary by hardware.
- **Cold vs warm** — always label which build type was measured.
- **Static Lighthouse fields** — these are asset-size proxies, not Core Web Vitals.
- **Minimal sidebar** — fixture config keeps navigation tiny so nav config size does not dominate scaling.

## Identifying regressions locally

```bash
# Before changes
node benchmarks/scripts/run-benchmark.mjs --sizes 100,1000 --skip-dev \
  --output /tmp/before.json

# After changes
node benchmarks/scripts/run-benchmark.mjs --sizes 100,1000 --skip-dev \
  --output /tmp/after.json

node benchmarks/scripts/compare-results.mjs /tmp/after.json /tmp/before.json
```
