import { cookies } from "next/headers";
import { z } from "zod";

export const CartSchema = z.array(
  z.object({
    key: z.string().min(1),
    qty: z.number().int().min(1).max(99),
  }),
);

export type CartItem = z.infer<typeof CartSchema>[number];

const COOKIE = "orbis_cart";

export async function readCart(): Promise<CartItem[]> {
  const cookieStore = await cookies();
  const c = cookieStore.get(COOKIE)?.value;
  if (!c) return [];
  try {
    const raw = JSON.parse(c);
    const parsed = CartSchema.safeParse(raw);
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export async function writeCart(items: CartItem[]) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE, JSON.stringify(items), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function addToCart(key: string, qty: number) {
  const items = await readCart();
  const existing = items.find((i) => i.key === key);
  if (existing) existing.qty = Math.min(99, existing.qty + qty);
  else items.push({ key, qty });
  await writeCart(items);
}

export async function clearCart() {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}
