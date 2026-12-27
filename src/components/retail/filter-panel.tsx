"use client";
import { SlidersHorizontal } from "lucide-react";
import { useState, type ReactNode } from "react";
export function FilterPanel({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-6 border-y border-black/20">
      <button
        type="button"
        className="flex w-full cursor-pointer items-center gap-3 py-4 text-sm font-semibold lg:hidden"
        aria-controls="shop-filters"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal size={18} />
        {open ? "Hide filters" : "Search & filter"}
      </button>
      <div id="shop-filters" className={open ? "" : "hidden lg:block"}>
        {children}
      </div>
    </div>
  );
}
