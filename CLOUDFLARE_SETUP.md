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

## Analytics insights

Deploy the Worker from the same commit as the frontend to activate **Analyze with AI**. Wrangler provisions the `AI` and `INSIGHT_LIMIT` bindings from `wrangler.toml`. Check the account's Workers AI quota before enabling production traffic. The rate limit applies per Cloudflare location. The endpoint accepts only a bounded numeric sample and forwards no post text, handles, keywords, or IDs to the model. Requests are explicit and use the model configured in `src/insights.js`.

After deployment, search for posts in the app, apply a filter, and select **Analyze with AI**. Verify that the summary describes the filtered sample. While the Worker lacks the bindings, the dashboard displays computed patterns and reports that AI is unavailable.
