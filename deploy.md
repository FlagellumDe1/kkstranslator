# Deployment guide

## 1. Cloudflare Worker (DeepL proxy)

The app talks to DeepL through a Cloudflare Worker proxy (`src-worker/`).
The DeepL API key lives in a worker secret and is never shipped to the client.

1. Log in to Cloudflare (one time):

   ```bash
   npx wrangler login
   ```

2. Deploy the worker:

   ```bash
   yarn deploy:worker
   ```

   Copy the printed worker URL (`https://kkstranslator-proxy.<your-subdomain>.workers.dev`).

3. Set the DeepL API key as a worker secret:

   ```bash
   npx wrangler secret put DEEPL_KEY --config src-worker/wrangler.toml
   ```

   Paste the key (`...:fx`) when prompted. It is stored encrypted on the
   Cloudflare side and read by the worker at runtime via `env.DEEPL_KEY`
   (`src-worker/index.ts`).

4. Put the worker URL into `DEEPL_PROXY_URL` in `src/api/translator.ts`.

Useful commands:

```bash
# list secret names (values are not readable)
npx wrangler secret list --config src-worker/wrangler.toml
```

## 2. GitHub Pages (the app itself)

- Deploys automatically on every push to `main`
  (`.github/workflows/deploy.yml`), or run it manually:
  **Actions → Deploy to GitHub Pages → Run workflow**.
- The first run also enables Pages itself (`enablement: true`).
- Resulting URL: <https://flagellumde1.github.io/kkstranslator/>.

## 3. Rotate the DeepL key (do this once)

The old key is exposed in git history — rotate it in the DeepL dashboard,
then update the worker secret:

```bash
npx wrangler secret put DEEPL_KEY --config src-worker/wrangler.toml
```

No code changes are needed — the worker reads the new value automatically.

## 4. Updating the key later

Repeat the `wrangler secret put` command from step 3 with the new value.
