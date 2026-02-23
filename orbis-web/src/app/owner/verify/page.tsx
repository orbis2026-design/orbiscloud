import { requireOwnerIdentity } from "@/lib/session";
import { OwnerVerifyForm } from "@/app/owner/verify/owner-verify-form";

export default async function OwnerVerifyPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string }>;
}) {
  await requireOwnerIdentity();
  const params = await searchParams;
  const next = params?.next && params.next.startsWith("/") ? params.next : "/owner";

  return <OwnerVerifyForm next={next} />;
}
