# realismthriftglobal.com

Infrastructure scaffold for a factory-direct vintage bale storefront. The App Router root intentionally renders an empty page. No cloud resources or credentials are required to build it.

## Local setup

Use Node.js 24 and pnpm 12.31.0. Run from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Copy `.env.example` to `.env.local` when implementing integrations. Only the site URL is public. Keep credentials out of Git and use Workers secrets in production.

## Verification

```sh
pnpm lint
pnpm typecheck
pnpm build:worker
pnpm exec wrangler deploy --dry-run
```

The OpenNext build runs Next.js and emits `.open-next/worker.js`. Use `pnpm preview` to rebuild and run locally under workerd. Wrangler is a required OpenNext peer. TypeScript 6 and ESLint 9 match the current Next.js lint toolchain's peer ranges.

## Design skills

Project-local copies under `.agents/skills/` include their upstream licenses.

- [frontend-design](https://github.com/anthropics/skills/tree/719bc4d770751e89b8937629f83a2f87bcdef070/skills/frontend-design) (Apache-2.0)
- [ui-ux-pro-max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/6ee57c6a2942d0ab868b022229f5a20c306e9f9a/.claude/skills/ui-ux-pro-max) (MIT)

Search the bundled UI guidance with Python 3.

```sh
python3 .agents/skills/ui-ux-pro-max/scripts/search.py vintage --domain style
```
