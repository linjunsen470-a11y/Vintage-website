"use client";

import { useSyncExternalStore } from "react";

const SAVED_STORAGE_KEY = "rtg-saved-bales";
let memoryFallback = "";

function readSavedRaw(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(SAVED_STORAGE_KEY) ?? "";
  } catch {
    return memoryFallback;
  }
}

function subscribeSaved(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(SAVED_STORAGE_KEY, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(SAVED_STORAGE_KEY, onStoreChange);
  };
}

export function useSavedBales(): string[] {
  const raw = useSyncExternalStore(subscribeSaved, readSavedRaw, () => "");
  return raw ? raw.split(",").filter(Boolean) : [];
}

export function toggleSavedBale(slug: string): boolean {
  const current = readSavedRaw()
    .split(",")
    .filter(Boolean);
  const exists = current.includes(slug);
  const next = exists
    ? current.filter((item) => item !== slug)
    : [...current, slug];
  const serialized = next.join(",");
  memoryFallback = serialized;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(SAVED_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota / private mode restrictions
    }
    window.dispatchEvent(new Event(SAVED_STORAGE_KEY));
  }
  return !exists;
}
