"use client";
import Link from "next/link";
import Image from "next/image";
import { Menu, Search, ShoppingBag, X } from "lucide-react";
import {
  createContext,
  useContext,
  useSyncExternalStore,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  categories,
  collectionUrl,
  pieces,
  pieceUrl,
  type Piece,
} from "@/lib/b2c-catalog";

const links = [
  ["Shop All", "/shop"],
  ...categories.map((c) => [c.navLabel ?? c.title, collectionUrl(c.slug)]),
  ["Size & Grade Guide", "/shop/guide"],
];
const storageKey = "realism-archive-bag";
let fallback: string | undefined;
function read() {
  if (fallback !== undefined) return fallback;
  try {
    return localStorage.getItem(storageKey) ?? "[]";
  } catch {
    return "[]";
  }
}
function decode(raw: string): string[] {
  try {
    const saved = JSON.parse(raw);
    if (Array.isArray(saved))
      return pieces.filter((p) => saved.includes(p.id)).map((p) => p.id);
  } catch {
    /* Ignore malformed local data. */
  }
  return [];
}
function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener(storageKey, update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener(storageKey, update);
  };
}
function save(next: string[]) {
  const value = JSON.stringify(next);
  try {
    localStorage.setItem(storageKey, value);
    fallback = undefined;
  } catch {
    fallback = value;
  }
  window.dispatchEvent(new Event(storageKey));
}
const Bag = createContext<{ ids: string[]; add: (p: Piece) => void } | null>(
  null,
);
export function AddToBag({ piece }: { piece: Piece }) {
  const bag = useContext(Bag)!;
  return (
    <button
      type="button"
      className="flex w-full cursor-pointer items-center justify-center gap-3 bg-forest py-4 font-medium text-white hover:bg-ink"
      onClick={() => bag.add(piece)}
    >
      <ShoppingBag size={19} />
      {bag.ids.includes(piece.id) ? "View in bag" : "Add to bag"}
    </button>
  );
}

export function ArchiveShell({ children }: { children: ReactNode }) {
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  const ids = decode(raw);
  const [panel, setPanel] = useState<"Menu" | "Search" | "Your bag">("Menu");
  const drawer = useRef<HTMLDialogElement>(null);
  function open(name: typeof panel) {
    setPanel(name);
    drawer.current?.showModal();
  }
  function close() {
    drawer.current?.close();
  }
  const items = pieces.filter((p) => ids.includes(p.id));
  const total = items.reduce((sum, p) => sum + p.priceUsd, 0);
  const nav = links.map(([title, url]) => (
    <Link
      onClick={close}
      key={url}
      href={url}
      className="py-3 hover:underline underline-offset-4"
    >
      {title}
    </Link>
  ));
  return (
    <Bag.Provider
      value={{
        ids,
        add(p) {
          if (!ids.includes(p.id)) save([...ids, p.id]);
          open("Your bag");
        },
      }}
    >
      <header className="border-b border-black/10">
        <div className="bg-forest px-1 py-2 text-center text-[10px] font-medium text-white sm:text-xs">
          Retail demo · Sample pieces and prices · No live orders
        </div>
        <div className="flex h-17 items-center justify-between px-[4%] xl:h-20">
          <button
            type="button"
            className="grid size-11 cursor-pointer place-items-center xl:hidden"
            aria-label="Menu"
            onClick={() => open("Menu")}
          >
            <Menu />
          </button>
          <Link
            href="/archive"
            className="pt-1 font-serif text-[27px] font-semibold tracking-[-.065em] sm:text-4xl"
          >
            RealismThrift
          </Link>
          <nav className="hidden gap-[1.25vw] text-sm font-medium xl:flex">
            {nav}
            <Link href="/bales" className="underline underline-offset-4">
              Shop bales
            </Link>
          </nav>
          <div className="flex">
            <button
              type="button"
              aria-label="Search"
              className="grid size-11 cursor-pointer place-items-center"
              onClick={() => open("Search")}
            >
              <Search size={21} />
            </button>
            <button
              type="button"
              aria-label={"Bag, " + ids.length + " items"}
              className="flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1 text-sm"
              onClick={() => open("Your bag")}
            >
              <ShoppingBag size={21} />
              {ids.length}
            </button>
          </div>
        </div>
      </header>
      <dialog
        ref={drawer}
        aria-label={panel}
        onClick={(e) => {
          if (e.target === drawer.current) close();
        }}
        className="archive-drawer fixed inset-y-0 mr-0 ml-auto h-dvh w-full max-w-md max-h-dvh overscroll-contain border-0 p-0 bg-paper text-ink backdrop:bg-black/50"
      >
        <div className="min-h-full p-6">
          <div className="mb-6 flex items-center justify-between border-b border-black/20 pb-4">
            <h2 className="text-3xl">{panel}</h2>
            <button
              type="button"
              aria-label="Close"
              className="grid size-11 cursor-pointer place-items-center"
              onClick={close}
            >
              <X />
            </button>
          </div>
          {panel === "Menu" ? (
            <nav className="flex flex-col">
              {nav}
              <Link href="/bales" className="py-4 underline">
                Shop wholesale bales
              </Link>
            </nav>
          ) : panel === "Search" ? (
            <form action="/shop" onSubmit={close} className="flex">
              <input
                required
                type="search"
                name="q"
                placeholder="Search denim, leather…"
                aria-label="Search pieces"
                className="min-w-0 grow border p-3"
              />
              <button className="cursor-pointer bg-forest px-4 text-white">
                Search
              </button>
            </form>
          ) : (
            <>
              <p className="mb-5 text-sm">
                Demo bag · No payment or reservation
              </p>
              {items.length === 0 ? (
                <p>Your bag is empty.</p>
              ) : (
                items.map((p) => (
                  <div
                    key={p.id}
                    className="flex gap-4 border-b border-black/20 py-4"
                  >
                    <Image
                      src={p.heroImage}
                      alt=""
                      width={80}
                      height={100}
                      className="h-25 w-20 object-cover"
                    />
                    <div className="grow">
                      <Link
                        href={pieceUrl(p)}
                        onClick={close}
                        className="font-semibold hover:underline"
                      >
                        {p.title}
                      </Link>
                      <p className="text-sm">
                        {p.tagSize} · ${p.priceUsd}
                      </p>
                      <button
                        type="button"
                        className="cursor-pointer py-2 text-sm underline"
                        onClick={() => save(ids.filter((i) => i !== p.id))}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
              {total > 0 && (
                <>
                  <p className="my-5 flex justify-between font-bold">
                    Subtotal <span>${total} USD</span>
                  </p>
                  <progress
                    aria-label="Free US shipping"
                    className="w-full [&::-webkit-progress-value]:bg-forest accent-forest"
                    value={Math.min(total, 65)}
                    max={65}
                  />
                  <p className="text-sm">
                    {total >= 65
                      ? "Free US shipping unlocked"
                      : "$" + (65 - total) + " to free US shipping"}
                  </p>
                </>
              )}
              <Link
                href="/shop"
                className="mt-6 block bg-forest py-4 text-center text-white"
                onClick={close}
              >
                Continue shopping
              </Link>
            </>
          )}
        </div>
      </dialog>
      {children}
    </Bag.Provider>
  );
}
