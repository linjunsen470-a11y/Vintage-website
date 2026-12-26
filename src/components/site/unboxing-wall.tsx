"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  CheckSquare,
  Clock,
  Film,
  MapPin,
  Package,
  Scale,
  Video,
  X,
} from "lucide-react";
import {
  UNBOXING_EVIDENCE_CLIPS,
  type UnboxingEvidenceClip,
} from "@/lib/catalog";

const INSPECTION_CHECKLIST = [
  "Floor scale tare and gross weight filmed in one continuous shot before compression",
  "Flat-laid pit-to-pit or flat waistband verified in inches and cm on bench spot pulls",
  "Metal zippers, cuffs, pocket seams, and hems inspected under daylight work lamps",
  "Numbered lot manifest tag sealed inside moisture-resistant double woven poly sack",
];

function getImageDimensions(src: string): { width: number; height: number } {
  if (src.includes("inspection-video-still")) {
    return { width: 1344, height: 756 };
  }
  return { width: 1152, height: 864 };
}

export function UnboxingWall() {
  const [selectedClip, setSelectedClip] =
    React.useState<UnboxingEvidenceClip | null>(null);
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const headingId = React.useId();

  const openClip = (clip: UnboxingEvidenceClip) => {
    setSelectedClip(clip);
  };

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (selectedClip && !dialog.open) {
      dialog.showModal();
    }
  }, [selectedClip]);

  // Light-dismiss fallback for browsers without native <dialog closedby="any">
  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (
      typeof HTMLDialogElement !== "undefined" &&
      "closedBy" in HTMLDialogElement.prototype
    ) {
      return;
    }

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  const handleDialogClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    setSelectedClip(null);
  };

  const selectedDims = selectedClip
    ? getImageDimensions(selectedClip.posterImage)
    : { width: 1152, height: 864 };

  return (
    <div>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {UNBOXING_EVIDENCE_CLIPS.map((clip) => {
          const dims = getImageDimensions(clip.posterImage);
          return (
            <article
              key={clip.id}
              className="flex flex-col border border-rule bg-paper-ledger"
            >
              <div className="flex items-center justify-between gap-2 border-b border-rule px-4 py-2.5">
                <span className="stamp-seal">{clip.lotCode}</span>
                <span className="font-measurement text-xs text-ink-muted">
                  {clip.recordedDate} · {clip.duration}
                </span>
              </div>

              <div className="relative border-b border-rule bg-paper-raised">
                <Image
                  src={clip.posterImage}
                  alt={`${clip.title} — ${clip.lotCode} bench unboxing still`}
                  width={dims.width}
                  height={dims.height}
                  className="aspect-[16/10] w-full object-cover"
                />
                <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-[2px] border border-ink bg-paper-ledger/95 px-2.5 py-1 font-measurement text-xs text-ink">
                  <Film className="size-3.5 text-forest" aria-hidden="true" />
                  <span>{clip.duration} uncut pull</span>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <h3 className="font-serif text-lg leading-snug font-medium text-ink">
                  {clip.title}
                </h3>

                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-y border-rule py-3 text-xs">
                  <div>
                    <dt className="text-ink-muted">Verified scale</dt>
                    <dd className="mt-0.5 font-measurement font-medium text-ink">
                      {clip.weightKg.toFixed(1)} kg
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Piece count</dt>
                    <dd className="mt-0.5 font-measurement font-medium text-ink">
                      {clip.pieceCount} pcs
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-ink-muted">Shipped to</dt>
                    <dd className="mt-0.5 font-measurement text-ink">
                      {clip.destination}
                    </dd>
                  </div>
                </dl>

                <p className="mt-3 flex-1 text-sm leading-relaxed text-ink-muted">
                  {clip.notes}
                </p>

                <div className="mt-4 flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => openClip(clip)}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[2px] border border-forest bg-forest px-3.5 py-2 text-xs font-medium text-paper transition-colors hover:bg-forest-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest cursor-pointer"
                  >
                    <Video className="size-3.5" aria-hidden="true" />
                    <span>Open lot evidence</span>
                  </button>
                  <Link
                    href={`/bales/${clip.baleSlug}`}
                    className="text-xs font-medium text-forest underline underline-offset-4 hover:opacity-80"
                  >
                    View bale SKU
                  </Link>
                </div>
              </div>
            </article>
          );
        })}

        <aside className="flex flex-col justify-between border border-rule-strong bg-paper-raised p-5">
          <div>
            <span className="font-measurement text-xs font-medium text-forest">
              Buyer Sign-Off Standard
            </span>
            <h3 className="mt-2 font-serif text-2xl leading-snug font-medium text-ink">
              Every paid bale is filmed before it leaves our floor
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              Nothing ships blind. Once your bale is graded and weighed, we send
              a private approval link to your WhatsApp and email with the exact
              scale reading, flat measurement pull, and piece tally.
            </p>
            <ul className="mt-4 space-y-2 border-t border-rule pt-4 text-sm text-ink">
              <li className="flex items-start gap-2">
                <CheckSquare
                  className="mt-0.5 size-4 shrink-0 text-forest"
                  aria-hidden="true"
                />
                <span>Recorded on our Baiyun District bench within 48 hours</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckSquare
                  className="mt-0.5 size-4 shrink-0 text-forest"
                  aria-hidden="true"
                />
                <span>Swap requests honored before strapping and customs label</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckSquare
                  className="mt-0.5 size-4 shrink-0 text-forest"
                  aria-hidden="true"
                />
                <span>Timestamped buyer approval logged against your lot number</span>
              </li>
            </ul>
          </div>

          <div className="mt-6 pt-4 border-t border-rule">
            <Link
              href="/approve/demo-lot-260408"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-[2px] border border-ink bg-paper-ledger px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-forest hover:border-forest hover:text-paper"
            >
              Preview sample approval portal
            </Link>
          </div>
        </aside>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby={headingId}
        onClose={handleDialogClose}
        {...({ closedby: "any" } as Record<string, string>)}
        className="m-auto w-full overflow-y-auto rounded-[2px]"
      >
        {selectedClip ? (
          <div className="flex flex-col">
            <div className="flex items-start justify-between gap-4 border-b border-rule bg-paper-raised px-5 py-4 sm:px-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="stamp-seal">{selectedClip.lotCode}</span>
                  <span className="font-measurement text-xs text-ink-muted">
                    Recorded {selectedClip.recordedDate} · {selectedClip.duration}
                  </span>
                </div>
                <h1
                  id={headingId}
                  className="mt-2 font-serif text-xl font-medium text-ink sm:text-2xl"
                >
                  {selectedClip.title}
                </h1>
              </div>

              <form method="dialog">
                <button
                  type="submit"
                  autoFocus
                  aria-label="Close inspection evidence dialog"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border border-rule bg-paper-ledger text-ink transition-colors hover:border-ink cursor-pointer"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </form>
            </div>

            <div className="border-b border-rule bg-paper">
              <Image
                src={selectedClip.posterImage}
                alt={`${selectedClip.title} — full inspection frame`}
                width={selectedDims.width}
                height={selectedDims.height}
                className="max-h-96 w-full object-cover"
              />
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              <dl className="grid grid-cols-2 gap-3 border border-rule bg-paper p-3.5 sm:grid-cols-4">
                <div>
                  <dt className="flex items-center gap-1 text-xs text-ink-muted">
                    <Scale className="size-3.5" aria-hidden="true" />
                    <span>Scale weight</span>
                  </dt>
                  <dd className="mt-1 font-measurement text-sm font-semibold text-ink">
                    {selectedClip.weightKg.toFixed(1)} kg
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-xs text-ink-muted">
                    <Package className="size-3.5" aria-hidden="true" />
                    <span>Counted yield</span>
                  </dt>
                  <dd className="mt-1 font-measurement text-sm font-semibold text-ink">
                    {selectedClip.pieceCount} pcs
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-xs text-ink-muted">
                    <Clock className="size-3.5" aria-hidden="true" />
                    <span>Clip length</span>
                  </dt>
                  <dd className="mt-1 font-measurement text-sm font-semibold text-ink">
                    {selectedClip.duration}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-xs text-ink-muted">
                    <MapPin className="size-3.5" aria-hidden="true" />
                    <span>Dispatched</span>
                  </dt>
                  <dd className="mt-1 font-measurement text-xs font-medium text-ink">
                    {selectedClip.destination}
                  </dd>
                </div>
              </dl>

              <div>
                <h2 className="font-serif text-lg font-medium text-ink">
                  Bench log summary
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                  {selectedClip.notes}
                </p>
              </div>

              <div className="border-t border-rule pt-4">
                <h2 className="font-serif text-lg font-medium text-ink">
                  Pre-shipment inspection checklist
                </h2>
                <ul className="mt-2.5 space-y-2 text-sm text-ink">
                  {INSPECTION_CHECKLIST.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckSquare
                        className="mt-0.5 size-4 shrink-0 text-forest"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href={`/bales/${selectedClip.baleSlug}`}
                    onClick={() => dialogRef.current?.close()}
                    className="inline-flex min-h-11 items-center justify-center rounded-[2px] border border-forest bg-forest px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-forest-hover"
                  >
                    View matching bale
                  </Link>
                  <Link
                    href="/approve/demo-lot-260408"
                    onClick={() => dialogRef.current?.close()}
                    className="inline-flex min-h-11 items-center justify-center rounded-[2px] border border-ink bg-transparent px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-paper-raised"
                  >
                    Sample approval portal
                  </Link>
                </div>
                <form method="dialog">
                  <button
                    type="submit"
                    className="inline-flex min-h-10 items-center justify-center rounded-[2px] border border-rule bg-paper-raised px-4 py-2 text-xs font-medium text-ink hover:border-ink cursor-pointer"
                  >
                    Close
                  </button>
                </form>
              </div>
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
