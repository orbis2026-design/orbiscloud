import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { auth } from "@/auth";
import { fetchLinkedAccounts } from "@/lib/orbis-cloud";
import { createTebexCheckoutSession, checkoutRequestSchema } from "@/lib/tebex/checkout";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.accessToken || !session.discordId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const linked = await fetchLinkedAccounts({
    discordAccessToken: session.accessToken,
    expectedDiscordId: session.discordId,
  });

  if (linked.length === 0) {
    return NextResponse.json(
      { error: "Checkout requires at least one linked Minecraft account" },
      { status: 400 },
    );
  }

  const purchaser = linked[0];
  const checkoutReferenceId = randomUUID();

  const parsed = checkoutRequestSchema.safeParse({
    ...((body as Record<string, unknown>) || {}),
    purchaserUuid: purchaser.uuid,
    purchaserDiscordId: session.discordId,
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
        purchaserDiscordId: session.discordId,
        purchaserUuid: purchaser.uuid,
      },
    },
    select: { id: true },
  });

  const checkout = await createTebexCheckoutSession({
    lines: parsed.data.lines,
    receiverIgn: parsed.data.receiverIgn,
    giftIgn: parsed.data.giftIgn,
    purchaserUuid: purchaser.uuid,
    purchaserDiscordId: session.discordId,
    checkoutReferenceId,
  });

  await prisma.siteEvent.create({
    data: {
      type: "tebex.checkout.created",
      metadata: {
        checkoutReferenceId,
        basketIdent: checkout.basketIdent,
        precreateEventId: precreateEvent.id,
        purchaserDiscordId: session.discordId,
        purchaserUuid: purchaser.uuid,
      },
    },
  });

  return NextResponse.json({
    checkoutUrl: checkout.checkoutUrl,
    basketIdent: checkout.basketIdent,
    checkoutReferenceId,
  });
}
