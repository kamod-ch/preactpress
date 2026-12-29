/** @jsx h */
import { h } from "preact";
import CopyableCommand from "./CopyableCommand.tsx";
import { siteHref } from "./siteHref.ts";

type TemplateCard = {
  id: string;
  name: string;
  useCase: string;
  group: string | null;
  description: string;
  highlights: string[];
  command: string;
  previewSrc?: string;
  demo: boolean;
};

const groups = ["Start a site", "Preact components", "Library and API", "Articles", "Help center"];

const templates: TemplateCard[] = [
  {
    id: "docs",
    name: "Documentation",
    useCase: "Reference site",
    group: "Start a site",
    description:
      "The starter used for this public demo: guides, examples, search, and English / German locales.",
    highlights: ["Default docs theme", "Guides and examples", "English / German locales"],
    command: "pnpm dlx @kamod-ch/preactpress init my-docs --template docs",
    previewSrc: "/templates/docs.webp",
    demo: true,
  },
  {
    id: "guide",
    name: "Guide",
    useCase: "First project",
    group: "Start a site",
    description: "The slim starter: Getting Started, one MDX page, navigation, and local search.",
    highlights: ["No marketing pages", "One MDX demo", "Local search"],
    command: "pnpm dlx @kamod-ch/preactpress init my-guide --template guide",
    previewSrc: "/templates/guide.webp",
    demo: true,
  },
  {
    id: "component-library",
    name: "Component library",
    useCase: "Preact components",
    group: "Preact components",
    description:
      "A small UI kit with the component explorer, token preview, and generated component routes.",
    highlights: ["Component explorer", "Design tokens", "Prop search"],
    command: "pnpm dlx @kamod-ch/preactpress init my-ui --template component-library",
    previewSrc: "/templates/component-library.webp",
    demo: true,
  },
  {
    id: "product-docs",
    name: "Product docs",
    useCase: "Library / SDK",
    group: "Library and API",
    description: "Guides, concepts, FAQ, and changelog sections for a library or SDK.",
    highlights: ["Install panel", "Changelog section", "Edit on GitHub"],
    command: "pnpm dlx @kamod-ch/preactpress init my-product --template product-docs",
    previewSrc: "/templates/product-docs.webp",
    demo: true,
  },
  {
    id: "api-docs",
    name: "API reference",
    useCase: "Library and API",
    group: "Library and API",
    description: "API pages with MDX sections for signatures, parameters, and types.",
    highlights: ["OpenAPI-oriented pages", "MDX API helpers", "Heading links"],
    command: "pnpm dlx @kamod-ch/preactpress init my-api --template api-docs",
    previewSrc: "/templates/api-docs.webp",
    demo: true,
  },
  {
    id: "blog",
    name: "Blog",
    useCase: "Articles",
    group: "Articles",
    description: "RSS, tags, authors, and reading time on the blog theme.",
    highlights: ["RSS and sitemap", "Tag and author pages", "Reading time"],
    command: "pnpm dlx @kamod-ch/preactpress init my-blog --template blog",
    previewSrc: "/templates/blog.webp",
    demo: true,
  },
  {
    id: "magazine",
    name: "Magazine",
    useCase: "Articles",
    group: "Articles",
    description: "Editorial theme with article teasers and tag hubs.",
    highlights: ["Article teasers", "Tag hubs", "Content loader home"],
    command: "pnpm dlx @kamod-ch/preactpress init my-mag --template magazine",
    previewSrc: "/templates/magazine.webp",
    demo: true,
  },
  {
    id: "knowledge-base",
    name: "Knowledge base",
    useCase: "Help center",
    group: "Help center",
    description: "Search-first home, categories, and contact CTAs.",
    highlights: ["Search-first home", "Category hubs", "Contact CTAs"],
    command: "pnpm dlx @kamod-ch/preactpress init my-help --template knowledge-base",
    previewSrc: "/templates/knowledge-base.webp",
    demo: true,
  },
  {
    id: "saas-docs",
    name: "SaaS docs",
    useCase: "Help center",
    group: "Help center",
    description: "Onboarding, billing, roles, and troubleshooting pages.",
    highlights: ["Onboarding flow", "Admin role hints", "Troubleshooting"],
    command: "pnpm dlx @kamod-ch/preactpress init my-saas --template saas-docs",
    previewSrc: "/templates/saas-docs.webp",
    demo: true,
  },
  {
    id: "hono",
    name: "Product + Docs",
    useCase: "More starters",
    group: null,
    description: "A marketing landing page paired with a documentation area.",
    highlights: ["Custom layout", "Landing plus docs", "Locale demo"],
    command: "pnpm dlx @kamod-ch/preactpress init my-site --template hono",
    previewSrc: "/templates/hono.webp",
    demo: true,
  },
  {
    id: "default",
    name: "Minimal",
    useCase: "More starters",
    group: null,
    description: "Home, about, and one guide on the default theme.",
    highlights: ["Default theme", "Short file tree"],
    command: "pnpm dlx @kamod-ch/preactpress init my-site",
    previewSrc: "/templates/default.webp",
    demo: true,
  },
  {
    id: "versions",
    name: "Versions",
    useCase: "More starters",
    group: null,
    description:
      "Multi-version documentation. There is no separate live demo build for this starter.",
    highlights: ["Version switcher", "Current and archived"],
    command: "pnpm dlx @kamod-ch/preactpress init my-versions --template versions",
    previewSrc: "/templates/versions.webp",
    demo: false,
  },
  {
    id: "monorepo",
    name: "Monorepo",
    useCase: "More starters",
    group: null,
    description:
      "Docs inside a pnpm workspace. There is no separate live demo build for this starter.",
    highlights: ["Workspace packages", "Shared docs site"],
    command: "pnpm dlx @kamod-ch/preactpress init my-monorepo --template monorepo",
    previewSrc: "/templates/monorepo.webp",
    demo: false,
  },
];

function liveDemoHref(template: TemplateCard): string {
  if (!template.demo) return siteHref("/guide/templates");
  if (template.id === "docs") return siteHref("/");
  return siteHref(`/demos/${template.id}/`);
}

function TemplateCardView({ template }: { template: TemplateCard }) {
  return (
    <article class="pp-mkt-card pp-mkt-template" key={template.id}>
      {template.previewSrc ? (
        <a
          class="pp-mkt-template-preview-link"
          href={liveDemoHref(template)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <img
            class="pp-mkt-template-preview"
            src={siteHref(template.previewSrc)}
            alt={`${template.name} starter preview`}
            loading="eager"
            width={640}
            height={400}
          />
        </a>
      ) : null}
      <div class="pp-mkt-template-main">
        <div class="pp-mkt-template-body">
          <p class="pp-mkt-template-tag">{template.useCase}</p>
          <h3>{template.name}</h3>
          <p>{template.description}</p>
          <ul class="pp-mkt-template-highlights">
            {template.highlights.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div class="pp-mkt-template-actions">
          <CopyableCommand command={template.command} />
          <a
            class="pp-mkt-template-demo"
            href={liveDemoHref(template)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {template.demo ? "Open live demo →" : "Read the template guide →"}
          </a>
        </div>
      </div>
    </article>
  );
}

function GalleryGroup({ title, items }: { title: string; items: TemplateCard[] }) {
  const featured = items.length <= 2;
  return (
    <div class={`pp-mkt-gallery-group${featured ? " pp-mkt-gallery-group-featured" : ""}`}>
      <div class="pp-mkt-gallery-group-heading">
        <h3>{title}</h3>
        <p>
          {items.length} {items.length === 1 ? "starter" : "starters"}
        </p>
      </div>
      <div class="pp-mkt-card-grid pp-mkt-card-grid-starters">
        {items.map((template) => (
          <TemplateCardView key={template.id} template={template} />
        ))}
      </div>
    </div>
  );
}

export default function TemplateGallery() {
  return (
    <section class="pp-mkt-section" aria-labelledby="templates-title">
      <div class="pp-mkt-section-heading">
        <p class="pp-mkt-eyebrow">Template gallery</p>
        <h2 id="templates-title">Start with the shape of site you need</h2>
        <p>Five use cases are grouped below. The remaining starters stay in the gallery.</p>
        <p>
          <a class="pp-mkt-section-link" href={siteHref("/guide/templates")}>
            Compare all templates →
          </a>
        </p>
      </div>
      {groups.map((group) => (
        <GalleryGroup
          key={group}
          title={group}
          items={templates.filter((template) => template.group === group)}
        />
      ))}
      <GalleryGroup
        title="More starters"
        items={templates.filter((template) => template.group === null)}
      />
    </section>
  );
}
