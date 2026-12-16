---
title: Preact documentation
description: Document a Preact component, its props, and the static markdown export in one site.
---

# Preact documentation

## Problem

A Preact library needs a page that renders the component and still leaves a readable artifact for search and agents. A Vue or React documentation theme can host the words, but the example itself is a Preact component.

## Example

`templates/docs/components/Counter.tsx` is a real component in this repository:

```tsx
export function Counter({ initial = 0 }: { initial?: number }) {
  const [count, setCount] = useState(initial);
  return <span>{count}</span>;
}
```

The homepage renders `<Counter initial={3} />`. `initial` is an optional number and defaults to `0`.

## Expected output

The page shows the counter. The AI markdown walk, when no plugin replaces the component, keeps the name:

```text
Counter
```

That is the fallback in `src/node/mdxToMarkdown.ts` for an unknown component with no HTTP URL attributes and no children.

## Limits

Expression props are not copied into that fallback. A prop table needs `@preactpress/plugin-component-reference` or a hand-written table. This page does not measure bundle size.

## Next

- [Getting started](/guide/getting-started) uses the slim `guide` starter
- [Markdown and MDX](/guide/markdown-and-mdx)
- [Component explorer](/guide/plugin-component-explorer)
- [Try the playground](/examples/playground)
