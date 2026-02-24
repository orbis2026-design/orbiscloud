import { z } from "zod";
import { prisma } from "@/lib/db";

export const IGN_REGEX = /^[A-Za-z0-9_]{3,16}$/;

export const checkoutRequestSchema = z.object({
  lines: z.array(z.object({ key: z.string().min(1), qty: z.number().int().min(1).max(99) })).min(1),
  receiverIgn: z
    .string()
    .trim()
    .regex(IGN_REGEX, "receiverIgn must be 3-16 chars using letters, numbers, or underscore"),
  giftIgn: z
    .string()
    .trim()
    .regex(IGN_REGEX, "giftIgn must be 3-16 chars using letters, numbers, or underscore")
    .optional()
    .or(z.literal(""))
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : undefined)),
  purchaserUuid: z.string().uuid(),
  purchaserDiscordId: z.string().trim().min(1),
  checkoutReferenceId: z.string().trim().min(8),
});

export type CheckoutRequest = z.infer<typeof checkoutRequestSchema>;

function siteUrl() {
  const base =
    process.env.NEXT_PUBLIC_SITE_URL || process.env.ORBIS_PUBLIC_WEB_URL || "http://localhost:3000";
  return base.replace(/\/$/, "");
}

async function tebexFetch(path: string, init: RequestInit) {
  const res = await fetch(`https://headless.tebex.io${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Tebex API ${path} failed (${res.status})${text ? `: ${text.slice(0, 240)}` : ""}`,
    );
  }

  return res.json();
}

export async function createTebexCheckoutSession(
  input: CheckoutRequest,
): Promise<{ checkoutUrl: string; basketIdent: string }> {
  const parsed = checkoutRequestSchema.parse(input);
  const token = process.env.TEBEX_WEBSTORE_TOKEN;
  if (!token) throw new Error("TEBEX_WEBSTORE_TOKEN is not configured");

  const completeUrl = `${siteUrl()}/cart?checkout=success`;
  const cancelUrl = `${siteUrl()}/cart?checkout=cancelled`;

  const custom = {
    checkout_reference_id: parsed.checkoutReferenceId,
    purchaser_uuid: parsed.purchaserUuid,
    purchaser_discord_id: parsed.purchaserDiscordId,
    finalized_receiver_ign: parsed.receiverIgn,
    ...(parsed.giftIgn ? { gift_note: parsed.giftIgn } : {}),
  };

  const basket = await tebexFetch(`/api/accounts/${token}/baskets`, {
    method: "POST",
    body: JSON.stringify({
      complete_url: completeUrl,
      cancel_url: cancelUrl,
      username: parsed.receiverIgn,
      custom,
      custom_fields: custom,
    }),
  });

  const basketIdent = String((basket as any)?.data?.ident || "").trim();
  if (!basketIdent) throw new Error("Tebex did not return a basket ident");

  for (const line of parsed.lines) {
    const product = await prisma.product.findUnique({
      where: { key: line.key },
      select: { tebexPackageId: true },
    });
    if (!product?.tebexPackageId) {
      throw new Error(`Product ${line.key} is not Tebex-backed`);
    }

    await tebexFetch(`/api/baskets/${basketIdent}/packages`, {
      method: "POST",
      body: JSON.stringify({ package_id: Number(product.tebexPackageId), quantity: line.qty }),
    });
  }

  const authJson = await tebexFetch(
    `/api/baskets/${basketIdent}/auth?returnUrl=${encodeURIComponent(completeUrl)}`,
    {
      method: "GET",
    },
  );

  const checkoutUrl = String((authJson as any)?.data?.url || "").trim();
  if (!checkoutUrl) throw new Error("Tebex did not return a checkout URL");

  return { checkoutUrl, basketIdent };
}
