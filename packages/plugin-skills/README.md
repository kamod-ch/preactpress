# @preactpress/plugin-skills

Optional generator for agent skill directories. PreactPress does not install skills into a personal agent folder.

```bash
pnpm add -D @preactpress/plugin-skills
pnpm exec preactpress skills generate --out ./skills --index dist/api/context.json
```

`--dry-run` prints the file list and writes nothing. A `SKILL.md` that does not contain `generated: preactpress` is left unchanged and the command exits with an error.

Each package gets one directory:

- `SKILL.md` with `name` and `description` frontmatter. Those two fields match the skill files checked in Cursor (`~/.cursor/skills-cursor`) and Codex (`~/.agents/skills` and `~/.codex/skills`) on the machine used to verify this format.
- `references/<component>.md` for props, variants, and examples that are only quoted as text.
- `examples/<component>.tsx` only when the catalog example contains an import or export, that import matches `importFrom`, and the JSX attributes are documented props.

A component without such an example is listed under limitations as `No verified example is available.` The generator does not invent example code. Claude Code was not checked against a local skill file, so this package does not document a Claude Code install path.

The output uses POSIX newlines, sorted names, and no timestamp, so two runs produce the same bytes.
