# uniswap-widget (monorepo)

[![@uniswap-widget/react](https://img.shields.io/npm/v/@uniswap-widget/react.svg?label=%40uniswap-widget%2Freact)](https://www.npmjs.com/package/@uniswap-widget/react)
[![@uniswap-widget/vue](https://img.shields.io/npm/v/@uniswap-widget/vue.svg?label=%40uniswap-widget%2Fvue)](https://www.npmjs.com/package/@uniswap-widget/vue)
[![@uniswap-widget/core](https://img.shields.io/npm/v/@uniswap-widget/core.svg?label=%40uniswap-widget%2Fcore)](https://www.npmjs.com/package/@uniswap-widget/core)
[![license](https://img.shields.io/npm/l/@uniswap-widget/react.svg)](LICENSE)
[![CI](https://github.com/houtanrocky/uniswap-widget/actions/workflows/ci.yml/badge.svg)](https://github.com/houtanrocky/uniswap-widget/actions/workflows/ci.yml)
[![documentation](https://img.shields.io/badge/docs-GitHub%20Pages-blue)](https://houtanrocky.github.io/uniswap-widget/)

A pnpm monorepo for the **`@uniswap-widget`** swap widget  a framework-agnostic
core with React and Vue bindings  and runnable examples.

The widget lets you embed Uniswap swap functionality into a dApp with no token
limitations, no warnings, and no added fee.

> [!IMPORTANT]
> This is an independent community project. It is not affiliated with, maintained by, or endorsed
> by Uniswap Labs or the Uniswap Foundation. The software has not been independently audited; review
> the code and test transactions carefully before using it with real assets.

📚 **Documentation:** <https://houtanrocky.github.io/uniswap-widget/>

## Layout

```
packages/
  core/              # @uniswap-widget/core   framework-agnostic trading logic, types, themes
  react-uniswap/     # @uniswap-widget/react  React binding (SwapWidget + hooks)
  vue-uniswap/       # @uniswap-widget/vue    Vue 3 binding (SwapWidget + composables)
examples/
  basic/             # React app consuming @uniswap-widget/react (workspace:*)
  vue/               # Vue app consuming @uniswap-widget/vue (workspace:*)
docs/                # architecture & design decision records
```

## Quick start

```bash
# Node 24 + Corepack (pins pnpm via the "packageManager" field)
corepack enable pnpm

pnpm install         # install & link every workspace package
pnpm dev             # run examples/basic (React, Vite dev server)
pnpm dev:vue         # run examples/vue   (Vue,   Vite dev server)
```

Then copy an example's env file and add your keys:

```bash
cp examples/basic/.env.example examples/basic/.env
```

## Common commands (run at the root)

| Command | Effect |
|---------|--------|
| `pnpm dev` / `pnpm dev:vue` | Run the React / Vue example dev server |
| `pnpm build` | Build the React widget (`@uniswap-widget/react`) |
| `pnpm build:all` | Build every package |
| `pnpm typecheck` | Typecheck across packages |
| `pnpm test` | Run the Vitest specs across packages |
| `pnpm lint` | ESLint across the repo |

## Packages

| Package | Path | Description |
|---------|------|-------------|
| [`@uniswap-widget/core`](packages/core/README.md) | `packages/core` | Framework-agnostic trading logic, types, and themes. |
| [`@uniswap-widget/react`](packages/react-uniswap/README.md) | `packages/react-uniswap` | React binding. **Start here for React usage & API docs.** |
| [`@uniswap-widget/vue`](packages/vue-uniswap/README.md) | `packages/vue-uniswap` | Vue 3 binding. |

## Examples

| Example | Path | Description |
|---------|------|-------------|
| [`@examples/basic`](examples/basic/README.md) | `examples/basic` | React consumer app; the reference for the widget's host-app contract (Tailwind + API proxy + env). |
| [`@examples/vue`](examples/vue/README.md) | `examples/vue` | Vue consumer app; the Vue counterpart of the React example. |

## Swap controls

The widget supports direct V2 swaps on Base (chain 8453). Both tokens, the read
RPC and the connected wallet must use Base. Pass amounts as decimal strings.
The core checks token decimals against the contracts before quoting and trading.

| React prop / core option | Vue prop | Default | Behavior |
|---|---|---|---|
| `slippageBps` | `slippage-bps` | `0` | Integer from 0 to 9999. For instance, 50 means 0.5%. |
| `approvalMode` | `approval-mode` | `"exact"` | Request the input amount when allowance is insufficient. Use `"unlimited"` only to explicitly authorize the maximum allowance. |

Existing sufficient allowances are reused. Exact mode does not revoke previous
approvals. Minimum output is rounded down to whole base units and must be positive.
With zero tolerance a worse price causes the swap to revert. The `onSwap`
callback receives the input and quoted output after a successful receipt.
The actual amount received may differ from the quote.

## Reliability checks

The React and Vue bindings share `scheduleQuote`. Editing the amount or changing
the pair cancels previous updates. A quote times out after 15 seconds and the
retry button requests a fresh price. Simultaneous reads for the same pair and
amount share work. Completed prices are never cached. A transaction confirmation
timeout includes the hash so the user can check it before submitting again.

Run `pnpm exec playwright install chromium` once, then `pnpm test:browser`.
The browser suite serves isolated React and Vue widgets on loopback ports 4810
and 4811. It simulates the wallet and JSON-RPC endpoint, exercises real contract
encoding and decoding, and never needs private keys or funds.

## Preview packages

After verification on pull requests and pushes to `main`, CI publishes all three
libraries through [pkg.pr.new](https://github.com/stackblitz-labs/pkg.pr.new)
using pnpm packing and commit-specific preview versions. Install the
[GitHub App](https://github.com/apps/pkg-pr-new) on the repository once.
Use the install command in the PR comment or workflow log. Stable npm publishing follows verification on main.

## Stable npm releases

Bump the versions in the package manifests before merging. Bump both bindings
when updating core so consumers receive the new exact core dependency.
The main workflow tests and builds once, verifies the packed entry points,
then publishes new stable versions in core, React, Vue order. Existing versions
are skipped. A manual run on main or a published GitHub Release can retry a
partial release. Pull requests only publish previews.

All three npm packages trust `houtanrocky/uniswap-widget` and workflow
`publish.yml` through GitHub Actions OIDC. Only the publish job receives
`id-token: write`. No long-lived npm token is required.

## Version management

Dependency versions live in **pnpm catalogs** in
[`pnpm-workspace.yaml`](pnpm-workspace.yaml)  a default catalog for build/lint
tooling and named catalogs `react18`, `vue`, `web3`, `uniswap`. Packages
reference them with the `catalog:` protocol. See
[docs/0003](docs/0003-dependency-and-catalog-strategy.md).

## Design docs

See [`docs/`](docs/README.md) for the architecture decision records. Note: ADRs
0001–0004 are dated records of the original single-package → monorepo work and
the *proposed* core decoupling; the core/React/Vue split has since shipped under
the `@uniswap-widget/*` names.

## License

MIT

## Security and contributing

Read the [security policy](SECURITY.md) before reporting a vulnerability. Contributions are welcome
under the [contribution guidelines](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md).
