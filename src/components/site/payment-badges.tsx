import * as React from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PaymentBadgesProps {
  className?: string;
  size?: "sm" | "md";
  showOceanpaymentNote?: boolean;
  caption?: string;
  align?: "left" | "center" | "right";
  tone?: "light" | "dark";
}

interface PaymentBadgeSpec {
  id: string;
  label: string;
  render: () => React.ReactNode;
}

const PAYMENT_BADGES: PaymentBadgeSpec[] = [
  {
    id: "visa",
    label: "Visa",
    render: () => (
      <svg viewBox="0 0 48 30" className="h-full w-full" aria-hidden="true">
        <rect width="48" height="30" rx="2" fill="#FAF9F5" />
        <text
          x="24"
          y="19.5"
          textAnchor="middle"
          fill="#1A1F71"
          fontFamily="Georgia, serif"
          fontWeight="700"
          fontStyle="italic"
          fontSize="12.5"
          letterSpacing="-0.4"
        >
          VISA
        </text>
        <rect x="0" y="26.5" width="48" height="3.5" fill="#F7B600" opacity="0.85" />
      </svg>
    ),
  },
  {
    id: "mastercard",
    label: "Mastercard",
    render: () => (
      <svg viewBox="0 0 48 30" className="h-full w-full" aria-hidden="true">
        <rect width="48" height="30" rx="2" fill="#FAF9F5" />
        <circle cx="19.5" cy="15" r="7.5" fill="#EB001B" />
        <circle cx="28.5" cy="15" r="7.5" fill="#F79E1B" />
        <path
          d="M24 9.1A7.48 7.48 0 0 1 26.8 15 7.48 7.48 0 0 1 24 20.9 7.48 7.48 0 0 1 21.2 15 7.48 7.48 0 0 1 24 9.1Z"
          fill="#FF5F00"
        />
      </svg>
    ),
  },
  {
    id: "amex",
    label: "American Express",
    render: () => (
      <svg viewBox="0 0 48 30" className="h-full w-full" aria-hidden="true">
        <rect width="48" height="30" rx="2" fill="#016FD0" />
        <text
          x="24"
          y="18.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontWeight="800"
          fontSize="9.5"
          letterSpacing="0.4"
        >
          AMEX
        </text>
      </svg>
    ),
  },
  {
    id: "unionpay",
    label: "UnionPay",
    render: () => (
      <svg viewBox="0 0 48 30" className="h-full w-full" aria-hidden="true">
        <rect width="48" height="30" rx="2" fill="#FAF9F5" />
        <path d="M9 7h10l-3 16H6L9 7Z" fill="#D9272E" />
        <path d="M19 7h10l-3 16H16l3-16Z" fill="#00447C" />
        <path d="M29 7h11l-3 16H26l3-16Z" fill="#007B84" />
        <text
          x="24"
          y="17.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontWeight="700"
          fontSize="6.8"
          letterSpacing="0.1"
        >
          UnionPay
        </text>
      </svg>
    ),
  },
  {
    id: "jcb",
    label: "JCB",
    render: () => (
      <svg viewBox="0 0 48 30" className="h-full w-full" aria-hidden="true">
        <rect width="48" height="30" rx="2" fill="#FAF9F5" />
        <rect x="8" y="6" width="10" height="18" rx="2" fill="#0E4C96" />
        <rect x="19" y="6" width="10" height="18" rx="2" fill="#CC002B" />
        <rect x="30" y="6" width="10" height="18" rx="2" fill="#007B40" />
        <text
          x="13"
          y="18"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="system-ui, sans-serif"
          fontWeight="800"
          fontSize="8"
        >
          J
        </text>
        <text
          x="24"
          y="18"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="system-ui, sans-serif"
          fontWeight="800"
          fontSize="8"
        >
          C
        </text>
        <text
          x="35"
          y="18"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="system-ui, sans-serif"
          fontWeight="800"
          fontSize="8"
        >
          B
        </text>
      </svg>
    ),
  },
  {
    id: "discover",
    label: "Discover",
    render: () => (
      <svg viewBox="0 0 48 30" className="h-full w-full" aria-hidden="true">
        <rect width="48" height="30" rx="2" fill="#FAF9F5" />
        <text
          x="24"
          y="16.5"
          textAnchor="middle"
          fill="#1B1A18"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontWeight="800"
          fontSize="7.4"
          letterSpacing="0.3"
        >
          DISCOVER
        </text>
        <path d="M24 28.5C35 28.5 44 23.5 48 18v12H24v-1.5Z" fill="#E55C20" />
      </svg>
    ),
  },
  {
    id: "apple-pay",
    label: "Apple Pay",
    render: () => (
      <svg viewBox="0 0 48 30" className="h-full w-full" aria-hidden="true">
        <rect width="48" height="30" rx="2" fill="#1B1A18" />
        <text
          x="24"
          y="18.2"
          textAnchor="middle"
          fill="#FAF9F5"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontWeight="600"
          fontSize="8.8"
          letterSpacing="-0.2"
        >
          Apple Pay
        </text>
      </svg>
    ),
  },
  {
    id: "google-pay",
    label: "Google Pay",
    render: () => (
      <svg viewBox="0 0 48 30" className="h-full w-full" aria-hidden="true">
        <rect width="48" height="30" rx="2" fill="#FAF9F5" />
        <text
          x="24"
          y="18.2"
          textAnchor="middle"
          fill="#1B1A18"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontWeight="700"
          fontSize="8.8"
          letterSpacing="-0.2"
        >
          <tspan fill="#4285F4">G</tspan>
          <tspan fill="#1B1A18"> Pay</tspan>
        </text>
      </svg>
    ),
  },
];

export function PaymentBadges({
  className,
  size = "sm",
  showOceanpaymentNote = false,
  caption = "Planned card & wallet checkout via Oceanpayment (subject to merchant activation)",
  align = "left",
  tone = "light",
}: PaymentBadgesProps) {
  const justifyClass =
    align === "center"
      ? "justify-center"
      : align === "right"
        ? "justify-end"
        : "justify-start";

  const badgeSizeClass =
    size === "md" ? "h-7 w-[44px]" : "h-[24px] w-[38px]";

  return (
    <div className={cn("space-y-2", className)}>
      <ul
        aria-label="Supported payment method icons"
        className={cn("flex flex-wrap items-center gap-1.5", justifyClass)}
      >
        {PAYMENT_BADGES.map((badge) => (
          <li
            key={badge.id}
            title={badge.label}
            aria-label={badge.label}
            className={cn(
              "inline-flex shrink-0 overflow-hidden rounded-[2px] border shadow-[0_1px_0_rgba(27,26,24,0.04)]",
              tone === "dark"
                ? "border-white/25 bg-paper-ledger"
                : "border-rule bg-paper-ledger",
              badgeSizeClass
            )}
          >
            {badge.render()}
          </li>
        ))}
      </ul>

      {showOceanpaymentNote ? (
        <p
          className={cn(
            "flex items-center gap-1.5 font-measurement text-[11px]",
            tone === "dark" ? "text-white/80" : "text-ink-muted",
            justifyClass
          )}
        >
          <Lock
            className={cn(
              "size-3 shrink-0",
              tone === "dark" ? "text-[#f3c457]" : "text-forest"
            )}
            aria-hidden="true"
          />
          <span>{caption}</span>
        </p>
      ) : null}
    </div>
  );
}
