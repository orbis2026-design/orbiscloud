"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { hasRole } from "@/lib/rbac";
import { callControlAgent, assertDestructiveControls } from "@/lib/orbis-control";

async function requireAdmin() {
  const session = await auth();
  if (!session || !hasRole(session.user.role, ["ADMIN"])) {
    throw new Error("Unauthorized");
  }
  return session;
}

export async function restartServiceAction(formData: FormData) {
  await requireAdmin();

  const host = String(formData.get("host") ?? "").trim();
  const service = String(formData.get("service") ?? "").trim();
  if (!host || !service) throw new Error("Missing host or service");

  assertDestructiveControls({
    host,
    service,
    action: "restart",
    stepUpToken: String(formData.get("stepUpToken") ?? ""),
    stepUpAt: String(formData.get("stepUpAt") ?? ""),
    confirmationToken: String(formData.get("confirmationToken") ?? ""),
    breakGlassToken: String(formData.get("breakGlassToken") ?? ""),
    breakGlassExpiresAt: String(formData.get("breakGlassExpiresAt") ?? ""),
  });

  await callControlAgent({ host, service, action: "restart" });
  revalidatePath("/admin/control/overview");
}

export async function stopServiceAction(formData: FormData) {
  await requireAdmin();

  const host = String(formData.get("host") ?? "").trim();
  const service = String(formData.get("service") ?? "").trim();
  if (!host || !service) throw new Error("Missing host or service");

  assertDestructiveControls({
    host,
    service,
    action: "stop",
    stepUpToken: String(formData.get("stepUpToken") ?? ""),
    stepUpAt: String(formData.get("stepUpAt") ?? ""),
    confirmationToken: String(formData.get("confirmationToken") ?? ""),
    breakGlassToken: String(formData.get("breakGlassToken") ?? ""),
    breakGlassExpiresAt: String(formData.get("breakGlassExpiresAt") ?? ""),
  });

  await callControlAgent({ host, service, action: "stop" });
  revalidatePath("/admin/control/overview");
}

export async function disableServiceAction(formData: FormData) {
  await requireAdmin();

  const host = String(formData.get("host") ?? "").trim();
  const service = String(formData.get("service") ?? "").trim();
  if (!host || !service) throw new Error("Missing host or service");

  assertDestructiveControls({
    host,
    service,
    action: "disable",
    stepUpToken: String(formData.get("stepUpToken") ?? ""),
    stepUpAt: String(formData.get("stepUpAt") ?? ""),
    confirmationToken: String(formData.get("confirmationToken") ?? ""),
    breakGlassToken: String(formData.get("breakGlassToken") ?? ""),
    breakGlassExpiresAt: String(formData.get("breakGlassExpiresAt") ?? ""),
  });

  await callControlAgent({ host, service, action: "disable" });
  revalidatePath("/admin/control/overview");
}
