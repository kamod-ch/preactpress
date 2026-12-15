import "@preactpress/plugin-component-explorer/style.css";

/** Load explorer interactivity only on pages that contain an explorer. */
export async function enhanceContent(): Promise<void> {
  if (typeof document === "undefined") return;
  if (!document.querySelector("[data-pp-explorer]")) return;
  const { mountExplorers } = await import("./island.js");
  mountExplorers(document);
}

export default enhanceContent;
