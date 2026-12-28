/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages */
import { useEffect, useState, useRef } from "react";
import type { BaleProduct } from "../lib/catalog";

import {
  SUPPORTED_MARKETS,
  getMarketByCountry,
  resolvePostalCode,
  formatCurrencyMinor,
  type DeliverySpeed,
  type SupportedCurrency,
} from "../lib/market-pricing";

type Pack = Pick<BaleProduct, "skuCode" | "heroImage" | "title" | "weightKg">;
type Delivery = {
  countryCode: string;
  postalCode: string;
  speed: DeliverySpeed;
};
type Line = { sku: string; quantity: number };
type Order = Delivery & {
  code: string;
  state: string;
  currency: SupportedCurrency;
  pricesIncludeTax: boolean;
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  inspection?: { version: number; expired: boolean; expires: string };
  originalTotal?: number;
  coupon?: { code: string; amount: number };
  refunds?: { state: string; total: number }[];
  items: (Line & { unitPrice: number; stock: number })[];
};
type Account = { cart: Order | null; orders: Order[] };
type Access = { session: string; username: string };
const storageKey = "vintage:test-session";
const defaults: Delivery = {
  countryCode: "US",
  postalCode: "90210",
  speed: "standard",
};

function restoreSession(): Access | null {
  try {
    // Retire the pre-Access session, which stored a staging credential.
    sessionStorage.removeItem("vintage:test-access");
    return JSON.parse(sessionStorage.getItem(storageKey) || "null");
  } catch {
    return null;
  }
}

function money(order: Order, amount: number) {
  return formatCurrencyMinor(amount, order.currency, 2);
}

function Totals({
  order,
  history = false,
}: {
  order: Order;
  history?: boolean;
}) {
  return (
    <div className="testTotals">
      {order.coupon && (
        <p className="row">
          Discount · {order.coupon.code}
          <span>−{money(order, order.coupon.amount)}</span>
        </p>
      )}
      {order.state !== "Cancelled" && (
        <>
          <p className="row">
            {order.coupon ? "After discount" : "Subtotal"}{" "}
            <span>{money(order, order.subtotal)}</span>
          </p>
          <p className="row">
            {order.speed === "express" ? "Express" : "Standard"} delivery
            <span>{money(order, order.shipping)}</span>
          </p>
          <p className="row">
            {order.pricesIncludeTax ? "VAT included" : "Sales tax"}
            <span>{money(order, order.tax)}</span>
          </p>
        </>
      )}
      <p className="row">
        {history ? "Original total" : "Delivered total"}
        <strong>
          {order.currency} {money(order, order.originalTotal ?? order.total)}
        </strong>
      </p>
    </div>
  );
}

async function request<T = Account & { session?: string }>(
  { session }: Access,
  action: string,
  fields: Record<string, unknown>,
): Promise<T> {
  const response = await fetch("/test/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-test-session": session,
    },
    body: JSON.stringify({ action, ...fields }),
    redirect: "error",
    credentials: "same-origin",
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw response.status;
  return response.json();
}

type Evidence = { photo: string; video: string; consent: string; text: string };
function Inspection({
  order,
  access,
  run,
  busy,
}: {
  order: Order;
  access: Access;
  run: (action: string, fields: Record<string, unknown>) => Promise<void>;
  busy: boolean;
}) {
  const [media, setMedia] = useState<Evidence>();
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const { code, inspection, state } = order;
  if (!inspection) return null;
  const { version, expires } = inspection;
  const pending = state === "AwaitingBuyerApproval";
  return (
    <div>
      <p>
        Inspection v{version}
        {state === "Shipped" && " · Simulated tracking TEST-" + code}
      </p>
      {pending &&
        (inspection.expired ? (
          <p>Review expired. A new inspection is needed.</p>
        ) : (
          <>
            <p>Review all bales by {new Date(expires).toUTCString()}.</p>
            {!media ? (
              <button
                disabled={loading || busy}
                onClick={async () => {
                  setLoading(true);
                  try {
                    setMedia(
                      await request<Evidence>(access, "review", {
                        code,
                        version,
                      }),
                    );
                    setMessage("");
                  } catch {
                    setMessage("Review unavailable. Refresh your orders.");
                  } finally {
                    setLoading(false);
                  }
                }}
              >
                Review photo and video
              </button>
            ) : (
              <>
                <img
                  style={{ width: "100%", height: "auto" }}
                  src={media.photo}
                  alt={"Inspection for order " + code}
                />
                <video
                  style={{ width: "100%" }}
                  controls
                  playsInline
                  src={media.video}
                />
                <p>{media.text}</p>
                <button
                  disabled={busy}
                  onClick={() =>
                    run("approve", { code, version, consent: media.consent })
                  }
                >
                  Approve v{version} for shipment
                </button>
                <button
                  disabled={busy}
                  onClick={() => run("dispute", { code, version })}
                >
                  Request reinspection
                </button>
              </>
            )}
            <span role="status">{message}</span>
          </>
        ))}
    </div>
  );
}

export function TestShop({ packs }: { packs: Pack[] }) {
  const [access, setAccess] = useState<Access | null>(restoreSession);
  const [account, setAccount] = useState<Account | null>(null);
  const [busy, setBusy] = useState(Boolean(access));
  const [error, setError] = useState("");
  const [register, setRegister] = useState(true);
  const [coupon, setCoupon] = useState("");
  const [selection, setSelection] = useState("");
  const [draft, setDraft] = useState<Delivery | null>(null);
  const cart = account?.cart;
  const { countryCode, postalCode, speed } = draft ?? cart ?? defaults;
  const delivery = { countryCode, postalCode, speed };
  const postal = resolvePostalCode(countryCode, postalCode);
  const items =
    cart?.items.map(({ sku, quantity }) => ({ sku, quantity })) ?? [];
  const pack = packs.find((p) => p.skuCode === selection) ?? packs[0];
  const selectedItem = cart?.items.find((item) => item.sku === pack?.skuCode);
  const current =
    cart &&
    cart.countryCode === countryCode &&
    cart.postalCode === postalCode &&
    cart.speed === speed;

  function updateDelivery(next: Delivery) {
    setDraft(next);
    if (cart && resolvePostalCode(next.countryCode, next.postalCode).valid) {
      void run("cart", { ...next, items });
    }
  }

  function changeQuantity(sku: string, quantity: number) {
    const next = items.map((item) =>
      item.sku === sku ? { sku, quantity } : item,
    );
    if (!items.some((item) => item.sku === sku)) next.push({ sku, quantity });
    void run("cart", {
      ...delivery,
      items: next.filter((item) => item.quantity > 0),
    });
  }

  function forget() {
    sessionStorage.removeItem(storageKey);
    setAccess(null);
    setAccount(null);
    setSelection("");
    setCoupon("");
    setDraft(null);
    setError("");
    setRegister(false);
  }

  async function run(
    action: string,
    fields: Record<string, unknown> = {},
    auth = access,
  ) {
    if (!auth) return;
    setBusy(true);
    setError("");
    try {
      const result = await request(
        auth,
        action,
        action === "cart" || action === "pay"
          ? { coupon: cart?.coupon?.code, ...fields }
          : fields,
      );
      if (action === "cart") setCoupon("");
      if (!auth.session) {
        if (!result.session) throw 401;
        const next = { ...auth, session: result.session };
        sessionStorage.setItem(storageKey, JSON.stringify(next));
        setAccess(next);
      }
      setAccount(result);
      setDraft(result.cart || action === "status" ? null : delivery);
    } catch (status) {
      if (!auth.session) {
        setError(
          "Check your test credentials. If already registered, sign in.",
        );
      } else if (status === 401 || status === 403) {
        forget();
        setError("Access expired or denied. Sign in again.");
      } else if (status === 409 && action === "cart" && fields.coupon) {
        setError(
          "Couldn’t apply this code. Check the code, delivery country and bag.",
        );
      } else if (status === 409) {
        setAccount(null);
        setError(
          "The order, inspection or price changed. Refresh cart and orders to review the latest details.",
        );
      } else {
        setAccount(null);
        setError(
          "Couldn’t confirm the latest cart or orders. Refresh before trying again.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  const initial = useRef(access);
  useEffect(() => {
    const savedAccess = initial.current;
    if (!savedAccess) return;
    let active = true;
    request(savedAccess, "status", {})
      .then((result) => {
        if (active) setAccount(result);
      })
      .catch(() => {
        if (active)
          setError("Refresh to retry or clear this session to sign in again.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <header>
        Staging · Simulated payments · No charges, emails or deliveries
      </header>
      <main>
        <nav className="top">
          <a className="brand" href="/">
            Realism Thrift
          </a>
          <a href="/bales">Back to shop</a>
          {access && (
            <button disabled={busy} className="plain" onClick={forget}>
              Clear this session
            </button>
          )}
        </nav>
        {!access ? (
          <section className="auth split">
            <form
              autoComplete="off"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const username = String(form.get("username"));
                void run(
                  register ? "register" : "login",
                  { username, password: String(form.get("password")) },
                  {
                    username,
                    session: "",
                  },
                );
              }}
            >
              <h1>Test checkout</h1>
              <p>
                Use a made-up username and a unique test password. Test accounts
                and orders are saved on the staging server. Never enter personal
                details.
              </p>
              <fieldset disabled={busy}>
                <label>
                  Test username (4–24 lowercase letters or digits)
                  <input
                    name="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    pattern="[a-z0-9]{4,24}"
                    maxLength={24}
                  />
                </label>
                <label>
                  Test password (12–64 characters)
                  <input
                    name="password"
                    type="password"
                    autoComplete={
                      register ? "new-password" : "current-password"
                    }
                    minLength={12}
                    maxLength={64}
                    required
                  />
                </label>
                {error && <p role="alert">{error}</p>}
                <button>
                  {busy
                    ? "Checking access…"
                    : register
                      ? "Create test account"
                      : "Sign in"}
                </button>
                <button
                  type="button"
                  className="plain"
                  onClick={() => {
                    setRegister(!register);
                    setError("");
                  }}
                >
                  {register
                    ? "Already registered? Sign in"
                    : "Create a test account"}
                </button>
              </fieldset>
            </form>
            <img
              src="/images/hoodies-collegiate-stack.jpg"
              alt="Folded vintage sweatshirts"
            />
          </section>
        ) : (
          <section className="bag testBag">
            <h1>Test checkout</h1>
            <div className="row">
              <span>{access.username}@example.invalid</span>
              <button
                className="plain"
                disabled={busy}
                onClick={() => run("status")}
              >
                Refresh cart and orders
              </button>
            </div>
            <div className="testStatus" role="status">
              {busy
                ? "Updating your test account…"
                : cart && current
                  ? `Bag ${cart.code} · ${cart.currency} ${money(cart, cart.total)}`
                  : null}
            </div>
            {error && <p role="alert">{error}</p>}
            {account && (
              <fieldset className="columns" disabled={busy} aria-busy={busy}>
                <article>
                  <h2>Your test bag</h2>
                  <label>
                    Destination
                    <select
                      name="countryCode"
                      value={countryCode}
                      onChange={(event) => {
                        const market = getMarketByCountry(event.target.value);
                        updateDelivery({
                          countryCode: market.code,
                          postalCode:
                            market.code === "US"
                              ? "90210"
                              : market.code === "GB"
                                ? "SW1A 1AA"
                                : market.postalPlaceholder,
                          speed,
                        });
                      }}
                    >
                      {SUPPORTED_MARKETS.map((market) => (
                        <option key={market.code} value={market.code}>
                          {market.name} · {market.currency}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="two">
                    <label>
                      Sample postal code
                      <input
                        name="postalCode"
                        autoComplete="off"
                        maxLength={10}
                        value={postalCode}
                        aria-invalid={!postal.valid}
                        aria-describedby={
                          !postal.valid ? "postalError" : undefined
                        }
                        onChange={(event) =>
                          setDraft({
                            ...delivery,
                            postalCode: event.target.value,
                          })
                        }
                      />
                    </label>
                    <label>
                      Delivery
                      <select
                        name="speed"
                        value={speed}
                        onChange={(event) =>
                          updateDelivery({
                            ...delivery,
                            speed: event.target.value as DeliverySpeed,
                          })
                        }
                      >
                        <option value="standard">Standard</option>
                        <option value="express">Express</option>
                      </select>
                    </label>
                  </div>
                  {!postal.valid && (
                    <p id="postalError" role="alert">
                      {postal.error || "Enter a sample postal code."}
                    </p>
                  )}
                  <p className="muted">
                    We use a sample address and WhatsApp number. Use test data
                    only.
                  </p>
                  {pack && (
                    <>
                      <label>
                        Choose a pack
                        <select
                          name="sku"
                          value={pack.skuCode}
                          onChange={(e) => setSelection(e.target.value)}
                        >
                          {packs.map((p) => (
                            <option key={p.skuCode} value={p.skuCode}>
                              {p.skuCode} · {p.weightKg} kg · {p.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        disabled={
                          !postal.valid ||
                          (!!selectedItem &&
                            selectedItem.quantity >=
                              Math.min(99, selectedItem.stock))
                        }
                        onClick={() =>
                          changeQuantity(
                            pack.skuCode,
                            (selectedItem?.quantity ?? 0) + 1,
                          )
                        }
                      >
                        Add to bag and get total
                      </button>
                    </>
                  )}
                  {!cart && (
                    <p>
                      {pack ? "Your bag is empty." : "No test packs available."}
                    </p>
                  )}
                  {cart?.items.map(({ sku, quantity, stock, unitPrice }) => {
                    const product = packs.find((p) => p.skuCode === sku);
                    return (
                      <div className="item" key={sku}>
                        {product && <img src={product.heroImage} alt="" />}
                        <div>
                          <strong>{product?.title ?? sku}</strong>
                          <small>
                            {sku} · {stock} available
                          </small>
                          {current && (
                            <div className="heading">
                              <span>
                                {money(cart, unitPrice)} × {quantity}
                              </span>
                              <b>{money(cart, unitPrice * quantity)}</b>
                            </div>
                          )}
                          <div className="stepper">
                            <button
                              aria-label={`Decrease ${sku}`}
                              disabled={!postal.valid}
                              onClick={() => changeQuantity(sku, quantity - 1)}
                            >
                              −
                            </button>
                            <span>{quantity}</span>
                            <button
                              aria-label={`Increase ${sku}`}
                              disabled={
                                !postal.valid || quantity >= Math.min(stock, 99)
                              }
                              onClick={() => changeQuantity(sku, quantity + 1)}
                            >
                              +
                            </button>
                          </div>
                          <button
                            className="plain"
                            aria-label={`Remove ${sku}`}
                            disabled={!postal.valid}
                            onClick={() => changeQuantity(sku, 0)}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {cart && (
                    <>
                      <button
                        className={current ? "plain" : "payNow"}
                        disabled={!postal.valid}
                        onClick={() => updateDelivery(delivery)}
                      >
                        Recalculate total
                      </button>
                      {current && (
                        <>
                          {cart.coupon ? (
                            <button
                              className="plain"
                              onClick={() =>
                                run("cart", { ...delivery, items, coupon: "" })
                              }
                            >
                              Remove discount
                            </button>
                          ) : (
                            <>
                              <label>
                                Discount code
                                <input
                                  name="coupon"
                                  maxLength={64}
                                  value={coupon}
                                  onChange={(e) => setCoupon(e.target.value)}
                                />
                              </label>
                              <button
                                className="plain"
                                disabled={!coupon.trim()}
                                onClick={() =>
                                  run("cart", {
                                    ...delivery,
                                    items,
                                    coupon: coupon.trim(),
                                  })
                                }
                              >
                                Apply code
                              </button>
                            </>
                          )}
                          <Totals order={cart} />
                          <button
                            className="payNow"
                            disabled={cart.items.some(
                              (item) => item.stock < item.quantity,
                            )}
                            onClick={() =>
                              run("pay", {
                                ...delivery,
                                items,
                                code: cart.code,
                                total: cart.total,
                              })
                            }
                          >
                            Simulate payment of {money(cart, cart.total)}
                          </button>
                        </>
                      )}
                    </>
                  )}
                </article>
                <aside>
                  <h2>Test order history</h2>
                  {account.orders.length === 0 && (
                    <p>Paid test orders will appear here.</p>
                  )}
                  {account.orders.map((order) => (
                    <article key={order.code}>
                      <p className="row">
                        <strong>#{order.code}</strong>
                        {order.state.replace(/([a-z])([A-Z])/g, "$1 $2")}
                      </p>
                      <small>
                        {getMarketByCountry(order.countryCode).name} ·{" "}
                        {order.postalCode}
                      </small>
                      {order.items.map((item) => (
                        <p className="heading" key={item.sku}>
                          <span>
                            {item.sku} × {item.quantity}
                            <small>{item.stock} available</small>
                          </span>
                          <b>{money(order, item.unitPrice * item.quantity)}</b>
                        </p>
                      ))}
                      <Totals order={order} history />
                      {access && (
                        <Inspection
                          key={order.inspection?.version}
                          order={order}
                          access={access}
                          run={run}
                          busy={busy}
                        />
                      )}
                      {order.state === "Cancelled" && (
                        <small>
                          Vendure total after cancellation ·{" "}
                          {money(order, order.total)}. No charge.
                        </small>
                      )}
                      {order.refunds?.map((refund, i) => (
                        <p className="row" key={i}>
                          Simulated refund · {refund.state}{" "}
                          <b>{money(order, refund.total)}</b>
                        </p>
                      ))}
                      {order.state === "PaymentSettled" &&
                        !order.refunds?.length && (
                          <>
                            <p>
                              Reserved. Dispatch requires inspection and buyer
                              approval.
                            </p>
                            <button
                              className="plain"
                              onClick={() => {
                                if (
                                  confirm(
                                    "Cancel test order #" +
                                      order.code +
                                      " for a full simulated refund and release all its packs?",
                                  )
                                )
                                  void run("cancel", { code: order.code });
                              }}
                            >
                              Cancel test order
                            </button>
                          </>
                        )}
                    </article>
                  ))}
                </aside>
              </fieldset>
            )}
          </section>
        )}
      </main>
    </>
  );
}
