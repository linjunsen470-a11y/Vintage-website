import { NextResponse } from "next/server";
import { getCfEnv, markOrderPaid } from "@/db";
import { getPaymentProvider } from "@/lib/payments";

export async function POST(request: Request) {
  try {
    const env = await getCfEnv();
    const provider = getPaymentProvider(env);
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

    const { order, storageMode } = await markOrderPaid({
      orderId: verification.orderId,
      orderNumber: verification.orderNumber,
      paymentReference: verification.paymentReference,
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
      storageMode,
    });
  } catch (err) {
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
