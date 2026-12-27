/* eslint-disable @next/next/no-html-link-for-pages -- standalone React preview */
// Illustrative weights and counts only. Never part of the SKU or price feed.
const examples = [
  ["Outerwear", "Workwear jackets", 45, 35, 55],
  ["Outerwear", "Cream jackets", 25, 25, 35],
  ["Tops", "Graphic tees", 45, 180, 270],
  ["Sweatshirts", "Heavyweight hoodies", 45, 65, 85],
  ["Sweatshirts", "Branded hoodies", 15, 20, 28],
  ["Denim", "Jeans", 45, 80, 120, "pairs"],
  ["Denim", "Denim jackets", 35, 45, 65],
  ["Tops", "Sportswear", 45, 65, 90],
  ["Tops", "Flannel & knitwear", 25, 50, 70],
  ["Mixed", "Adult & child mix", 45, 70, 90],
  ["Accessories", "Sneakers", 25, 25, 35, "pairs"],
  ["Accessories", "Shoulder bags", 45, 55, 80],
  ["Dresses", "Day dresses", 45, 95, 135],
  ["Dresses", "Occasion dresses", 45, 85, 120],
] as const;
export function Examples() {
  return (
    <section>
      <a href="/bales">← Shop packs</a>
      <h1>Pack size examples</h1>
      <p>
        These 14 examples illustrate how garment weight affects yield. They’re
        not for sale. Counts are estimates and don’t indicate stock or quality.
      </p>
      <div className="examples">
        {Array.from(new Set(examples.map(([group]) => group))).map((group) => (
          <article key={group}>
            <h2>{group}</h2>
            {examples
              .filter(([g]) => g === group)
              .map(([, name, kg, min, max, unit]) => (
                <p key={name}>
                  {name}
                  <small>
                    {kg} kg · {min}–{max} {unit || "pieces"}
                  </small>
                </p>
              ))}
          </article>
        ))}
      </div>
    </section>
  );
}
