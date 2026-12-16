# Custom domain decision

**Status:** decision record only. Nothing here registers a domain, edits DNS, or changes GitHub Pages.

## Confirmed

| Item           | Evidence                                                                                                                                                                                                       |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production URL | `.github/workflows/deploy.yml` builds `templates/docs` with `--base /${{ github.event.repository.name }}/` and uploads that directory to GitHub Pages. The site config origin is `https://kamod-ch.github.io`. |
| Repository     | `github.com/kamod-ch/preactpress`                                                                                                                                                                              |
| Fallback       | Unset `PREACTPRESS_DEPLOY_TARGET` and run the Pages workflow. The Pages URL keeps serving the last successful deployment.                                                                                      |

## Not confirmed

Availability and ownership of these names were **not** queried in this change. Do not treat them as free, taken, or controlled.

| Name                   | Note                                                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `preactpress.dev`      | Not checked.                                                                                                                                                                         |
| `preactpress.com`      | Not checked.                                                                                                                                                                         |
| `preactpress.org`      | Not checked.                                                                                                                                                                         |
| `preactpress.kamod.ch` | The repository mentions other `kamod.ch` hosts, including `matomo.kamod.ch` in the docs deploy flag. That does not prove this hostname exists or that this repository can create it. |

`https://preactpress.example` is the reserved name used by the local `origin` deploy target. It is not a purchase.

## Effects if a real origin is chosen later

- Canonicals, sitemap, Open Graph, and AI files (`llms.txt`, `api/context.json`, page `.md`) follow `site.url` and `base`.
- Language alternates use the same host.
- Demo links are `/demos/<template>/` on an origin and `/preactpress/demos/<template>/` on the current Pages site.
- External links that hard-code `kamod-ch.github.io/preactpress` keep pointing at Pages until those pages are edited.
- A static host can serve one origin. It cannot, by itself, 301 the old GitHub Pages paths to the new host. That needs a redirect on a host that receives the old traffic, or a meta refresh page which is a worse fallback.

## Local check

See [templates/docs/guide/deploy.md](../templates/docs/guide/deploy.md). Build both targets and compare `link rel="canonical"` on `/` and a guide page. The Pages build must still be the one the workflow uploads.
