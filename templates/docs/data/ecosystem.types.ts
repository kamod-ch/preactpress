export type CatalogKind = "plugin" | "theme" | "starter";
export type CatalogAvailability = "official" | "external" | "experimental";
export type CatalogStatus = "published" | "planned";

export interface CatalogEntry {
  id: string;
  name: string;
  package: string;
  kind: CatalogKind;
  availability: CatalogAvailability;
  status: CatalogStatus;
  installable: boolean;
  summary: string;
  coreVersions: string;
  install: string | null;
  documentation: string;
  example: string;
  source: string;
  preview?: string;
}

export interface EcosystemCatalog {
  generatedFrom: string;
  entries: CatalogEntry[];
}

export type CatalogKindFilter = "all" | CatalogKind;
export type CatalogAvailabilityFilter = "all" | CatalogAvailability;
export type CatalogStatusFilter = "all" | CatalogStatus;
