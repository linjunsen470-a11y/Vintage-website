/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages */
import { useEffect, useState, useRef } from "react";
import type { BaleProduct } from "../lib/catalog";

type Pack = Pick<
  BaleProduct,
  "skuCode" | "heroImage" | "title" | "exFactoryUsd" | "weightKg"
>;
type Order = {
  code: string;
  state: string;
  sku: string;
  total: number;
  originalTotal?: number;
  stock: number;
};
type Account = { cart: Order | null; orders: Order[] };
type Access = { key: string; session: string; username: string };
const storageKey = "vintage:test-access";
const usd = (amount: number) => "$" + (amount / 100).toFixed(2);

async function request(
  { key, session }: Access,
  action: string,
  fields: Record<string, string | number>,
): Promise<Account & { session?: string }> {
  const response = await fetch("/api/test", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
      "x-test-session": session,
    },
    body: JSON.stringify({ action, ...fields }),
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw response.status;
  return response.json();
}

export function TestShop({ packs }: { packs: Pack[] }) {
  const [access, setAccess] = useState<Access | null>(() =>
    JSON.parse(sessionStorage.getItem(storageKey) || "null"),
  );
  const [account, setAccount] = useState<Account | null>(null);
  const [busy, setBusy] = useState(Boolean(access));
  const [error, setError] = useState("");
  const [register, setRegister] = useState(true);
  const [selection, setSelection] = useState("");
  const cart = account?.cart;
  const pack =
    packs.find((p) => p.skuCode === (selection || cart?.sku)) || packs[0];
  const saved = cart && cart.sku === pack?.skuCode;

  function forget() {
    sessionStorage.removeItem(storageKey);
    setAccess(null);
    setAccount(null);
    setSelection("");
    setError("");
    setRegister(false);
  }

  async function run(
    action: string,
    fields: Record<string, string | number> = {},
    auth = access,
  ) {
    if (!auth) return;
    setBusy(true);
    setError("");
    try {
      const result = await request(auth, action, fields);
      if (!auth.session) {
        if (!result.session) throw 401;
        const next = { ...auth, session: result.session };
        sessionStorage.setItem(storageKey, JSON.stringify(next));
        setAccess(next);
      }
      setAccount(result);
      setSelection("");
    } catch (status) {
      if (!auth.session) {
        setError(
          "Check the staging key and test credentials. If already registered, sign in.",
        );
      } else if (status === 401 || status === 403) {
        forget();
        setError("Access expired or denied. Sign in again.");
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
                    key: String(form.get("key")).trim(),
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
                  Staging access key
                  <input
                    required
                    type="password"
                    name="key"
                    autoComplete="off"
                  />
                </label>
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
          <section className="bag">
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
            {busy && <p role="status">Updating your test account…</p>}
            {error && <p role="alert">{error}</p>}
            {account && (
              <fieldset className="columns" disabled={busy}>
                <article>
                  <h2>Your test bag</h2>
                  {pack ? (
                    <>
                      <label>
                        Choose one pack
                        <select
                          value={pack.skuCode}
                          onChange={(e) => setSelection(e.target.value)}
                        >
                          {packs.map((p) => (
                            <option key={p.skuCode} value={p.skuCode}>
                              {p.skuCode} · {p.weightKg} kg
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="line item">
                        <img src={pack.heroImage} alt="" />
                        <div>
                          <strong>{pack.title}</strong>
                          <small>{pack.skuCode} × 1</small>
                        </div>
                        <b>{usd(pack.exFactoryUsd * 100)}</b>
                      </div>
                      <p>
                        Standard delivery to US 90210. We use a sample address
                        and WhatsApp number.
                      </p>
                      {saved ? (
                        <>
                          <small>
                            Bag {cart.code} · {cart.stock} available
                          </small>
                          <p className="row">
                            Delivered total{" "}
                            <strong>USD {usd(cart.total)}</strong>
                          </p>
                          <button
                            className="payNow"
                            disabled={cart.stock < 1}
                            onClick={() =>
                              run("pay", { code: cart.code, total: cart.total, sku: cart.sku })
                            }
                          >
                            Simulate payment of {usd(cart.total)}
                          </button>
                          <button
                            className="plain"
                            onClick={() => run("cart", { sku: pack.skuCode })}
                          >
                            Recalculate total
                          </button>
                        </>
                      ) : (
                        <>
                          {cart && <p>Saved pack · {cart.sku}</p>}
                          <button
                            className="payNow"
                            onClick={() => run("cart", { sku: pack.skuCode })}
                          >
                            {cart
                              ? "Replace pack and get total"
                              : "Add to bag and get total"}
                          </button>
                        </>
                      )}
                    </>
                  ) : (
                    <p>No test packs available.</p>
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
                        {order.sku} × 1 · {order.stock} available
                      </small>
                      <p>
                        Original total · USD{" "}
                        {usd(order.originalTotal ?? order.total)}
                      </p>
                      {order.state === "Cancelled" && (
                        <small>
                          Vendure total after cancellation · {usd(order.total)}.
                          No charge.
                        </small>
                      )}
                      {order.state === "PaymentSettled" && (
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
                                    " and release its pack?",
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
