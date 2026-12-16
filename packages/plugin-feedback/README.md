# @preactpress/plugin-feedback

Optional “Was this page helpful?” widget. The default theme is unchanged when this plugin is absent. The widget is appended to the article by the plugin client.

Two buttons record yes or no. A reason is included only when the form is submitted. A second submit while the first is in flight is ignored. After success the status can be focused and the answer can be changed. Labels follow `document.documentElement.lang` for English and German.

The payload contains the route without a query string, the configured version, the language, the rating, and the reason only after submit. Configure `receiver` for a local endpoint or `issueUrl` for a link to an issue template. Neither is opened automatically. No external service is required.
