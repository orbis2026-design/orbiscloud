"use server";

import { clearCart } from "@/lib/cart";
import { prisma } from "@/lib/db";
import { auth } from "@/auth";

export async function clearCartAction() {
  await clearCart();
  const session = await auth();
  await prisma.siteEvent.create({
    data: { type: "store.clear_cart", metadata: { userId: session?.user?.id ?? null } },
  });
}
