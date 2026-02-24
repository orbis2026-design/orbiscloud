import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createTebexCheckoutSession, checkoutRequestSchema } from "@/lib/tebex/checkout";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const checkoutReferenceId = randomUUID();

  const parsed = checkoutRequestSchema.safeParse({
    ...((body as Record<string, unknown>) || {}),
    checkoutReferenceId,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payload" },
      { status: 400 },
    );
  }

  const precreateEvent = await prisma.siteEvent.create({
    data: {
      type: "tebex.checkout.precreate",
      metadata: {
        checkoutReferenceId,
        productKeys: parsed.data.lines.map((line) => line.key),
        finalizedReceiverIgn: parsed.data.receiverIgn,
        giftNote: parsed.data.giftIgn ?? null,
      },
    },
    select: { id: true },
  });

  const checkout = await createTebexCheckoutSession({
    lines: parsed.data.lines,
    receiverIgn: parsed.data.receiverIgn,
    giftIgn: parsed.data.giftIgn,
    checkoutReferenceId,
  });

  await prisma.siteEvent.create({
    data: {
      type: "tebex.checkout.created",
      metadata: {
        checkoutReferenceId,
        basketIdent: checkout.basketIdent,
        precreateEventId: precreateEvent.id,
      },
    },
  });

  return NextResponse.json({
    checkoutUrl: checkout.checkoutUrl,
    basketIdent: checkout.basketIdent,
    checkoutReferenceId,
  });
}
