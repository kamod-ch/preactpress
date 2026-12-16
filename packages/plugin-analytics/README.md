# @preactpress/plugin-analytics

Optional analytics. A normal starter does not include a Kamod site id.

Matomo is implemented as a GET image-style URL with `idsite`, `rec`, a path, and an action name. Nothing is requested unless `enabled` and `consent` are both true. The path has no query string, so search text and private parameters are not sent. There is no user id.

The client sends one pageview per navigation. A repeated call for the same path, including the hydration effect and a duplicate back event, does not send a second request. The first accepted pageview also sends an `entry` event. Clicks on `[data-pp-event="install"]` and `[data-pp-event="example"]` send those events. A rejected request is not kept, so a later retry can send it.

Plausible and Kamod Tracking use the same `TrackingAdapter` interface and currently return no URL. Their HTTP APIs were not verified for this package.

The official docs deployment still sets `PREACTPRESS_INCLUDE_MATOMO=true` and passes site id 6 only in that template. To measure the landing-page-to-first-example question, mark the landing page as the entry and the first example control with `data-pp-event="example"`, then compare `entry` and `example` counts for the same path prefix.
