# X Scraper

X Scraper is an installable browser workspace for exploring public X data returned by a third-party provider. It combines interactive analytics, post and profile inspection, and CSV/JSON exports in one responsive dashboard.

[Open the live app](https://hesam.me/x-scraper/) · [Download a release](https://github.com/eamaster/x-scraper/releases) · [Cloudflare Worker setup](CLOUDFLARE_SETUP.md)

## Using the workspace

| View | What you can do |
| --- | --- |
| Search | Search keywords, hashtags, or accounts. Choose Top, Latest, People, Photos, or Videos. Type at least two characters to get account and topic suggestions. |
| User Info | Look up a profile and explore posts, replies, media, likes, and account relationships when the provider returns them. |
| Tweet Details | Open a post by ID or X URL, or select **Inspect Tweet** from a result. Explore replies, reposts, quotes, and likes where available. |
| Communities | Search communities, browse topics, and inspect details, posts, members, and moderators. |
| Lists | Look up a List ID and explore its timeline and membership. The existing live proxy has returned HTTP 404 for list search. Direct ID entry remains available, subject to provider support. |
| Trends | Pick a provider-supplied location or enter its WOEID. The volume chart uses only trends with a reported count. |

Use the logo to return to Search, or press **1–6** outside form controls to switch views. Under post results, use keyword, author, and media filters, sort the returned posts, and export the filtered result set or an analytics summary. Select an author, hashtag, mention, engagement slice, or posting-hour cell to open a filtered Posts view. Clear the active filter to widen the results again. Scatter points open Tweet Details.

### How to interpret the charts

- Posting activity uses adaptive UTC intervals. Posting hours displays all 24 hours and supports UTC or local time.
- Likes, reposts, and replies report totals, averages, and coverage. Missing metrics remain unknown and reported zeroes count toward coverage.
- Average engagement rate is the mean of per-post `(likes + reposts + replies) / views` for posts with positive views and all three interaction counts.
- The data describes the provider’s returned sample. Search ranking, requested limits, and missing metadata affect the charts.

### Installation and offline use

Open the [live app](https://hesam.me/x-scraper/) online. Use **Install App** when an eligible browser offers it. Browser menus may also provide their own install control. After one successful online load and service-worker activation, the shell and local chart library can load offline. In an already-open tab, you can still filter and export loaded results. A fresh offline reload restores the shell without reconstructing the previous result screen.

The service worker caches successful public JSON responses and can fall back to them when a request fails at the network level. HTTP errors and quota responses are not cached. The offline cache is bounded and is cleared when a new release takes control. Use **Refresh** when the app offers an update.

## Development

GitHub Actions uses Node.js 22 and npm. For a matching local environment, install Node.js 22 and Chromium through Playwright.

```sh
npm ci
npx playwright install chromium
npm run lint
npm test
node scripts/stage.mjs
python -m http.server 8000 --directory _site
```

Open [http://localhost:8000](http://localhost:8000). On Windows, use `py -m http.server 8000 --directory _site` if Python is installed through the Windows launcher. The lint command uses a POSIX shell. Run it through Git Bash or WSL on Windows. On Linux, `npx playwright install --with-deps chromium` installs the system libraries needed by Chromium.

The standard test suite uses a fixture proxy and needs no API credentials. For live development, use a staging Worker with your exact development origin explicitly allowed. Set `window.WORKER_URL_OVERRIDE` before the entry module loads. The checked-in `config.example.js`, `worker-config.example.js`, `deploy.sh`, `deploy.ps1`, and `test-api.html` are older utilities. The current app build and deployment do not load them.

### Architecture and extension points

| Path | Responsibility |
| --- | --- |
| `index.html`, `style.css` | App shell, responsive layout, theme tokens |
| `src/main.js`, `src/state/store.js` | Navigation, request lifecycle, connectivity, and shared UI state |
| `src/config.js` | Endpoint and parameter registry, origins, limits, cache policy, nav, chart colors, and manifest metadata |
| `src/api/` | Abortable client, session cache and retry logic, and upstream response normalization |
| `src/components/` | Shared controls and states, autocomplete, pagination, exports, and post filters |
| `src/views/`, `src/charts/` | Tab controllers and ECharts with accessible data actions |
| `src/pwa.js`, `sw.js`, `scripts/stage.mjs` | PWA install/update UI, offline caching, and production asset staging |
| `cloudflare-worker.js`, `wrangler.toml` | Standalone Cloudflare proxy and its deployment configuration |
| `tests/`, `.github/workflows/verify.yml` | Browser, PWA, and Worker verification plus GitHub Pages deployment |

When adding a provider endpoint, register its path, accepted parameters, and TTL in `src/config.js`. Use the existing client and normalize provider responses in `src/api/normalize.js`. Add representative fixture coverage before relying on a new response shape. The route registry is shared by the frontend, service worker, and Cloudflare proxy.

### Tests and publishing

| Check | Coverage |
| --- | --- |
| `npm run lint` | JavaScript syntax across the app, proxy, staging script, and test files |
| `tests/workspace.cjs` | Chromium checks for six tabs, autocomplete, theme, filters, exports, and responsive navigation |
| `tests/pwa.cjs` | Staged manifest, service-worker scope under a project path, offline reload and API fallback |
| `tests/worker.cjs` | Proxy origin and route validation, edge-cache behavior, and quota responses with mocked upstream data |

GitHub Pages uses **GitHub Actions** as its publishing source. Pull requests run verification and stage the site. Successful pushes to `main` additionally publish the staged frontend. The stage script copies the runtime files and the pinned ECharts module with its notices, generates the manifest, and derives an offline cache fingerprint from the assets. Serve the staged folder over HTTP(S) rather than opening it via `file://`.

Cloudflare publishes the Worker separately. Follow the [Worker deployment guide](CLOUDFLARE_SETUP.md), keep `RAPIDAPI_KEY` in Cloudflare secrets, and verify a live request from the allowed origin. Frontend releases do not deploy the Worker. Provider quotas or endpoint changes can affect live results even when all local tests pass.

## Releases

GitHub Releases are versioned snapshots of the tested frontend. Use the staged ZIP for static hosting and the source archive for development. For maintainers, update the version in `package.json` and `package-lock.json` together with the release notes. The Pages workflow publishes a release after a verified `main` deployment when that version has no existing release.

### Branding and AI insights

The header and favicon share `favicon.svg`. The PWA PNG sizes are generated from that source with `node scripts/brand-icons.mjs` (requires Inkscape). Rebuild both PNGs whenever the SVG changes.

The analytics view shows measured patterns for the filtered result set. **Analyze with AI** sends only aggregate counts and averages to the Worker. The model summarizes posting hours, author concentration, and engagement coverage. The deterministic charts remain the source for exact numbers. Production activation requires the [Worker bindings](CLOUDFLARE_SETUP.md#analytics-insights).

Live suggestions use one keyboard-accessible control across Search, User Info, Tweet Details, Communities, Lists, and Trends. Tweets can be found by keyword or opened directly by ID or URL. Communities and Lists use their own provider endpoints, so suggestions depend on provider support. Trends filters its already loaded locations as you type.

The AI panel also summarizes account follower/following distributions, reported trend volumes, and collection membership. These are sample summaries, not rankings of credibility or evidence of change over time. Missing counts remain unknown. Only numeric summaries and a fixed dataset type are sent for analysis.
