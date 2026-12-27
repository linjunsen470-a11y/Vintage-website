"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  BulkInquiryRequestBody,
  BulkInquiryResponseBody,
} from "@/lib/api-types";
import { buildWhatsAppUrl } from "@/lib/catalog";

interface FormValues {
  contactName: string;
  email: string;
  whatsapp: string;
  businessName: string;
  destinationCountry: string;
  targetWeightKg: string;
  categoryFocus: BulkInquiryRequestBody["categoryFocus"];
  shippingPreference: BulkInquiryRequestBody["shippingPreference"];
  priorTrialOrderNumber: string;
  notes: string;
}

type FieldName = keyof FormValues;
type FieldErrors = Partial<Record<FieldName, string>>;

const INITIAL_VALUES: FormValues = {
  contactName: "",
  email: "",
  whatsapp: "",
  businessName: "",
  destinationCountry: "",
  targetWeightKg: "300",
  categoryFocus: "mixed",
  shippingPreference: "sea_truck_ddp",
  priorTrialOrderNumber: "",
  notes: "",
};

const DESTINATION_SUGGESTIONS = [
  "United States",
  "United Kingdom",
  "Germany",
  "France",
  "Netherlands",
  "Italy",
  "Spain",
  "Canada",
  "Australia",
  "Sweden",
];

function validateField(name: FieldName, value: string): string | undefined {
  const trimmed = value.trim();
  switch (name) {
    case "contactName":
      return trimmed.length < 2
        ? "Enter your full name (at least 2 characters)."
        : undefined;
    case "email":
      if (!trimmed) return "Enter a business email address.";
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
        ? undefined
        : "Enter a valid email address, such as buyer@yourshop.com.";
    case "whatsapp":
      if (!trimmed) {
        return "WhatsApp number with country code is required for floor video quotes.";
      }
      return trimmed.replace(/[^\d]/g, "").length < 7
        ? "Include your country code and full WhatsApp number (e.g. +1 917 555 0142)."
        : undefined;
    case "businessName":
      return trimmed.length < 2
        ? "Enter your vintage shop, brand, or company name."
        : undefined;
    case "destinationCountry":
      return trimmed.length < 2
        ? "Enter the destination country for DDP customs clearance."
        : undefined;
    case "targetWeightKg": {
      const weight = Number(trimmed);
      if (!trimmed || Number.isNaN(weight)) {
        return "Enter a target order weight in kilograms.";
      }
      if (weight < 200) {
        return "Bulk pricing starts at 200 kg. Order a 15–45 kg bale from the catalog for smaller loads.";
      }
      if (weight > 50000) {
        return "For full multi-container schedules above 50,000 kg, message our export desk directly.";
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

function getTierSummary(weightRaw: string): string {
  const weight = Number(weightRaw);
  if (Number.isNaN(weight) || weight < 200) {
    return "Minimum 200 kg required for bulk tier pricing";
  }
  if (weight < 500) {
    return "Tier 1 (200–499 kg) · Consolidated LCL Sea-Truck or split Air DDP";
  }
  if (weight < 1000) {
    return "Tier 2 (500–999 kg) · Palletized Sea-Truck DDP with custom size curve";
  }
  return "Tier 3 (1,000 kg+) · Dedicated pallet/container load & custom factory pull";
}

export function BulkInquiryForm() {
  const preview = process.env.NEXT_PUBLIC_READ_ONLY_PREVIEW === "true";
  const formRef = React.useRef<HTMLFormElement>(null);
  const headingId = React.useId();
  const countryListId = React.useId();

  const [values, setValues] = React.useState<FormValues>(INITIAL_VALUES);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [touched, setTouched] = React.useState<
    Partial<Record<FieldName, boolean>>
  >({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [confirmation, setConfirmation] =
    React.useState<BulkInquiryResponseBody | null>(null);

  const handleChange = (name: FieldName, value: string) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      const nextErr = validateField(name, value);
      setErrors((prev) => {
        const copy = { ...prev };
        if (nextErr) {
          copy[name] = nextErr;
        } else {
          delete copy[name];
        }
        return copy;
      });
    }
    if (submitError) setSubmitError(null);
  };

  const handleBlur = (name: FieldName) => {
    setTouched((prev) => ({ ...prev, [name]: true }));
    const err = validateField(name, values[name]);
    setErrors((prev) => {
      const copy = { ...prev };
      if (err) {
        copy[name] = err;
      } else {
        delete copy[name];
      }
      return copy;
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);

    const fieldsToValidate: FieldName[] = [
      "contactName",
      "email",
      "whatsapp",
      "businessName",
      "destinationCountry",
      "targetWeightKg",
    ];

    const nextErrors: FieldErrors = {};
    for (const field of fieldsToValidate) {
      const err = validateField(field, values[field]);
      if (err) nextErrors[field] = err;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setTouched({
        contactName: true,
        email: true,
        whatsapp: true,
        businessName: true,
        destinationCountry: true,
        targetWeightKg: true,
      });

      const firstInvalidField = fieldsToValidate.find((f) => nextErrors[f]);
      if (firstInvalidField && formRef.current) {
        const el = formRef.current.querySelector<HTMLElement>(
          `[name="${firstInvalidField}"]`,
        );
        el?.focus();
      }
      return;
    }

    const payload: BulkInquiryRequestBody = {
      contactName: values.contactName.trim(),
      email: values.email.trim(),
      whatsapp: values.whatsapp.trim(),
      businessName: values.businessName.trim(),
      destinationCountry: values.destinationCountry.trim(),
      targetWeightKg: Math.round(Number(values.targetWeightKg)),
      categoryFocus: values.categoryFocus,
      shippingPreference: values.shippingPreference,
      priorTrialOrderNumber: values.priorTrialOrderNumber.trim() || undefined,
      notes: values.notes.trim() || undefined,
    };

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/bulk-inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data =
        (await response.json()) as Partial<BulkInquiryResponseBody> & {
          error?: string;
        };

      if (!response.ok || !data.id) {
        setSubmitError(
          data.error ||
            "We could not record your bulk inquiry right now. Check your inputs or message our WhatsApp export desk directly.",
        );
        return;
      }

      setConfirmation(data as BulkInquiryResponseBody);
    } catch {
      setSubmitError(
        "Network error while sending your quote request. Please try again or reach our Guangzhou export desk on WhatsApp.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (confirmation) {
    const whatsappHref = buildWhatsAppUrl(
      `Hi Realism Thrift Global export desk, I submitted bulk inquiry ${confirmation.id} for ${values.businessName} (${values.targetWeightKg} kg ${values.categoryFocus} to ${values.destinationCountry}).${
        values.priorTrialOrderNumber.trim()
          ? ` Prior trial order: ${values.priorTrialOrderNumber.trim()}.`
          : ""
      }`,
    );

    return (
      <section
        aria-live="polite"
        className="border border-forest bg-paper-ledger p-6 sm:p-8"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2
            className="mt-1 size-5 shrink-0 text-forest"
            aria-hidden="true"
          />
          <div>
            <span className="font-measurement text-xs font-medium text-forest">
              Bulk Manifest Request Logged
            </span>
            <h2 className="mt-1 font-serif text-2xl font-medium text-ink">
              Export desk inquiry received
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Our Guangzhou floor team will message{" "}
              <span className="font-measurement text-ink">
                {values.whatsapp}
              </span>{" "}
              and email{" "}
              <span className="font-measurement text-ink">{values.email}</span>{" "}
              with current stock availability and a landed DDP schedule within 1
              business day.
            </p>
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-y border-rule py-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-ink-muted">Inquiry reference</dt>
            <dd className="mt-1 font-measurement text-sm font-semibold text-ink">
              {confirmation.id}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Target shipment</dt>
            <dd className="mt-1 font-measurement text-sm font-medium text-ink">
              {values.targetWeightKg} kg · {values.destinationCountry}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Trial credit</dt>
            <dd className="mt-1 font-measurement text-sm font-semibold text-forest">
              Up to $350, subject to order verification
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Recorded at</dt>
            <dd className="mt-1 font-measurement text-xs text-ink">
              {new Date(confirmation.receivedAt).toLocaleString("en-US", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[2px] border border-forest bg-forest px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-forest-hover"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            <span>Continue on WhatsApp now</span>
          </a>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setConfirmation(null);
              setValues(INITIAL_VALUES);
              setErrors({});
              setTouched({});
            }}
          >
            Submit another inquiry
          </Button>
        </div>
      </section>
    );
  }

  return (
    <form
      ref={formRef}
      method="POST"
      action="/api/bulk-inquiries"
      noValidate
      onSubmit={handleSubmit}
      aria-labelledby={headingId}
      className="border border-rule bg-paper-ledger p-5 sm:p-8"
    >
      <div className="border-b border-rule pb-5">
        <h2 id={headingId} className="font-serif text-2xl font-medium text-ink">
          Request a 200 kg+ landed DDP quote
        </h2>
        <p className="mt-1.5 text-sm text-ink-muted">
          Include your WhatsApp number so our Guangzhou floor lead can share
          current grading racks and formal landed pricing. Fields marked with{" "}
          <span aria-hidden="true" className="text-stamp">
            *
          </span>{" "}
          are required.
        </p>
      </div>

      {submitError ? (
        <div
          role="alert"
          aria-live="assertive"
          className="mt-5 flex items-start gap-2.5 rounded-[2px] border border-stamp bg-stamp-soft p-3.5 text-sm text-stamp"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{submitError}</p>
        </div>
      ) : null}

      <div className="mt-6 space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="bulk-contact-name"
              className="block text-sm font-medium text-ink"
            >
              Full name{" "}
              <span aria-hidden="true" className="text-stamp">
                *
              </span>
            </label>
            <Input
              id="bulk-contact-name"
              name="contactName"
              required
              autoComplete="name"
              enterKeyHint="next"
              value={values.contactName}
              onChange={(e) => handleChange("contactName", e.target.value)}
              onBlur={() => handleBlur("contactName")}
              aria-invalid={Boolean(touched.contactName && errors.contactName)}
              aria-describedby={
                errors.contactName ? "bulk-contact-name-error" : undefined
              }
              className="mt-1.5"
              placeholder="Alex Morgan"
            />
            {errors.contactName ? (
              <p
                id="bulk-contact-name-error"
                className="mt-1.5 text-xs text-stamp"
              >
                {errors.contactName}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="bulk-business-name"
              className="block text-sm font-medium text-ink"
            >
              Shop or company name{" "}
              <span aria-hidden="true" className="text-stamp">
                *
              </span>
            </label>
            <Input
              id="bulk-business-name"
              name="businessName"
              required
              autoComplete="organization"
              enterKeyHint="next"
              value={values.businessName}
              onChange={(e) => handleChange("businessName", e.target.value)}
              onBlur={() => handleBlur("businessName")}
              aria-invalid={Boolean(
                touched.businessName && errors.businessName,
              )}
              aria-describedby={
                errors.businessName ? "bulk-business-name-error" : undefined
              }
              className="mt-1.5"
              placeholder="Canal Street Vintage Co."
            />
            {errors.businessName ? (
              <p
                id="bulk-business-name-error"
                className="mt-1.5 text-xs text-stamp"
              >
                {errors.businessName}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="bulk-email"
              className="block text-sm font-medium text-ink"
            >
              Business email{" "}
              <span aria-hidden="true" className="text-stamp">
                *
              </span>
            </label>
            <Input
              id="bulk-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              value={values.email}
              onChange={(e) => handleChange("email", e.target.value)}
              onBlur={() => handleBlur("email")}
              aria-invalid={Boolean(touched.email && errors.email)}
              aria-describedby={errors.email ? "bulk-email-error" : undefined}
              className="mt-1.5"
              placeholder="buying@yourshop.com"
            />
            {errors.email ? (
              <p id="bulk-email-error" className="mt-1.5 text-xs text-stamp">
                {errors.email}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="bulk-whatsapp"
              className="block text-sm font-medium text-ink"
            >
              WhatsApp number (required){" "}
              <span aria-hidden="true" className="text-stamp">
                *
              </span>
            </label>
            <Input
              id="bulk-whatsapp"
              name="whatsapp"
              type="tel"
              inputMode="tel"
              required
              autoComplete="tel"
              enterKeyHint="next"
              value={values.whatsapp}
              onChange={(e) => handleChange("whatsapp", e.target.value)}
              onBlur={() => handleBlur("whatsapp")}
              aria-invalid={Boolean(touched.whatsapp && errors.whatsapp)}
              aria-describedby={
                errors.whatsapp
                  ? "bulk-whatsapp-help bulk-whatsapp-error"
                  : "bulk-whatsapp-help"
              }
              className="mt-1.5"
              placeholder="+1 917 555 0142"
            />
            <p id="bulk-whatsapp-help" className="mt-1 text-xs text-ink-muted">
              Include country code. We send live floor stock clips and pro-forma
              invoices via WhatsApp.
            </p>
            {errors.whatsapp ? (
              <p id="bulk-whatsapp-error" className="mt-1 text-xs text-stamp">
                {errors.whatsapp}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="bulk-destination"
              className="block text-sm font-medium text-ink"
            >
              Destination country{" "}
              <span aria-hidden="true" className="text-stamp">
                *
              </span>
            </label>
            <Input
              id="bulk-destination"
              name="destinationCountry"
              list={countryListId}
              required
              autoComplete="country-name"
              enterKeyHint="next"
              value={values.destinationCountry}
              onChange={(e) =>
                handleChange("destinationCountry", e.target.value)
              }
              onBlur={() => handleBlur("destinationCountry")}
              aria-invalid={Boolean(
                touched.destinationCountry && errors.destinationCountry,
              )}
              aria-describedby={
                errors.destinationCountry ? "bulk-destination-error" : undefined
              }
              className="mt-1.5"
              placeholder="United States, Germany, UK..."
            />
            <datalist id={countryListId}>
              {DESTINATION_SUGGESTIONS.map((country) => (
                <option key={country} value={country} />
              ))}
            </datalist>
            {errors.destinationCountry ? (
              <p
                id="bulk-destination-error"
                className="mt-1.5 text-xs text-stamp"
              >
                {errors.destinationCountry}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="bulk-weight"
              className="block text-sm font-medium text-ink"
            >
              Target weight in kg (min. 200 kg){" "}
              <span aria-hidden="true" className="text-stamp">
                *
              </span>
            </label>
            <Input
              id="bulk-weight"
              name="targetWeightKg"
              type="number"
              inputMode="numeric"
              min={200}
              max={50000}
              step={50}
              required
              enterKeyHint="next"
              value={values.targetWeightKg}
              onChange={(e) => handleChange("targetWeightKg", e.target.value)}
              onBlur={() => handleBlur("targetWeightKg")}
              aria-invalid={Boolean(
                touched.targetWeightKg && errors.targetWeightKg,
              )}
              aria-describedby={
                errors.targetWeightKg
                  ? "bulk-weight-help bulk-weight-error"
                  : "bulk-weight-help"
              }
              className="mt-1.5 font-measurement"
            />
            <p
              id="bulk-weight-help"
              className="mt-1 font-measurement text-xs text-ink-muted"
            >
              {getTierSummary(values.targetWeightKg)}
            </p>
            {errors.targetWeightKg ? (
              <p id="bulk-weight-error" className="mt-1 text-xs text-stamp">
                {errors.targetWeightKg}
              </p>
            ) : null}
          </div>
        </div>

        <fieldset className="border-t border-rule pt-5">
          <legend className="text-sm font-medium text-ink">
            Primary category focus{" "}
            <span aria-hidden="true" className="text-stamp">
              *
            </span>
          </legend>
          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
            {(
              [
                {
                  value: "hoodies",
                  label: "Heavyweight Hoodies",
                  desc: "Pullover, zip, collegiate & blanks",
                },
                {
                  value: "trousers",
                  label: "Workwear & Denim Trousers",
                  desc: "Double-knee, 90s denim, cargos & cords",
                },
                {
                  value: "mixed",
                  label: "Mixed Hoodie + Trouser",
                  desc: "Custom weight split (e.g. 50/50 or 60/40)",
                },
              ] as const
            ).map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-2.5 rounded-[2px] border border-rule bg-paper p-3 has-[:checked]:border-forest has-[:checked]:bg-forest-soft"
              >
                <input
                  type="radio"
                  name="categoryFocus"
                  value={option.value}
                  checked={values.categoryFocus === option.value}
                  onChange={() => handleChange("categoryFocus", option.value)}
                  className="mt-1 size-4 accent-forest"
                />
                <span className="flex flex-col">
                  <span className="text-sm font-medium text-ink">
                    {option.label}
                  </span>
                  <span className="text-xs text-ink-muted">{option.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="border-t border-rule pt-5">
          <legend className="text-sm font-medium text-ink">
            Preferred DDP shipping lane{" "}
            <span aria-hidden="true" className="text-stamp">
              *
            </span>
          </legend>
          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
            {(
              [
                {
                  value: "sea_truck_ddp",
                  label: "Sea-Truck DDP",
                  desc: "20–35 calendar days · Lowest $/kg",
                },
                {
                  value: "air_ddp",
                  label: "Air DDP",
                  desc: "8–12 business days · Fast restock",
                },
                {
                  value: "both",
                  label: "Quote Both Lanes",
                  desc: "Compare Air split vs full Sea-Truck",
                },
              ] as const
            ).map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-2.5 rounded-[2px] border border-rule bg-paper p-3 has-[:checked]:border-forest has-[:checked]:bg-forest-soft"
              >
                <input
                  type="radio"
                  name="shippingPreference"
                  value={option.value}
                  checked={values.shippingPreference === option.value}
                  onChange={() =>
                    handleChange("shippingPreference", option.value)
                  }
                  className="mt-1 size-4 accent-forest"
                />
                <span className="flex flex-col">
                  <span className="text-sm font-medium text-ink">
                    {option.label}
                  </span>
                  <span className="text-xs text-ink-muted">{option.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="border-t border-rule pt-5">
          <label
            htmlFor="bulk-prior-order"
            className="block text-sm font-medium text-ink"
          >
            Prior trial bale order number (optional — for up to $350 credit)
          </label>
          <Input
            id="bulk-prior-order"
            name="priorTrialOrderNumber"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="next"
            value={values.priorTrialOrderNumber}
            onChange={(e) =>
              handleChange("priorTrialOrderNumber", e.target.value)
            }
            aria-describedby="bulk-prior-order-help"
            className="mt-1.5 font-measurement"
            placeholder="RTG-260408-104"
          />
          <p id="bulk-prior-order-help" className="mt-1 text-xs text-ink-muted">
            If you previously purchased a 15–20 kg trial bale, enter the order
            number so our team can verify eligibility for up to $350 in credit.
          </p>
        </div>

        <div>
          <label
            htmlFor="bulk-notes"
            className="block text-sm font-medium text-ink"
          >
            Custom sizing curve, wash preferences, or delivery notes (optional)
          </label>
          <Textarea
            id="bulk-notes"
            name="notes"
            value={values.notes}
            onChange={(e) => handleChange("notes", e.target.value)}
            className="mt-1.5"
            placeholder="Example: 70% L/XL boxy hoodies in charcoal, navy and forest; 30% W32–W36 wide-leg denim with 22 cm+ leg openings."
          />
        </div>

        <div className="flex flex-col gap-3 border-t border-rule pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-ink-muted">
            {preview
              ? "Please do not enter personal information."
              : "Our Guangzhou team replies within one business day. No payment is collected here."}
          </p>
          <Button
            type="submit"
            size="lg"
            disabled={preview || isSubmitting}
            className="w-full sm:w-auto"
          >
            {preview
              ? "Preview only — inquiries disabled"
              : isSubmitting
                ? "Submitting quote request..."
                : "Request 200 kg+ quote"}
          </Button>
        </div>
      </div>
    </form>
  );
}
