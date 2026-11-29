# Cloudflare Worker deployment

The Worker imports the shared endpoint registry from `src/config.js`. Deploy from the repository root with Wrangler so Cloudflare receives the entry point and its imports.

1. Select the Cloudflare account that owns `twitter-api-proxy.smah0085.workers.dev` using `npx wrangler@4 login` or your authorized CI credentials.
2. Confirm the existing `RAPIDAPI_KEY` secret is configured for `twitter-api-proxy`. On a new Worker, add it using `npx wrangler@4 secret put RAPIDAPI_KEY`.
3. Run `npm ci`, `npx playwright install chromium`, `npm run lint`, and `npm test`.
4. Preview the bundle with `npx wrangler@4 deploy --dry-run`. Deploy with `npx wrangler@4 deploy` after reviewing the target account and Worker.
5. Request a location dataset twice using the production Origin header and confirm that the browser can read `X-Cache`. On a cold edge, the expected sequence is `MISS`, then `HIT` once the asynchronous cache write completes.

```sh
curl -i -H 'Origin: https://hesam.me' \
  'https://twitter-api-proxy.smah0085.workers.dev/?endpoint=%2Ftrends-locations'
```

The Cache API stores successful JSON per Cloudflare data center. TTLs are in `src/config.js`; no KV binding is required. A 429 includes normalized retry guidance. Origins are restricted for browser access. If the service must authenticate its callers or enforce a per-client quota, add authentication or rate limiting at the edge.

GitHub Pages publishes the browser application separately. Keep its source set to GitHub Actions.
