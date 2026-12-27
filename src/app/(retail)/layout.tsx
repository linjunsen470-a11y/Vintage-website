import Link from "next/link";
import { ArchiveShell } from "@/components/retail/archive-shell";
export const metadata = { robots: { index: false, follow: false } };
export default function RetailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ArchiveShell>
      <main id="main-content">{children}</main>
      <footer className="flex flex-wrap justify-between gap-8 bg-forest px-[5%] py-12 text-sm text-white">
        <div>
          <Link href="/" className="font-serif text-3xl">
            RealismThrift Archive
          </Link>
          <p className="mt-2">
            Retail demo · Sample pieces and policies · No live orders
          </p>
        </div>
        <div className="grid gap-3">
          <Link href="/shop">Shop all pieces</Link>
          <Link href="/shop/guide">Size & grade guide</Link>
        </div>
        <div className="grid gap-3">
          <Link href="/bales">Looking for 15–45 kg wholesale bales? →</Link>
          <a href="https://realismthrift.com/">
            Our wholesale team at RealismThrift ↗
          </a>
        </div>
      </footer>
    </ArchiveShell>
  );
}
