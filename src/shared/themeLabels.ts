import type { ThemeLabels } from "../node/siteConfig.js";

export interface ResolvedThemeLabels {
  skip: string;
  navigation: string;
  menu: string;
  closeMenu: string;
  search: string;
  filterPages: string;
  searchResults: string;
  searchLoading: string;
  searchError: string;
  searchRetry: string;
  previous: string;
  next: string;
  lastUpdated: string;
  onThisPage: string;
  language: string;
  copyPageMarkdown: string;
  copiedPageMarkdown: string;
}

const EN_LABELS: ResolvedThemeLabels = {
  skip: "Skip to content",
  navigation: "Navigation",
  menu: "Menu",
  closeMenu: "Close menu",
  search: "Search",
  filterPages: "Filter pages",
  searchResults: "Search results",
  searchLoading: "Loading search",
  searchError: "Search is unavailable.",
  searchRetry: "Retry",
  previous: "Previous",
  next: "Next",
  lastUpdated: "Last updated",
  onThisPage: "On this page",
  language: "Language",
  copyPageMarkdown: "Copy page as Markdown",
  copiedPageMarkdown: "Copied Markdown",
};

const DE_LABELS: ResolvedThemeLabels = {
  skip: "Zum Inhalt springen",
  navigation: "Navigation",
  menu: "Menü",
  closeMenu: "Menü schließen",
  search: "Suche",
  filterPages: "Seiten filtern",
  searchResults: "Suchergebnisse",
  searchLoading: "Suche wird geladen",
  searchError: "Suche ist nicht verfügbar.",
  searchRetry: "Erneut versuchen",
  previous: "Zurück",
  next: "Weiter",
  lastUpdated: "Zuletzt aktualisiert",
  onThisPage: "Auf dieser Seite",
  language: "Sprache",
  copyPageMarkdown: "Seite als Markdown kopieren",
  copiedPageMarkdown: "Markdown kopiert",
};

export function defaultLabelsForLang(lang: string): ResolvedThemeLabels {
  return lang.toLowerCase().startsWith("de") ? DE_LABELS : EN_LABELS;
}

export function resolveThemeLabels(
  lang: string,
  overrides: ThemeLabels | undefined,
): ResolvedThemeLabels {
  const defaults = defaultLabelsForLang(lang);
  if (!overrides) return defaults;
  return {
    skip: overrides.skip ?? defaults.skip,
    navigation: overrides.navigation ?? defaults.navigation,
    menu: overrides.menu ?? defaults.menu,
    closeMenu: overrides.closeMenu ?? defaults.closeMenu,
    search: overrides.search ?? defaults.search,
    filterPages: overrides.filterPages ?? defaults.filterPages,
    searchResults: overrides.searchResults ?? defaults.searchResults,
    searchLoading: overrides.searchLoading ?? defaults.searchLoading,
    searchError: overrides.searchError ?? defaults.searchError,
    searchRetry: overrides.searchRetry ?? defaults.searchRetry,
    previous: overrides.previous ?? defaults.previous,
    next: overrides.next ?? defaults.next,
    lastUpdated: overrides.lastUpdated ?? defaults.lastUpdated,
    onThisPage: overrides.onThisPage ?? defaults.onThisPage,
    language: overrides.language ?? defaults.language,
    copyPageMarkdown: overrides.copyPageMarkdown ?? defaults.copyPageMarkdown,
    copiedPageMarkdown: overrides.copiedPageMarkdown ?? defaults.copiedPageMarkdown,
  };
}
