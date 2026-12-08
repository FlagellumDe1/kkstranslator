# Translator by kks (kkstranslator)

## Install the dependencies

```bash
pnpm install
# or: yarn/npm/bun install
```

### Start the app in development mode (HMR, error reporting, etc.)

```bash
quasar dev
```

### Format & Lint the files

```bash
pnpm run lint
# or: yarn/npm/bun run lint
```

...or just check formatting & linting:

```bash
pnpm run lint:check
# or: yarn/npm/bun run lint:check
```

### Build the app for production

```bash
quasar build
```

### Deploy the DeepL proxy (Cloudflare Worker)

The app talks to DeepL through a Cloudflare Worker proxy (`src-worker/`).
The DeepL API key lives in a worker secret and is never shipped to the client.

One-time setup:

```bash
npx wrangler login
```

Deploy the worker:

```bash
yarn deploy:worker
```

Set the DeepL API key as a worker secret:

```bash
npx wrangler secret put DEEPL_KEY --config src-worker/wrangler.toml
```

After the first deploy, copy the printed worker URL
(`https://kkstranslator-proxy.<your-subdomain>.workers.dev`) into
`DEEPL_PROXY_URL` in `src/api/translator.ts`.

### Customize the configuration

See [Configuring quasar.config.js](https://v2.quasar.dev/quasar-cli-vite/quasar-config-file).
