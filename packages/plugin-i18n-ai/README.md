# @preactpress/plugin-i18n-ai

Finds missing and changed translation sections by heading id and a hash of the section body. Frontmatter, fenced code, inline code, links, MDX tags, and glossary terms are protected. A glossary entry without a target is reported as unclear.

`suggestTranslation` uses the function you pass. The package test uses a deterministic local function. No external model is called unless you configure one yourself. Suggestions are written under `.preactpress/i18n-drafts/`, which content scan already ignores, so they do not enter the build, search, sitemap, or AI exports. A source file whose frontmatter says `i18n: reviewed` is left untouched. Nothing is published automatically.

The review table lists unchanged, changed, missing, and moved sections with their hashes.
