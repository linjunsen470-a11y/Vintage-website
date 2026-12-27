import { NextResponse } from "next/server";
import { DomainError, getCfEnv, markOrderPaid } from "@/db";
import { getWebhookPaymentProvider } from "@/lib/payments";

export async function POST(request: Request) {
  try {
    const env = await getCfEnv();
    const provider = getWebhookPaymentProvider(env);

    if (!provider) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Payment webhook endpoint is disabled until a payment provider is configured.",
        },
        { status: 503 }
      );
    }

    const verification = await provider.verifyWebhook(request);

    if (!verification.valid) {
      return NextResponse.json(
        {
          ok: false,
          provider: verification.provider,
          error: verification.reason ?? "Webhook signature verification failed.",
        },
        { status: 400 }
      );
    }

    if (!verification.paid) {
      if (verification.provider === "oceanpayment") {
        return new Response("receive-ok", {
          status: 200,
          headers: { "Content-Type": "text/plain" },
        });
      }
      return NextResponse.json({
        ok: true,
        provider: verification.provider,
        paid: false,
        orderNumber: verification.orderNumber ?? null,
      });
    }

    const { order, alreadyPaid, storageMode } = await markOrderPaid({
      orderId: verification.orderId,
      orderNumber: verification.orderNumber,
      paymentReference: verification.paymentReference,
      expectedProvider: verification.provider,
      amountUsd: verification.amountUsd,
      currency: verification.currency,
    });

    if (!order) {
      return NextResponse.json(
        {
          ok: false,
          error: "Order referenced in payment webhook was not found.",
        },
        { status: 404 }
      );
    }

    // Oceanpayment expects a literal "receive-ok" body to acknowledge async push callbacks
    if (verification.provider === "oceanpayment") {
      return new Response("receive-ok", {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    }

    return NextResponse.json({
      ok: true,
      provider: verification.provider,
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentReference: order.paymentReference,
      alreadyPaid,
      storageMode,
    });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json(
        {
          ok: false,
          code: err.code,
          error: err.message,
        },
        { status: err.status }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Payment webhook processing failed.",
      },
      { status: 500 }
    );
  }
}
