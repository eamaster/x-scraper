# X Scraper

X Scraper explores public data returned by the X API provider. Search, User Info, Tweet Details, Communities, Lists, and Trends share a responsive workspace. Post results support local filtering, sorting, pagination, analytics, and CSV or JSON export.

## Architecture

| Path | Responsibility |
| --- | --- |
| `src/config.js` | Proxy and upstream endpoints, origins, request limits, TTLs, presets, chart colors |
| `src/api/` | HTTP client, retry timing, and upstream response normalization |
| `src/state/` | Session state and view subscriptions |
| `src/components/` | Forms, loading and empty states, cards, result pagination, exports |
| `src/charts/` | Lazy-loaded ECharts, accessible data lists, and analytics |
| `src/views/` | Controllers for the six workspace views |
| `cloudflare-worker.js` | RapidAPI proxy |
| `.github/workflows/verify.yml` | Verification and GitHub Pages publication |

Analytics describe the returned sample. Unknown counts stay unknown and averages use the reporting subset. Average engagement rate is the mean of per-post (likes + reposts + replies) / views for posts with positive views and all three interaction counts. A reported zero contributes to coverage. The hour heatmap shows all 24 hours and supports UTC and local time.

## Development and verification

```sh
npm ci
npx playwright install chromium
npm run lint
npm test
```

Serve the repo root through a static HTTP server to open the frontend. Browser tests use a fixture proxy and the pinned ECharts package. For manual local API testing, use a staging Worker with that development origin explicitly allowed and set `window.WORKER_URL_OVERRIDE` before the module loads.

Pages remains configured to use GitHub Actions. The workflow tests pull requests and publishes `main` only after verification. See [Cloudflare setup](CLOUDFLARE_SETUP.md) for the independent Worker deployment.
