import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { BulkInquiryForm } from "@/components/site/bulk-inquiry-form";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata = { title: "Wholesale orders · 200 kg+" };

export default function BulkPage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="wrap rack bulk">
        <h1>Buying 200 kg or more?</h1>
        <p>
          RealismThrift Global is our retail shop. For custom mixes and larger
          orders, visit our wholesale team or request a quote here.
        </p>
        <a href="https://realismthrift.com/" className="buy">
          Visit RealismThrift Wholesale <ArrowUpRight size={18} />
        </a>
        <details>
          <summary>Request a quote for 200 kg+</summary>
          <p>
            Include your trial order number for credit of up to $350 on your
            first 200 kg+ order within 90 days, subject to verification.
          </p>
          <fieldset
            disabled={process.env.NEXT_PUBLIC_READ_ONLY_PREVIEW === "true"}
          >
            <BulkInquiryForm />
          </fieldset>
        </details>
        <Link href="/bales" className="underline">
          Back to shopping
        </Link>
      </main>
      <SiteFooter />
    </>
  );
}
