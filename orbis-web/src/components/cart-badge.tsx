import { readCart } from "@/lib/cart";
import { SmartLink } from "@/components/smart-link";

export async function CartBadge() {
  const items = await readCart();
  const count = items.reduce((a, b) => a + b.qty, 0);

  return (
    <SmartLink
      href="/cart"
      className="relative inline-flex h-9 items-center rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white/80 hover:bg-white/10"
    >
      Cart
      {count > 0 ? (
        <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white text-xs font-semibold text-slate-900">
          {count}
        </span>
      ) : null}
    </SmartLink>
  );
}
