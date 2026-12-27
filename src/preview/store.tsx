/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages */
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  INITIAL_BALE_CATALOG as products,
  type BaleProduct,
} from "../lib/catalog";
import {
  SUPPORTED_MARKETS,
  calculateMarketQuote,
  type MarketQuoteResult,
  type DeliverySpeed,
} from "../lib/market-pricing";
import "./store.css";

const path = location.pathname.replace(/\/$/, "") || "/";
const params = new URLSearchParams(location.search);
type Cart = Record<string, number>;
type Quote = Omit<MarketQuoteResult, "perPieceAvgMinor">;
type Receipt = {
  id: string;
  cart: Cart;
  quote: Quote;
  status: "paid" | "hold" | "approved" | "shipped";
  at?: string;
};
function read<T>(key: string, fallback: T): T {
  try {
    return (
      JSON.parse(sessionStorage.getItem("vintage:" + key) || "null") ?? fallback
    );
  } catch {
    return fallback;
  }
}
function navigate(key: string, data: unknown, url: string) {
  try {
    sessionStorage.setItem("vintage:" + key, JSON.stringify(data));
    location.assign(url);
  } catch {
    alert("Allow session storage to try this demo.");
  }
}
const money = (n: number, c = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: c }).format(
    n / 100,
  );
const label = (p: BaleProduct) => (
  <small>
    {p.weightKg} kg · {p.grade} · Est. {p.pieceCountMin}–{p.pieceCountMax}{" "}
    pieces
  </small>
);
function Shop({ add }: { add: (p: BaleProduct) => void }) {
  const active = products.find((p) => path === "/bales/" + p.slug);
  const filter = params.get("category") || "all";
  const shown = products.filter(
    (p) => filter === "all" || filter === p.category || filter === p.tier,
  );
  if (active)
    return (
      <section className="split">
        <img src={active.heroImage} alt={active.title} />
        <article>
          <a href="/bales">← Collection</a>
          <h1>{active.title}</h1>
          {label(active)}
          <h2>US {money(active.exFactoryUsd * 100)}</h2>
          <p>{active.subtitle}</p>
          <button onClick={() => add(active)}>Add to bag →</button>
          <p>
            Delivery and tax estimated at checkout. Review the packing video
            before dispatch.
          </p>
          <details open>
            <summary>Condition & fit</summary>
            <p>{active.inspectionNotes}</p>
            {active.sizeDistribution.map((s) => (
              <div key={s.size}>
                {s.size} · {s.percent}% — {s.flatSpec}
              </div>
            ))}
          </details>
        </article>
      </section>
    );
  return (
    <>
      {path === "/" && (
        <section className="hero">
          <div>
            <small>Realism Thrift / Guangzhou</small>
            <h1>
              Vintage by
              <br />
              the bale.
            </h1>
            <p>
              Graded hoodies and trousers, packed in 15–45 kg lots. See your
              selection before it ships.
            </p>
            <a className="btn" href="#shop">
              Shop the collection ↓
            </a>
          </div>
          <img
            src="/images/hero-bale-warehouse.jpg"
            alt="Sorted garment bales"
          />
        </section>
      )}
      <section id="shop">
        <h2>Shop by the pack</h2>
        <nav>
          {["all", "hoodies", "trousers", "mixed", "trial"].map((f) => (
            <a
              key={f}
              aria-current={f === filter}
              href={"/bales?category=" + f}
            >
              {f}
            </a>
          ))}
        </nav>
        <p>USD per pack · Shipping and tax estimated at checkout</p>
        <div className="grid">
          {shown.map((p) => (
            <article key={p.slug}>
              <a href={"/bales/" + p.slug}>
                <img src={p.heroImage} alt={p.title} />
                {label(p)}
                <h3>{p.title}</h3>
              </a>
              <button onClick={() => add(p)}>
                Add to bag · {money(p.exFactoryUsd * 100)}
              </button>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
function Checkout({ cart, change }: { cart: Cart; change: (c: Cart) => void }) {
  const [country, setCountry] = useState(params.get("country") || "US");
  const market =
    SUPPORTED_MARKETS.find((m) => m.code === country) || SUPPORTED_MARKETS[0];
  const [zip, setZip] = useState(
    params.get("zip") || market.postalPlaceholder.split(" or ")[0],
  );
  const [speed, setSpeed] = useState<DeliverySpeed>(
    params.get("ship") === "air_ddp" ? "express" : "standard",
  );
  const [gateway, setGateway] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [result, setResult] = useState<{ key: string; quote?: Quote }>();
  const lines = products.filter((p) => cart[p.skuCode] > 0);
  const local = calculateMarketQuote({
    countryCode: market.code,
    postalCode: zip,
    speed,
    items: lines.map((p) => ({
      quantity: cart[p.skuCode],
      weightKg: p.weightKg,
      baseProductPriceUsdCents: p.exFactoryUsd * 100,
    })),
  });
  const q = new URLSearchParams({ country: market.code, zip, speed });
  for (const p of lines) q.append("item", p.skuCode + ":" + cart[p.skuCode]);
  const key = q.toString();
  const valid =
    local.postal.valid && lines.length > 0 && /^[a-z0-9 -]{2,12}$/i.test(zip);
  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/api/preview-quote?" + key, {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(7000),
          ]),
        });
        if (!r.ok) throw Error();
        const quote = await r.json();
        if (!(quote.grandTotalMinor > 0)) throw Error();
        if (!controller.signal.aborted) setResult({ key, quote });
      } catch {
        if (!controller.signal.aborted) setResult({ key });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [valid, key]);
  if (!lines.length)
    return (
      <section>
        <h1>Your bag is empty</h1>
        <a className="btn" href="/bales">
          Shop bales →
        </a>
      </section>
    );
  const ready = valid && result?.key === key;
  const quote = (ready && result.quote) || local;
  const price = (n: number) => money(n, quote.currency);
  const total = price(quote.grandTotalMinor);
  function pay() {
    if (!ready) return;
    const receipt: Receipt = {
      id: "DEMO-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
      quote,
      cart,
      status: "paid",
    };
    sessionStorage.removeItem("vintage:bag");
    navigate("receipt", receipt, "/order");
  }
  return (
    <section>
      <small>Bag / Delivery / Card / Review</small>
      <h1>{gateway ? "Card simulator" : "Checkout"}</h1>
      <div className="split">
        <article>
          {gateway ? (
            <>
              <button className="link" onClick={() => setGateway(false)}>
                ← Edit order
              </button>
              <div className="card">
                TEST CARD <h2>•••• &nbsp; •••• &nbsp; •••• &nbsp; 4242</h2> ALEX
                SAMPLE &nbsp; / &nbsp; 12 / 30
              </div>
              <p>
                This simulates a hosted payment. No funds move and no card data
                is collected.
              </p>
              {declined && (
                <p role="alert">
                  Card declined. No order created. Retry with the test card.
                </p>
              )}
              <button disabled={!ready} onClick={pay}>
                {declined ? "Retry" : "Pay"} {total} · Demo
              </button>
              <button className="link" onClick={() => setDeclined(true)}>
                Simulate decline
              </button>
            </>
          ) : (
            <>
              <h2>01 &nbsp; Your bag</h2>
              {lines.map((p) => (
                <div className="line" key={p.slug}>
                  <img src={p.heroImage} alt="" />
                  <div>
                    <strong>{p.title}</strong>
                    {label(p)}
                    <button
                      className="qty"
                      aria-label={"Remove one " + p.title}
                      onClick={() =>
                        change({ ...cart, [p.skuCode]: cart[p.skuCode] - 1 })
                      }
                    >
                      −
                    </button>{" "}
                    {cart[p.skuCode]}{" "}
                    <button
                      className="qty"
                      aria-label={"Add one " + p.title}
                      disabled={cart[p.skuCode] >= p.stockCount}
                      onClick={() =>
                        change({ ...cart, [p.skuCode]: cart[p.skuCode] + 1 })
                      }
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
              <a href="/bales">+ Add another pack</a>
              <h2>02 &nbsp; Delivery</h2>
              <p>
                Sample recipient · Alex Sample
                <br />
                alex@example.com · WhatsApp +1 202 555 0142
                <br />
                12 Example Street · Use a sample postcode only.
              </p>
              <label>
                Destination
                <select
                  value={market.code}
                  onChange={(e) => {
                    setCountry(e.target.value);
                    setZip(
                      SUPPORTED_MARKETS.find(
                        (m) => m.code === e.target.value,
                      )!.postalPlaceholder.split(" or ")[0],
                    );
                  }}
                >
                  {SUPPORTED_MARKETS.map((m) => (
                    <option value={m.code} key={m.code}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                ZIP / postal code
                <input
                  maxLength={12}
                  autoComplete="off"
                  value={zip}
                  onChange={(e) => setZip(e.target.value)}
                />
              </label>
              {!valid && <p role="alert">Check your postal code.</p>}
              {(["standard", "express"] as const).map((s) => (
                <label className="option" key={s}>
                  <input
                    type="radio"
                    checked={speed === s}
                    onChange={() => setSpeed(s)}
                  />
                  {s} ·{" "}
                  {price(
                    s === "standard"
                      ? quote.shippingStandardMinor
                      : quote.shippingExpressMinor,
                  )}
                  <small>
                    {s === "standard"
                      ? quote.standardTransitLabel
                      : quote.expressTransitLabel}
                  </small>
                </label>
              ))}
            </>
          )}
        </article>
        <aside>
          <small>
            {ready
              ? result.quote
                ? "Vendure · Sample quote"
                : "Offline · Local estimate"
              : "Updating estimate…"}
          </small>
          <h2>Order summary</h2>
          {[
            ["Packs", quote.productSubtotalMinor],
            ["Delivery", quote.selectedShippingMinor],
            [
              quote.pricesIncludeTax ? "Included VAT" : quote.taxLabel,
              quote.taxAmountMinor,
            ],
          ].map(([k, v]) => (
            <p className="row" key={k}>
              {k}
              <b>{price(Number(v))}</b>
            </p>
          ))}
          {quote.remoteSurchargeMinor > 0 && (
            <p>
              Remote area fee included · {price(quote.remoteSurchargeMinor)}
            </p>
          )}
          <h3 className="row">
            Total · {quote.currency}
            <span>{valid ? total : "—"}</span>
          </h3>
          {!gateway && (
            <button
              disabled={!ready}
              onClick={() => {
                setGateway(true);
                scrollTo(0, 0);
              }}
            >
              Continue to card →
            </button>
          )}
          <p>
            Demo rates only. The warehouse waits for your video approval before
            shipping.
          </p>
        </aside>
      </div>
    </section>
  );
}
function Order({ receipt: r }: { receipt: Receipt }) {
  const [watched, watch] = useState(false);
  const [checked, check] = useState(false);
  function update(status: Receipt["status"]) {
    if (status === "approved" && (!watched || !checked)) return;
    if (status === "shipped" && r.status !== "approved") return;
    navigate(
      "receipt",
      {
        ...r,
        status,
        at: status === "approved" ? new Date().toISOString() : r.at,
      },
      "/order",
    );
  }
  return (
    <section className="split">
      <article>
        <small>Sample receipt / {r.id}</small>
        <h1>
          {r.status === "paid"
            ? "Payment simulated"
            : r.status === "hold"
              ? "Shipment on hold"
              : r.status === "approved"
                ? "Packing approved"
                : "In transit"}
        </h1>
        {products
          .filter((p) => r.cart[p.skuCode])
          .map((p) => (
            <p key={p.slug}>
              {r.cart[p.skuCode]} × {p.title}
            </p>
          ))}
        <h2>{money(r.quote.grandTotalMinor, r.quote.currency)}</h2>
        {r.quote.countryName} · {r.quote.selectedSpeed} · Test card 4242
        <p>No charge. This receipt stays in this tab until replaced.</p>
        <a href="/bales">Keep shopping →</a>
      </article>
      <aside>
        {r.at ? (
          <>
            <h2>Approved for dispatch</h2>
            <p>{r.at}</p>
            {r.status === "approved" ? (
              <button onClick={() => update("shipped")}>
                Simulate dispatch →
              </button>
            ) : (
              <>
                <h3>Tracking · DEMO-GZ-001</h3>
                <p>Guangzhou → {r.quote.countryName}</p>
                <p>Sample carrier picked up your packs.</p>
              </>
            )}
          </>
        ) : (
          <>
            <h2>Review before shipping</h2>
            <video
              src="/sample.mp4"
              onEnded={() => watch(true)}
              controls
              playsInline
              muted
            />
            <p>
              Illustrative photo sequence only. Watch to the end to unlock
              approval.
            </p>
            <label>
              <input
                type="checkbox"
                disabled={!watched}
                checked={checked}
                onChange={(e) => check(e.target.checked)}
              />{" "}
              I reviewed the sample and approve dispatch.
            </label>
            <button disabled={!checked} onClick={() => update("approved")}>
              Approve packing
            </button>
            {r.status === "paid" ? (
              <button className="link" onClick={() => update("hold")}>
                Report an issue
              </button>
            ) : (
              <p>Dispatch paused. Review again to release the hold.</p>
            )}
          </>
        )}
      </aside>
    </section>
  );
}
function App() {
  const receipt = read<Receipt | null>("receipt", null);
  const [cart, set] = useState<Cart>(() => {
    const bag = read<Cart>("bag", {});
    const p = products.find((p) => p.slug === params.get("slug"));
    if (path === "/checkout" && p)
      bag[p.skuCode] = Math.min(
        p.stockCount,
        Math.max(1, parseInt(params.get("qty") || "1") || 1),
      );
    return bag;
  });
  useEffect(() => {
    sessionStorage.setItem("vintage:bag", JSON.stringify(cart));
  }, [cart]);
  return (
    <>
      <header>SHOPPING DEMO · No real payments or orders</header>
      <main>
        <nav>
          <a className="brand" href="/">
            Realism Thrift
          </a>
          <a href="/bales">Shop</a>
          <a href="/guide">Guide</a>
          {receipt && <a href="/order">Order</a>}
          <a href="/checkout">
            Bag ({Object.values(cart).reduce((a, b) => a + b, 0)})
          </a>
        </nav>
        {path === "/checkout" ? (
          <Checkout cart={cart} change={set} />
        ) : path === "/order" || path.startsWith("/approve/") ? (
          receipt ? (
            <Order receipt={receipt} />
          ) : (
            <section>
              <h2>Place a demo order to preview inspection.</h2>
              <a href="/bales">Shop now →</a>
            </section>
          )
        ) : path === "/guide" || path === "/bulk" ? (
          <section className="split">
            <img
              src="/images/grading-flatlay-measure.jpg"
              alt="Grading and measuring vintage garments"
            />
            <article>
              <h1>Buying by weight</h1>
              <p>
                Start with a 15–20 kg trial pack, choose a 25 kg style mix or
                stock up with 45 kg. Piece counts are estimates. Check the
                garment measurements and condition on each listing.
              </p>
              <p>
                Try delivery estimates, a simulated card payment and packing
                review in this tab.
              </p>
              <a className="btn" href="/bales">
                Shop packs →
              </a>
              <p>
                For 200 kg or more, visit our{" "}
                <a href="https://realismthrift.com/">wholesale team ↗</a>.
              </p>
            </article>
          </section>
        ) : (
          <Shop
            add={(p) =>
              navigate(
                "bag",
                {
                  ...cart,
                  [p.skuCode]: Math.min(
                    p.stockCount,
                    (cart[p.skuCode] || 0) + 1,
                  ),
                },
                "/checkout",
              )
            }
          />
        )}
        <footer>
          Realism Thrift · Retail &nbsp; / &nbsp;{" "}
          <a href="/bulk">Bulk orders</a> ·{" "}
          <a href="https://realismthrift.com/">Our wholesale site ↗</a>
        </footer>
      </main>
    </>
  );
}
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
createRoot(document.getElementById("root")!).render(<App />);
