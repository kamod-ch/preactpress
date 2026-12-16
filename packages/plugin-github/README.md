# @preactpress/plugin-github

Reads public releases, contributors, and open issues at build time. Pull requests stay distinct from issues. Titles are escaped and links point at the source URL. The plugin does not publish anything.

Pass `fetchImpl` in tests or tools. A token from the option, `GITHUB_TOKEN`, or `GH_TOKEN` is sent only as a request header and the build refuses to write it into HTML or JSON. Responses are cached with an ETag. A 304 reuses the cache. 403 and 429 raise named errors. Offline builds reuse a fresh cache; a stale cache is used only when `stale: "use"`, otherwise the build fails. An empty repository returns empty lists.

Data can be older than the site by the cache window (one day by default). Pagination follows GitHub `Link: rel="next"`.
