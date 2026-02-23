"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { addToCart } from "@/lib/cart";
import { prisma } from "@/lib/db";
import { auth } from "@/auth";
import { fetchLinkedAccounts } from "@/lib/orbis-cloud";
import { createTebexCheckoutSession } from "@/lib/tebex/checkout";

const schema = z.object({
  key: z.string().min(1),
  qty: z.number().int().min(1).max(99),
});

export async function addToCartAction(input: z.infer<typeof schema>) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid addToCart input");

  await addToCart(parsed.data.key, parsed.data.qty);

  // Event logging (for ROI/ops). Keep it small and anonymous-safe.
  const session = await auth();
  await prisma.siteEvent.create({
    data: {
      type: "store.add_to_cart",
      metadata: {
        key: parsed.data.key,
        qty: parsed.data.qty,
        userId: session?.user?.id ?? null,
      },
    },
  });
}

const checkoutFormSchema = z.object({
  linesJson: z.string().min(2),
  receiverIgn: z.string().trim().min(1),
  giftIgn: z.string().trim().optional(),
});

export async function createTebexCheckoutAction(formData: FormData) {
  const session = await auth();
  if (!session?.accessToken || !session.discordId) {
    throw new Error("You must be signed in to checkout");
  }

  const parsed = checkoutFormSchema.safeParse({
    linesJson: String(formData.get("linesJson") ?? ""),
    receiverIgn: String(formData.get("receiverIgn") ?? ""),
    giftIgn: String(formData.get("giftIgn") ?? "").trim() || undefined,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid checkout input");
  }

  let lines: Array<{ key: string; qty: number }> = [];
  try {
    lines = JSON.parse(parsed.data.linesJson);
  } catch {
    throw new Error("Invalid checkout lines");
  }

  const linked = await fetchLinkedAccounts({
    discordAccessToken: session.accessToken,
    expectedDiscordId: session.discordId,
  });

  const receiver = linked.find(
    (row) => row.ign.toLowerCase() === parsed.data.receiverIgn.toLowerCase(),
  );
  if (!receiver) {
    throw new Error("receiverIgn must match one of your linked accounts");
  }

  await prisma.siteEvent.create({
    data: {
      type: "tebex.checkout.precreate",
      metadata: {
        productKeys: lines.map((line) => line.key),
        receiverIgn: parsed.data.receiverIgn,
        giftIgn: parsed.data.giftIgn ?? null,
        discordId: session.discordId,
        uuid: receiver.uuid,
      },
    },
  });

  const checkout = await createTebexCheckoutSession({
    lines,
    receiverIgn: parsed.data.receiverIgn,
    giftIgn: parsed.data.giftIgn,
    discordId: session.discordId,
    uuid: receiver.uuid,
  });

  redirect(checkout.checkoutUrl);
}
