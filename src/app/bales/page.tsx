import { BaleCatalogClient } from "@/components/site/bale-catalog-client";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { listProducts } from "@/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shop vintage bales" };

export default async function BalesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, { items }] = await Promise.all([searchParams, listProducts()]);
  const first = (key: string) => [params[key]].flat()[0] ?? "";
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="wrap rack">
        <BaleCatalogClient
          key={JSON.stringify(params)}
          bales={items}
          initialCategory={first("category")}
          initialTier={first("tier")}
          query={first("q")}
          savedOnly={first("saved") === "1"}
        />
      </main>
      <SiteFooter />
    </>
  );
}
