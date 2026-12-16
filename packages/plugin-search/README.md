# @preactpress/plugin-search

Optional search adapters. PreactPress keeps its built-in local search and Algolia config; this package does not replace them.

The local provider and the semantic provider return the same hit shape: a stable id, a route, and a section href. Semantic search is off unless `enabled: true`. The included test vectors show that an exact API name stays ahead of a semantic neighbor. That fixture is not evidence of a benefit on a real documentation set, so starters leave the provider disabled.

No network or paid embedding call is made unless you pass your own `embed` function. Record the model name in `semantic.model`. Vectors for a large site stay in memory only for the query you run.
