import type { PreactPressPlugin } from "@kamod-ch/preactpress/config";
import { PLUGIN_API_VERSION } from "@kamod-ch/preactpress/config";

/** Small public-API plugin. Import only the published package entry points. */
export function helloPlugin(): PreactPressPlugin {
  return {
    name: "example-hello",
    api: PLUGIN_API_VERSION,
    buildStart() {
      return undefined;
    },
  };
}
