# Storefront handoff

Only initialization is complete. Follow the owner's requested scope for each stage. Run the verification commands in README.md and report results at each stage. Split independent UI, infrastructure and copy tasks across agents when useful.

## Design and storefront

- Read both design skills in `.agents/skills/`. Write concise, idiomatic English for buyers.
- Use original archival editorial layouts, cotton paper #F6F4EE, ink #1B1A18, forest #1F3B2E, stamp #B54836, 1px rules, restrained corners, serif headlines, sans body and monospace measurements. Define the shadcn theme in src/app/globals.css before adding components.
- Plan /, /bales, /bales/[slug], /bulk and /guide around 10–12 sample hoodie and trouser bales. Cover trial (15–20 kg), style (25 kg), standard (45 kg) and 200 kg+ bulk credit.
- Show measured US/EU sizing, grading and unboxing evidence. Compare landed cost per piece for Air DDP (8–12 days) and Sea-Truck DDP (20–35 days). Require WhatsApp at checkout.

## Future integrations

- Use Workers-compatible APIs. Avoid native image processing and filesystem writes in runtime code.
- Bind D1 as DB for Drizzle tables products, orders, video_approvals and bulk_inquiries. Bind R2 as MEDIA. Use aws4fetch for short-lived presigned direct uploads. Keep inspection media private.
- Protect /admin and related APIs with Cloudflare Access. For /approve/[token], record approval timestamp, IP and user agent in D1.
- Use Resend for confirmation, inspection and bulk inquiry notifications. Isolate mock checkout and webhooks behind PaymentProvider. Reserve Oceanpayment signing, checkout and verified callback handling for a later integration.
