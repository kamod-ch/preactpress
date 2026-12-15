# Guide starter

Slim documentation starter: Getting Started, one MDX page, navigation, and local search.

`preactpress init --template docs` still copies the official PreactPress website. Use this template for a new project:

```bash
pnpm dlx @kamod-ch/preactpress init my-guide --template guide
cd my-guide
pnpm install
pnpm run dev
```

This starter has no analytics id, site domain, or marketing video. To leave an older `docs` scaffold, create a new directory with `--template guide` and copy your markdown into it.
