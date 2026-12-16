/** @jsx h */
import { h } from "preact";
import { siteHref } from "./siteHref.ts";

const products = [
  { product: "PreactPress", components: "Preact + MDX" },
  { product: "VitePress", components: "Vue" },
  { product: "Docusaurus", components: "React" },
  { product: "Starlight", components: "Astro" },
];

export default function ComparisonTable() {
  return (
    <section class="pp-mkt-section" aria-labelledby="comparison-title">
      <div class="pp-mkt-section-heading">
        <p class="pp-mkt-eyebrow">Comparison</p>
        <h2 id="comparison-title">Component model</h2>
        <p>
          The column records the UI library each project documents with. It is not a benchmark. The{" "}
          <a href={siteHref("/guide/comparison")}>comparison guide</a> lists documented features the
          same way.
        </p>
      </div>
      <div class="pp-mkt-table-wrap">
        <table class="pp-mkt-table">
          <thead>
            <tr>
              <th scope="col">Product</th>
              <th scope="col">Components</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.product}>
                <th scope="row">{product.product}</th>
                <td>{product.components}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
