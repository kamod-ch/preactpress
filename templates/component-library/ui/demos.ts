import type { ExplorerDemo } from "@preactpress/plugin-component-explorer";

const buttonSource = `import { Button } from "./ui/Button";

export function Example() {
  return <Button variant="default">Save</Button>;
}
`;

export const demos: ExplorerDemo[] = [
  {
    id: "Button",
    exportName: "Button",
    importSource: "./ui/Button",
    exampleHtml:
      '<button type="button" class="pp-explorer-preview" data-pp-explorer-preview data-variant="default">Save</button>',
    source: buttonSource,
    preview: { classProp: "variant", textProp: "children", booleanAttrs: ["disabled"] },
    controls: [
      {
        name: "variant",
        kind: "union",
        options: ["default", "outline", "ghost"],
        defaultPresent: true,
        defaultValue: "default",
      },
      { name: "disabled", kind: "boolean" },
      { name: "children", kind: "text", slot: true, defaultPresent: true, defaultValue: "Save" },
    ],
  },
  {
    id: "Input",
    exportName: "Input",
    importSource: "./ui/Input",
    exampleHtml:
      '<label>Email <input class="pp-explorer-preview" data-pp-explorer-preview placeholder="you@example.com" /></label>',
    source: `import { Input } from "./ui/Input";\n\nexport function Example() {\n  return <Input label="Email" placeholder="you@example.com" />;\n}\n`,
    preview: { textProp: "placeholder", textMode: "attribute", booleanAttrs: ["disabled"] },
    controls: [
      { name: "label", kind: "text", defaultPresent: true, defaultValue: "Email" },
      { name: "placeholder", kind: "text", defaultPresent: true, defaultValue: "you@example.com" },
      { name: "disabled", kind: "boolean" },
    ],
    a11y: { aria: "Associate the input with its label.", focus: "Native focus ring." },
  },
  {
    id: "Badge",
    exportName: "Badge",
    importSource: "./ui/Badge",
    exampleHtml: '<span class="pp-explorer-preview" data-pp-explorer-preview>New</span>',
    source: `import { Badge } from "./ui/Badge";\n\nexport function Example() {\n  return <Badge tone="info">New</Badge>;\n}\n`,
    controls: [
      {
        name: "tone",
        kind: "union",
        options: ["neutral", "info"],
        defaultPresent: true,
        defaultValue: "neutral",
      },
      { name: "children", kind: "text", slot: true, defaultPresent: true, defaultValue: "New" },
    ],
  },
  {
    id: "Card",
    exportName: "Card",
    importSource: "./ui/Card",
    exampleHtml: '<p class="pp-explorer-preview" data-pp-explorer-preview>Body</p>',
    source: `import { Card } from "./ui/Card";\n\nexport function Example() {\n  return <Card title="Title">Body</Card>;\n}\n`,
    controls: [
      { name: "title", kind: "text", defaultPresent: true, defaultValue: "Title" },
      { name: "children", kind: "text", slot: true, defaultPresent: true, defaultValue: "Body" },
    ],
  },
  {
    id: "Dialog",
    exportName: "Dialog",
    importSource: "./ui/Dialog",
    dialog: true,
    exampleHtml:
      '<button type="button" data-pp-dialog-open>Open dialog</button><dialog><p>Dialog content</p><button type="button" data-pp-dialog-close>Close</button></dialog>',
    source: `import { Dialog, DialogContent } from "./ui/Dialog";\n\nexport function Example() {\n  return <Dialog open><DialogContent>Dialog content</DialogContent></Dialog>;\n}\n`,
    controls: [
      { name: "open", kind: "boolean", defaultPresent: true, defaultValue: "true" },
      {
        name: "children",
        kind: "text",
        slot: true,
        defaultPresent: true,
        defaultValue: "Dialog content",
      },
    ],
    a11y: {
      keyboard: "Escape closes the native dialog.",
      aria: "The dialog is modal.",
      focus: "Focus returns to Open dialog.",
      slots: "children",
    },
  },
  {
    id: "DialogContent",
    exportName: "DialogContent",
    importSource: "./ui/Dialog",
    exampleHtml: '<div class="pp-explorer-preview" data-pp-explorer-preview>Dialog content</div>',
    source: `import { DialogContent } from "./ui/Dialog";\n\nexport function Example() {\n  return <DialogContent presentation="default">Dialog content</DialogContent>;\n}\n`,
    controls: [
      {
        name: "presentation",
        kind: "union",
        options: ["default", "sheet"],
        defaultPresent: true,
        defaultValue: "default",
      },
      {
        name: "children",
        kind: "text",
        slot: true,
        defaultPresent: true,
        defaultValue: "Dialog content",
      },
    ],
  },
  {
    id: "DialogTrigger",
    exportName: "DialogTrigger",
    importSource: "./ui/Dialog",
    exampleHtml:
      '<button type="button" class="pp-explorer-preview" data-pp-explorer-preview>Open</button>',
    source: `import { DialogTrigger } from "./ui/Dialog";\n\nexport function Example() {\n  return <DialogTrigger>Open</DialogTrigger>;\n}\n`,
    controls: [
      { name: "children", kind: "text", slot: true, defaultPresent: true, defaultValue: "Open" },
    ],
  },
];
