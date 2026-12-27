import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { buildWhatsAppUrl } from "@/lib/catalog";
import { PaymentBadges } from "@/components/site/payment-badges";

export function SiteFooter() {
  const whatsappUrl = buildWhatsAppUrl(
    "Hi Realism Thrift Global, I would like a bale packing list and DDP quote for my vintage shop."
  );

  return (
    <footer className="border-t border-rule-strong bg-paper-raised text-ink">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 border-b border-rule pb-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="font-serif text-2xl font-medium text-ink">
              Realism Thrift Global
            </p>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-muted">
              Factory-direct vintage hoodie and trouser bales graded by flat-laid
              US/EU measurements in Guangzhou. Built for independent vintage
              shops, market sellers, and 200 kg+ wholesale importers.
            </p>
            <p className="mt-4 font-measurement text-xs text-ink-muted">
              Export Facility · Baiyun District, Guangzhou, China · DDP to US /
              EU / UK
            </p>
          </div>

          <div className="md:col-span-2">
            <h2 className="font-sans text-xs font-semibold text-ink">Catalog</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-ink-muted">
              <li>
                <Link href="/bales" className="hover:text-forest">
                  All Bales (12 SKUs)
                </Link>
              </li>
              <li>
                <Link href="/bales?tier=trial" className="hover:text-forest">
                  Trial Bales (15–20 kg)
                </Link>
              </li>
              <li>
                <Link href="/bales?category=hoodies" className="hover:text-forest">
                  Heavyweight Hoodies
                </Link>
              </li>
              <li>
                <Link
                  href="/bales?category=trousers"
                  className="hover:text-forest"
                >
                  Workwear &amp; Denim Trousers
                </Link>
              </li>
              <li>
                <Link href="/bales?saved=1" className="hover:text-forest">
                  Saved Bales
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h2 className="font-sans text-xs font-semibold text-ink">
              Buyer Resources
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm text-ink-muted">
              <li>
                <Link href="/checkout" className="hover:text-forest">
                  Express Bale Checkout
                </Link>
              </li>
              <li>
                <Link href="/guide" className="hover:text-forest">
                  US/EU Sizing &amp; DDP Guide
                </Link>
              </li>
              <li>
                <Link href="/bulk" className="hover:text-forest">
                  200 kg+ Bulk Credit
                </Link>
              </li>
              <li>
                <Link
                  href="/approve/demo-lot-260408"
                  className="hover:text-forest"
                >
                  Sample Video Approval
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-forest">
                  Operations Console
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h2 className="font-sans text-xs font-semibold text-ink">
              Direct Export Desk
            </h2>
            <p className="mt-3 text-sm text-ink-muted">
              Every order includes a pre-shipment bench inspection video sent via
              WhatsApp and email before your bale leaves the floor.
            </p>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-[2px] border border-forest bg-forest px-4 py-2 text-sm font-medium text-paper transition-colors hover:bg-forest-hover"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              <span>Message Export Desk</span>
            </a>
          </div>
        </div>

        {/* Accepted Payments & Archival Colophon */}
        <div className="mt-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1 text-xs text-ink-muted">
            <p className="font-measurement">
              © {new Date().getFullYear()} realismthriftglobal.com ·
              Factory-Direct Vintage Export
            </p>
            <p className="font-measurement text-[11px]">
              Air DDP 8–12d · Sea-Truck DDP 20–35d · Pre-Shipment Video Sign-Off
            </p>
          </div>

          <PaymentBadges
            size="sm"
            showOceanpaymentNote
            className="lg:items-end"
          />
        </div>
      </div>
    </footer>
  );
}
