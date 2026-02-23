import { NextResponse } from "next/server";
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

  const parsed = checkoutRequestSchema.safeParse({
    ...((body as Record<string, unknown>) || {}),
    discordId: session.discordId,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payload" },
      { status: 400 },
    );
  }

  const linked = await fetchLinkedAccounts({
    discordAccessToken: session.accessToken,
    expectedDiscordId: session.discordId,
  });
  const receiver = linked.find(
    (row) => row.ign.toLowerCase() === parsed.data.receiverIgn.toLowerCase(),
  );

  if (!receiver) {
    return NextResponse.json(
      { error: "receiverIgn must be one of your linked accounts" },
      { status: 400 },
    );
  }

  await prisma.siteEvent.create({
    data: {
      type: "tebex.checkout.precreate",
      metadata: {
        productKeys: parsed.data.lines.map((line) => line.key),
        receiverIgn: parsed.data.receiverIgn,
        giftIgn: parsed.data.giftIgn ?? null,
        discordId: session.discordId,
        uuid: receiver.uuid,
      },
    },
  });

  const checkout = await createTebexCheckoutSession({
    lines: parsed.data.lines,
    receiverIgn: parsed.data.receiverIgn,
    giftIgn: parsed.data.giftIgn,
    uuid: receiver.uuid,
    discordId: session.discordId,
  });

  return NextResponse.json({
    checkoutUrl: checkout.checkoutUrl,
    basketIdent: checkout.basketIdent,
  });
}
