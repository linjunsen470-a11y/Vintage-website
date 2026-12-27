"use client";

import { Heart } from "lucide-react";
import { useSyncExternalStore } from "react";

const key = "realism-favorites";
let fallback = "";
function read() {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return fallback;
  }
}
function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener(key, update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener(key, update);
  };
}

export function useSaved() {
  return useSyncExternalStore(subscribe, read, () => "")
    .split(",")
    .filter(Boolean);
}

export function Save({ slug, title }: { slug: string; title: string }) {
  const items = useSaved();
  const saved = items.includes(slug);
  function toggle() {
    fallback = (
      saved ? items.filter((s) => s !== slug) : [...items, slug]
    ).join(",");
    try {
      localStorage.setItem(key, fallback);
    } catch {
      /* Session only */
    }
    window.dispatchEvent(new Event(key));
  }
  return (
    <button
      className="save"
      type="button"
      aria-label={`Save ${title}`}
      aria-pressed={saved}
      onClick={toggle}
    >
      <Heart size={20} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
