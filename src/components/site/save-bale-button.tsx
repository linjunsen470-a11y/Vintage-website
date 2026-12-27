"use client";

import * as React from "react";
import { Heart } from "lucide-react";
import { toggleSavedBale, useSavedBales } from "@/lib/saved-bales";
import { cn } from "@/lib/utils";

export interface SaveBaleButtonProps {
  slug: string;
  title: string;
  className?: string;
  showLabel?: boolean;
}

export function SaveBaleButton({
  slug,
  title,
  className,
  showLabel = false,
}: SaveBaleButtonProps) {
  const savedSlugs = useSavedBales();
  const isSaved = savedSlugs.includes(slug);

  return (
    <button
      type="button"
      aria-pressed={isSaved}
      aria-label={isSaved ? `Remove ${title} from saved bales` : `Save ${title}`}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleSavedBale(slug);
      }}
      className={cn(
        "inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-[2px] border border-rule bg-paper-ledger/95 px-2.5 text-xs font-medium text-ink transition-colors hover:border-ink hover:text-stamp focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest cursor-pointer",
        isSaved && "border-stamp/60 bg-stamp-soft text-stamp",
        className
      )}
    >
      <Heart
        className="size-4 shrink-0"
        fill={isSaved ? "currentColor" : "none"}
        aria-hidden="true"
      />
      {showLabel ? <span>{isSaved ? "Saved" : "Save"}</span> : null}
    </button>
  );
}
