"use server";

import { z } from "zod";
import { addToCart } from "@/lib/cart";
import { prisma } from "@/lib/db";
import { auth } from "@/auth";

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
