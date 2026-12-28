/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages */
import {
  Search,
  ShoppingBag,
  UserRound,
  LockKeyhole,
  Video,
} from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  INITIAL_BALE_CATALOG as seed,
  type BaleProduct as SeedProduct,
} from "../lib/catalog";
import {
  SUPPORTED_MARKETS,
  resolvePostalCode,
  type MarketQuoteResult,
  type DeliverySpeed,
} from "../lib/market-pricing";
import "./store.css";
import { Examples } from "./examples";
import { TestShop } from "./test-shop";

type Spec = Pick<
  SeedProduct,
  "weightKg" | "pieceCountMin" | "pieceCountMax"
> & {
  sku: string;
  price: number;
  category?: string;
  grade: string;
  defects?: string;
};
type BaleProduct = Omit<SeedProduct, "category" | "grade"> & {
  category: string;
  grade: string;
  defects?: string;
};
let products: BaleProduct[] = [];
const average = (p: BaleProduct) =>
  money((200 * p.exFactoryUsd) / (p.pieceCountMin + p.pieceCountMax));
function matches(p: BaleProduct, s?: Spec) {
  return (
    s &&
    s.sku === p.skuCode &&
    s.price === Math.round(p.exFactoryUsd * 100) &&
    s.weightKg === p.weightKg &&
    s.grade === p.grade &&
    s.pieceCountMin === p.pieceCountMin &&
    s.pieceCountMax === p.pieceCountMax &&
    (s.category || seed.find((item) => item.skuCode === s.sku)?.category) ===
      p.category &&
    s.defects === p.defects
  );
}

const path = location.pathname.replace(/\/$/, "") || "/";
const params = new URLSearchParams(location.search);
type Cart = Record<string, number>;
type Quote = Omit<MarketQuoteResult, "perPieceAvgMinor"> & {
  specs: (Spec & { unitPrice: number })[];
};
type Receipt = {
  id: string;
  email: string;
  member?: boolean;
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
    alert("Enable session storage to continue.");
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
function PackGallery({ pack }: { pack: BaleProduct }) {
  const [photo, setPhoto] = useState(pack.heroImage);
  const images = [...new Set([pack.heroImage, ...pack.galleryImages])];
  const descriptions: Record<string, string> = {
    "/images/hoodies-heavyweight-bale.jpg": "heavyweight hoodies beside a bale",
    "/images/hoodies-collegiate-stack.jpg": "stacks of folded hoodies",
    "/images/trousers-workwear-bale.jpg": "folded workwear trousers",
    "/images/denim-corduroy-stack.jpg": "denim and corduroy samples",
    "/images/cargo-fatigue-trousers.jpg": "cargo and fatigue trousers",
    "/images/grading-flatlay-measure.jpg": "garment measurement example",
    "/images/hero-bale-warehouse.jpg": "bales in the warehouse",
    "/images/inspection-video-still.jpg": "packing inspection example",
  };
  const description = (url: string) => descriptions[url] || pack.title;
  return (
    <figure className="packGallery">
      <img src={photo} alt={description(photo)} fetchPriority="high" />
      <figcaption>
        {images.map((src) => (
          <button
            key={src}
            aria-label={"Show " + description(src)}
            aria-pressed={src === photo}
            onClick={() => setPhoto(src)}
          >
            <img src={src} alt="" />
          </button>
        ))}
        <span>Sample photos. Pack contents vary.</span>
      </figcaption>
    </figure>
  );
}

function Shop({ add }: { add: (p: BaleProduct) => void }) {
  const active = products.find((p) => path === "/bales/" + p.slug);
  const [filters, setFilters] = useState(() => {
    const selected = new URLSearchParams();
    for (const name of ["category", "weight", "grade", "sort", "q"]) {
      const value = params.get(name);
      if (value) selected.set(name, value);
    }
    return selected;
  });
  function change(name: string, value: string) {
    const next = new URLSearchParams(filters);
    if (value) next.set(name, value);
    else next.delete(name);
    setFilters(next);
    history.replaceState(
      null,
      "",
      path === "/" ? "/?" + next + "#shop" : "/bales?" + next,
    );
  }
  const filter = filters.get("category") || "all";
  const terms = (filters.get("q") || "").trim().toLowerCase().split(/\s+/);
  const shown = products.filter(
    (p) =>
      terms.every((term) =>
        [p.title, p.skuCode, p.category, p.grade, p.weightKg + "kg", p.subtitle]
          .join(" ")
          .toLowerCase()
          .includes(term),
      ) &&
      (filter === "all" ||
        filter === p.category ||
        (filter === "trial" && p.weightKg <= 20)) &&
      (!filters.get("weight") ||
        p.weightKg === Number(filters.get("weight"))) &&
      (!filters.get("grade") || p.grade === filters.get("grade")),
  );
  if (filters.get("sort") === "price")
    shown.sort((a, b) => a.exFactoryUsd - b.exFactoryUsd);
  if (filters.get("sort") === "yield")
    shown.sort((a, b) => b.pieceCountMin - a.pieceCountMin);
  if (path === "/bales/examples") return <Examples />;
  if (path.startsWith("/bales/") && !active)
    return (
      <section>
        <h2>Pack unavailable</h2>
        <a href="/bales">Browse all packs</a>
      </section>
    );
  if (active)
    return (
      <section className="split product">
        <PackGallery pack={active} />
        <article>
          <a href={"/bales?" + filters}>← Collection</a>
          <h1>{active.title}</h1>
          {label(active)}
          <h2>US {money(active.exFactoryUsd * 100)} / pack</h2>
          <button disabled={!active.stockCount} onClick={() => add(active)}>
            {active.stockCount ? "Add to bag →" : "Sold out"}
          </button>
          <p className="yield">
            About {average(active)} per piece
            <br />
            <span>
              Based on the midpoint of the estimated count, before delivery and
              tax.
            </span>
          </p>
          <p>{active.subtitle}</p>
          <p>
            Delivery and tax estimated at checkout. Review the packing video
            before dispatch.
          </p>
          <details open>
            <summary>Condition & fit</summary>
            <p>
              <b>Wear & defects</b> ·{" "}
              {active.defects ||
                "No lot-specific notes yet. Wear may vary from piece to piece."}
            </p>
            <p>{active.fabricSpec}</p>
            <p>{active.inspectionNotes}</p>
            <small>Sample size mix · {active.skuCode}</small>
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
            <small>RealismThrift · Guangzhou</small>
            <h1>Vintage packs</h1>
            <p>
              Buy graded hoodies and trousers by the pack, from 15 to 45 kg.
              Compare estimated piece counts and prices.
            </p>
            <a className="btn" href="#shop">
              Shop the collection ↓
            </a>
            <a className="trialLink" href="/bales?category=trial">
              Start with 15–20 kg →
            </a>
          </div>
          <img
            fetchPriority="high"
            src="/images/hoodies-heavyweight-bale.jpg"
            alt="Graded heavyweight vintage hoodies"
          />
        </section>
      )}
      <section id="shop">
        <div className="shopHeading">
          <h2>Shop by the pack</h2>
          <label className="packSearch">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search packs"
              placeholder="Search packs by style, kg or SKU"
              value={filters.get("q") || ""}
              onChange={(e) => change("q", e.target.value)}
            />
          </label>
        </div>
        <nav aria-label="Collections">
          {Array.from(
            new Set(["all", ...products.map((p) => p.category), "trial"]),
          ).map((f) => {
            const next = new URLSearchParams(filters);
            next.set("category", f);
            return (
              <a key={f} aria-current={f === filter} href={"/bales?" + next}>
                {f}
              </a>
            );
          })}
        </nav>
        <div className="filters">
          <label>
            Weight
            <select
              value={filters.get("weight") || ""}
              onChange={(e) => change("weight", e.target.value)}
            >
              <option value="">All weights</option>
              {Array.from(new Set(products.map((p) => p.weightKg)))
                .sort((a, b) => a - b)
                .map((w) => (
                  <option key={w} value={w}>
                    {w} kg
                  </option>
                ))}
            </select>
          </label>
          <label>
            Condition
            <select
              value={filters.get("grade") || ""}
              onChange={(e) => change("grade", e.target.value)}
            >
              <option value="">All grades</option>
              {Array.from(new Set(products.map((p) => p.grade))).map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <label>
            Sort by
            <select
              value={filters.get("sort") || ""}
              onChange={(e) => change("sort", e.target.value)}
            >
              <option value="">Featured</option>
              <option value="price">Lowest price</option>
              <option value="yield">Most pieces (min.)</option>
            </select>
          </label>
          <a href="/bales">Clear filters</a>
        </div>
        <p className="results" role="status">
          {shown.length
            ? shown.length +
              (shown.length === 1 ? " pack" : " packs") +
              " · USD per pack · Shipping and tax estimated at checkout"
            : "No matching packs. Clear filters to see all sizes."}
        </p>
        <div className="grid">
          {shown.map((p) => (
            <article key={p.slug}>
              <a href={"/bales/" + p.slug + "?" + filters}>
                <div className="packPhoto">
                  <img src={p.heroImage} alt="" loading="lazy" />
                  <strong>{p.weightKg} kg</strong>
                </div>
                <h3>{p.title}</h3>
                <div className="packSpec">
                  {p.grade} · Est. {p.pieceCountMin}–{p.pieceCountMax} pieces
                </div>
                <strong>{money(p.exFactoryUsd * 100)} / pack</strong>
                <p className="unit">Est. {average(p)} / piece</p>
              </a>
              <button
                disabled={!p.stockCount}
                aria-label={
                  p.stockCount
                    ? "Add to bag: " + p.title
                    : "Sold out: " + p.title
                }
                onClick={() => add(p)}
              >
                {p.stockCount ? "Add to bag +" : "Sold out"}
              </button>
            </article>
          ))}
        </div>
        <p>
          <a href="/bales/examples">
            Compare pack sizes across 7 sample collections →
          </a>
        </p>
      </section>
    </>
  );
}
type Profile = { first: string; last: string; email: string };
const customer = read<Profile | null>("customer", null);
const profile = read<Profile | null>("profile", null);
const sample = { first: "Alex", last: "Morgan", email: "alex@example.com" };
const accountNext =
  params.get("next") === "checkout" ? "/checkout" : "/account";
function Account() {
  const register = path === "/account/register";
  const [person, setPerson] = useState(register ? sample : profile || sample);
  const [code, setCode] = useState("");
  const [error, fail] = useState("");
  const receipt = read<Receipt | null>("receipt", null);
  if (customer)
    return (
      <section className="profile">
        <small>My account</small>
        <h1>Welcome, {customer.first}</h1>
        <p>{customer.email}</p>
        <h2>Orders</h2>
        {receipt?.email === customer.email ? (
          <a className="row" href="/order">
            <strong>#{receipt.id}</strong>
            {money(
              receipt.quote.grandTotalMinor,
              receipt.quote.currency,
            )} · {receipt.status} →
          </a>
        ) : (
          <p>
            No orders yet. <a href="/bales">Browse the collection</a>
          </p>
        )}
        <button
          className="link"
          onClick={() => navigate("customer", null, "/account/login")}
        >
          Sign out
        </button>
      </section>
    );
  const swap =
    (register ? "/account/login" : "/account/register") +
    (accountNext === "/checkout" ? "?next=checkout" : "");
  return (
    <section className="auth split">
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          fail("");
          if (!code) {
            if (
              !register &&
              person.email !== profile?.email &&
              person.email !== sample.email
            )
              return fail("No account found in this tab. Create one first.");
            setCode(
              String(
                100000 +
                  (crypto.getRandomValues(new Uint32Array(1))[0] % 900000),
              ),
            );
            return;
          }
          if (new FormData(e.currentTarget).get("pin") !== code)
            return fail("That code doesn’t match. Please try again.");
          const next = register
            ? person
            : profile?.email === person.email
              ? profile
              : sample;
          sessionStorage.setItem("vintage:profile", JSON.stringify(next));
          navigate("customer", next, accountNext);
        }}
      >
        <small>Realism Thrift / Account</small>
        <h1>
          {code ? "Enter your code" : register ? "Create account" : "Sign in"}
        </h1>
        {code ? (
          <>
            <p>Confirm your sign-in for {person.email}.</p>
            <label>
              6-digit code
              <input
                name="pin"
                inputMode="numeric"
                required
                pattern="[0-9]{6}"
                maxLength={6}
              />
            </label>
            <details open>
              <summary>Preview inbox</summary>
              <p>
                Use <b>{code}</b> in this tab. No email was sent.
              </p>
            </details>
          </>
        ) : (
          <>
            <p>
              {register
                ? "Keep your order and packing review in one place."
                : "Track your order and review your pack before dispatch."}
            </p>
            {register && (
              <div className="two">
                {(["first", "last"] as const).map((k) => (
                  <label key={k}>
                    {k === "first" ? "First" : "Last"} name
                    <input
                      value={person[k]}
                      onChange={(e) =>
                        setPerson({ ...person, [k]: e.target.value })
                      }
                      required
                      pattern=".*\S.*"
                    />
                  </label>
                ))}
              </div>
            )}
            <label>
              Email address
              <input
                type="email"
                required
                value={person.email}
                onChange={(e) =>
                  setPerson({
                    ...person,
                    email: e.target.value.trim().toLowerCase(),
                  })
                }
              />
            </label>
            <p className="muted">
              Use sample details. This account stays in this tab.
            </p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button>
          {code
            ? "Verify & continue"
            : register
              ? "Create account"
              : "Continue"}
        </button>
        <a href={swap}>
          {register ? "Already registered? Sign in" : "Create account"}
        </a>
        {accountNext === "/checkout" && (
          <p>
            <a href="/checkout">Continue as guest</a>
          </p>
        )}
      </form>
      <img
        src="/images/hoodies-collegiate-stack.jpg"
        alt="Folded vintage sweatshirts"
      />
    </section>
  );
}
type BagProps = { cart: Cart; change: (c: Cart) => void };
function Contents({
  cart,
  change,
  compact = false,
  linePrice,
}: BagProps & { compact?: boolean; linePrice?: (p: BaleProduct) => string }) {
  return products
    .filter((p) => cart[p.skuCode] > 0)
    .map((p) => {
      const n = cart[p.skuCode];
      return (
        <div className="item" key={p.skuCode}>
          <a href={"/bales/" + p.slug}>
            <img src={p.heroImage} alt={p.title} />
          </a>
          <div>
            <strong>{p.title}</strong>
            <div className="muted">
              {p.weightKg} kg · {p.grade}
            </div>
            <div className="stepper">
              <button
                type="button"
                disabled={n === 1}
                aria-label={"Decrease " + p.title}
                onClick={() => change({ ...cart, [p.skuCode]: n - 1 })}
              >
                −
              </button>
              {n}
              <button
                type="button"
                aria-label={"Increase " + p.title}
                disabled={n >= p.stockCount}
                onClick={() => change({ ...cart, [p.skuCode]: n + 1 })}
              >
                +
              </button>
            </div>
            <button
              type="button"
              className="plain"
              onClick={() => change({ ...cart, [p.skuCode]: 0 })}
            >
              Remove
            </button>
          </div>
          {compact ? (
            linePrice && <b>{linePrice(p)}</b>
          ) : (
            <b>{money(n * p.exFactoryUsd * 100)}</b>
          )}
        </div>
      );
    });
}
function Bag(props: BagProps) {
  const subtotal = products.reduce(
    (n, p) => n + (props.cart[p.skuCode] || 0) * p.exFactoryUsd,
    0,
  );
  return (
    <section className="bag">
      <div className="row">
        <h1>Shopping bag</h1>
        <a href="/bales">Continue shopping</a>
      </div>
      {subtotal ? (
        <div className="columns">
          <article>
            <Contents {...props} />
          </article>
          <aside>
            <h2>Order summary</h2>
            <div className="row">
              Subtotal <b>USD {money(subtotal * 100)}</b>
            </div>
            <p>Shipping and tax are calculated at checkout.</p>
            <a className="btn" href="/checkout">
              Checkout →
            </a>
            <p className="muted">Review your pack on video before dispatch.</p>
          </aside>
        </div>
      ) : (
        <p>
          Your bag is empty. <a href="/bales">Find a pack →</a>
        </p>
      )}
    </section>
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

  const [declined, setDeclined] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ key: string; quote?: Quote }>();
  const lines = useMemo(
    () => products.filter((p) => cart[p.skuCode] > 0),
    [cart],
  );
  const q = new URLSearchParams({ country: market.code, zip, speed });
  for (const p of lines) q.append("item", p.skuCode + ":" + cart[p.skuCode]);
  const key = q.toString();
  const valid =
    resolvePostalCode(market.code, zip).valid &&
    lines.length > 0 &&
    /^[a-z0-9 -]{2,12}$/i.test(zip);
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
        const quote: Quote = await r.json();
        if (
          !(quote.grandTotalMinor > 0) ||
          quote.specs?.length !== lines.length ||
          quote.countryCode !== market.code ||
          quote.currency !== market.currency ||
          quote.selectedSpeed !== speed ||
          quote.pricesIncludeTax !== market.pricesIncludeTax ||
          !lines.every(
            (p, i) =>
              matches(p, quote.specs[i]) &&
              Number.isSafeInteger(quote.specs[i].unitPrice) &&
              quote.specs[i].unitPrice > 0,
          ) ||
          quote.productSubtotalMinor !==
            quote.specs.reduce(
              (sum, spec) => sum + spec.unitPrice * cart[spec.sku],
              0,
            ) ||
          quote.grandTotalMinor !==
            quote.productSubtotalMinor +
              quote.selectedShippingMinor +
              (quote.pricesIncludeTax ? 0 : quote.taxAmountMinor)
        )
          throw Error();
        if (!controller.signal.aborted) setResult({ key, quote });
      } catch {
        if (!controller.signal.aborted) setResult({ key });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [valid, key, lines, market, speed, cart, refresh]);
  const ready = valid && result?.key === key;
  const quote = ready ? result.quote : undefined;
  const price = (n: number) => money(n, market.currency);
  const total = quote ? price(quote.grandTotalMinor) : "—";
  const person = customer || sample;
  const zone =
    market.code === "US" ? "Brooklyn" : market.code === "GB" ? "London" : "";
  const covered = market.code === "US" || market.code === "GB";
  const [billing, setBilling] = useState(false);
  const [card, setCard] = useState("Visa");
  const [pending, setPending] = useState(false);
  const [email, setEmail] = useState(person.email);
  const [expanded, toggle] = useState(false);
  const count = lines.reduce((n, p) => n + cart[p.skuCode], 0);
  async function pay(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!quote || pending) return;
    setPending(true);
    try {
      const latest = await fetch("/api/preview-quote?" + key, {
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      });
      if (
        !latest.ok ||
        JSON.stringify(await latest.json()) !== JSON.stringify(quote)
      )
        throw Error();
    } catch {
      setResult(undefined);
      setRefresh((n) => n + 1);
      setPending(false);
      return;
    }
    setTimeout(() => {
      if (card !== "Visa") {
        setDeclined(true);
        setPending(false);
        return;
      }
      const receipt: Receipt = {
        id: "RT" + crypto.randomUUID().slice(0, 8).toUpperCase(),
        email,
        member: Boolean(customer),
        quote,
        cart,
        status: "paid",
      };
      sessionStorage.removeItem("vintage:bag");
      navigate("receipt", receipt, "/order");
    }, 650);
  }

  return (
    <div className="checkout">
      <div className="checkHead">
        <a className="brand" href="/">
          Realism Thrift
        </a>
        <a href="/cart" aria-label="Shopping bag">
          <ShoppingBag size={24} />
        </a>
      </div>
      <div className="columns">
        <form autoComplete="off" onSubmit={pay}>
          <fieldset disabled={pending}>
            <div className="heading">
              <h2>Contact</h2>
              {!customer && <a href="/account/login?next=checkout">Sign in</a>}
            </div>
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                readOnly={!!customer}
                required
              />
            </label>
            <p className="muted">
              Guest checkout available. Use sample contact and delivery details.
            </p>
            <h2>Delivery</h2>
            <label>
              Country / region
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
                  <option key={m.code} value={m.code}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="two">
              <label>
                First name
                <input required defaultValue={person.first} />
              </label>
              <label>
                Last name
                <input required defaultValue={person.last} />
              </label>
            </div>
            <label>
              Street address
              <input required defaultValue="12 Example Street" />
            </label>
            <input
              aria-label="Apartment"
              placeholder="Apartment, suite, etc. (optional)"
            />
            <div className="two" key={country}>
              <label>
                City
                <input
                  required
                  defaultValue={zone}
                  placeholder={covered ? "" : "City"}
                />
              </label>
              {market.code === "US" && (
                <label>
                  State
                  <input required defaultValue="New York" />
                </label>
              )}
              <label>
                {market.code === "US" ? "ZIP code" : "Postal code"}
                <input
                  aria-invalid={!valid}
                  value={zip}
                  onChange={(e) => setZip(e.currentTarget.value)}
                  maxLength={12}
                  required
                />
              </label>
            </div>
            {!valid && <p role="alert">Check your postal code.</p>}
            <label>
              WhatsApp number
              <input
                type="tel"
                required
                pattern="[+]?[0-9 ]{7,20}"
                defaultValue="+1 202 555 0142"
              />
            </label>
            <h2>Shipping method</h2>
            <div className="choices">
              {(["standard", "express"] as const).map((s) => (
                <label key={s}>
                  <input
                    type="radio"
                    name="delivery"
                    checked={speed === s}
                    onChange={() => setSpeed(s)}
                  />
                  <span>
                    {s === "standard" ? "Standard" : "Express"}
                    <em>
                      {s === "standard"
                        ? quote?.standardTransitLabel
                        : quote?.expressTransitLabel}
                    </em>
                  </span>
                  <b>
                    {quote
                      ? price(
                          s === "standard"
                            ? quote.shippingStandardMinor
                            : quote.shippingExpressMinor,
                        )
                      : "—"}
                  </b>
                </label>
              ))}
            </div>
            <h2>Payment</h2>
            <div className="pay">
              <div className="heading">
                <b>Credit card</b>
                <span className="logos">
                  VISA &nbsp; <i /> Mastercard
                </span>
              </div>
              <div className="pad">
                <label>
                  Saved test card
                  <select
                    value={card}
                    onChange={(e) => {
                      setCard(e.currentTarget.value);
                      setDeclined(false);
                    }}
                  >
                    <option value="Visa">Visa •••• 4242</option>
                    <option value="Mastercard">
                      Mastercard •••• 0002 (decline)
                    </option>
                  </select>
                </label>
                <div className="masked">
                  <span>
                    •••• &nbsp; •••• &nbsp; •••• &nbsp;{" "}
                    {card === "Visa" ? "4242" : "0002"}
                  </span>
                  <LockKeyhole size={16} />
                </div>
                <div className="two">
                  <div className="masked">12 / 30</div>
                  <div className="masked">•••</div>
                </div>
                <p className="muted">
                  Test payment only. No money will be taken. Card fields are
                  locked.
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={!billing}
                    onChange={() => setBilling(!billing)}
                  />
                  Use shipping address as billing address
                </label>
                {billing && (
                  <>
                    <label>
                      Billing address
                      <input required />
                    </label>
                    <div className="two">
                      <label>
                        City
                        <input required />
                      </label>
                      <label>
                        Postal code
                        <input required />
                      </label>
                    </div>
                    <label>
                      Country / region
                      <input required defaultValue={market.name} />
                    </label>
                  </>
                )}
              </div>
            </div>
            {refresh > 0 && (
              <p role="alert">
                We could not confirm the previous quote. Review the latest total
                before trying again.
              </p>
            )}
            {declined && (
              <p role="alert">
                Your card was declined. Choose another card and try again.
              </p>
            )}
            <button
              className="payNow"
              disabled={!ready || !result.quote || pending}
            >
              {pending
                ? "Processing…"
                : !valid
                  ? "Check your postal code"
                  : !ready
                    ? "Updating total…"
                    : !result.quote
                      ? "Quote unavailable"
                      : "Pay now · " + total}
            </button>
            <p className="muted">
              Test rates only. Duties and delivery terms are unconfirmed.{" "}
              <Video size={17} /> Your pack stays at the warehouse until you
              approve the video.
            </p>
          </fieldset>
        </form>
        <aside>
          <div className="summary">
            <button
              className="expand"
              aria-expanded={expanded}
              onClick={() => toggle(!expanded)}
            >
              Order summary ({count}) {expanded ? "−" : "+"}{" "}
              <strong>{total}</strong>
            </button>
            <div className={expanded ? "" : "collapsible"}>
              <div className="heading">
                <h2>Order summary</h2>
                <a href="/cart">Edit bag</a>
              </div>
              <fieldset disabled={pending}>
                <Contents
                  cart={cart}
                  change={change}
                  compact
                  linePrice={
                    quote
                      ? (p) =>
                          price(
                            quote.specs.find((spec) => spec.sku === p.skuCode)!
                              .unitPrice * cart[p.skuCode],
                          )
                      : undefined
                  }
                />
              </fieldset>
              <div className="row">
                Subtotal · {count} {count === 1 ? "pack" : "packs"}{" "}
                <span>{quote ? price(quote.productSubtotalMinor) : "—"}</span>
              </div>
              <div className="row">
                Shipping{" "}
                <span>{quote ? price(quote.selectedShippingMinor) : "—"}</span>
              </div>
              {quote && quote.remoteSurchargeMinor > 0 && (
                <p>
                  Includes {price(quote.remoteSurchargeMinor)} remote delivery
                  fee
                </p>
              )}
              <div className="row">
                {market.pricesIncludeTax ? "VAT included" : "Estimated tax"}{" "}
                <span>{quote ? price(quote.taxAmountMinor) : "—"}</span>
              </div>
              <div className="row grand">
                Total{" "}
                <strong>
                  <em>{market.currency}</em> {total}
                </strong>
              </div>
              {ready && !result.quote && (
                <p className="muted">
                  Live quote unavailable or pack details changed.{" "}
                  <a href="/cart">Refresh bag</a>
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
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
        <small>Order #{r.id}</small>
        <h1>
          {r.status === "paid"
            ? "Thank you for your order"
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
        <p>No payment was collected.</p>
        <a href="/bales">Keep shopping →</a>
      </article>
      <aside>
        {r.at ? (
          <>
            <h2>Approved for dispatch</h2>
            <p>{r.at}</p>
            {r.status === "approved" ? (
              <button onClick={() => update("shipped")}>
                View shipping update →
              </button>
            ) : (
              <>
                <h3>Tracking · GZ-{r.id}</h3>
                <p>Guangzhou → {r.quote.countryName}</p>
                <p>Your pack has left the warehouse.</p>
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
              Illustrative review clip. Watch to the end to unlock approval.
            </p>
            <label>
              <input
                type="checkbox"
                disabled={!watched}
                checked={checked}
                onChange={(e) => check(e.target.checked)}
              />{" "}
              I reviewed the clip and approve dispatch.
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
  const last = read<Receipt | null>("receipt", null);
  const receipt = last?.member && last.email !== customer?.email ? null : last;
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
  if (path === "/checkout" && Object.values(cart).some((n) => n > 0))
    return <Checkout cart={cart} change={set} />;
  return (
    <>
      <header>Preview · Sample packs and prices · No real payments</header>
      <main>
        <nav className="top">
          <a className="brand" href="/">
            Realism Thrift
          </a>
          <a href="/bales">Shop</a>
          <a className="minor" href="/guide">
            Buying guide
          </a>
          {receipt && <a href="/order">Order</a>}
          <a href={customer ? "/account" : "/account/login"}>
            <UserRound size={19} /> {customer ? "Account" : "Sign in"}
          </a>
          <a href="/cart">
            <ShoppingBag size={19} /> Bag (
            {Object.values(cart).reduce((a, b) => a + b, 0)})
          </a>
        </nav>
        {path.startsWith("/account") ? (
          <Account />
        ) : path === "/cart" || path === "/checkout" ? (
          <Bag cart={cart} change={set} />
        ) : path === "/order" || path.startsWith("/approve/") ? (
          receipt ? (
            <Order receipt={receipt} />
          ) : (
            <section>
              <h2>Your packing review will appear here after checkout.</h2>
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
                See the delivered price at checkout and review your pack before
                it ships.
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
                "/cart",
              )
            }
          />
        )}
        <footer>
          <a href="/test">Test checkout</a> · Realism Thrift · Retail &nbsp; /
          &nbsp; <a href="/bulk">Bulk orders</a> ·{" "}
          <a href="https://realismthrift.com/">RealismThrift wholesale ↗</a>
        </footer>
      </main>
    </>
  );
}
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
const root = createRoot(document.getElementById("root")!);
async function openShop() {
  if (path !== "/bales/examples") {
    root.render(<main role="status">Loading packs…</main>);
    const response = await fetch("/api/preview-catalog");
    if (!response.ok) throw Error();
    const specs: Spec[] = await response.json();
    products = seed.flatMap((p) => {
      const spec = specs.find((s) => s.sku === p.skuCode);
      if (!spec) return [];
      return [
        {
          ...p,
          ...spec,
          category: spec.category || p.category,
          exFactoryUsd: spec.price / 100,
        },
      ];
    });
    const bag = read<Cart>("bag", {});
    for (const sku of Object.keys(bag))
      if (!products.some((p) => p.skuCode === sku)) delete bag[sku];
    sessionStorage.setItem("vintage:bag", JSON.stringify(bag));
  }
  root.render(path === "/test" ? <TestShop packs={products} /> : <App />);
}
openShop().catch(() =>
  root.render(
    <main>
      <p role="alert">
        Pack details unavailable. <a href="">Try again</a>
      </p>
    </main>,
  ),
);
