import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const authMock = vi.fn();

vi.mock("@/auth", () => ({
  auth: authMock,
}));

vi.mock("@/lib/settings", () => ({
  getThemeSettings: vi.fn(async () => ({ brandName: "Orbis" })),
  getStoreSettings: vi.fn(async () => ({ currencyOptions: [{ code: "USD", symbol: "$", label: "USD" }], currencyCode: "USD" })),
}));

vi.mock("@/components/gradient-text", () => ({
  GradientText: ({ text }: { text: string }) => <span>{text}</span>,
}));

vi.mock("@/components/cart-badge", () => ({ CartBadge: () => <div>cart</div> }));
vi.mock("@/components/auth-buttons", () => ({ AuthButtons: () => <div>auth</div> }));
vi.mock("@/components/server-ip-badge", () => ({ ServerIpBadge: () => <div>ip</div> }));
vi.mock("@/components/account-linked-chip", () => ({ AccountLinkedChip: () => <div>chip</div> }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => <div>theme</div> }));
vi.mock("@/components/currency-switcher", () => ({ CurrencySwitcher: () => <div>currency</div> }));
vi.mock("@/components/smart-link", () => ({
  SmartLink: ({ href, children, ...props }: { href: string; children: import("react").ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe("SiteHeader role affordances", () => {
  it("USER has no admin or owner affordances", async () => {
    authMock.mockResolvedValue({ user: { role: "USER" } });
    const { SiteHeader } = await import("@/components/site-header");
    const html = renderToStaticMarkup(await SiteHeader());

    expect(html).not.toContain('aria-label="Admin access"');
    expect(html).not.toContain('aria-label="Owner access"');
  });

  it("ADMIN non-owner has only admin affordance", async () => {
    authMock.mockResolvedValue({ user: { role: "ADMIN", isOwner: false } });
    const { SiteHeader } = await import("@/components/site-header");
    const html = renderToStaticMarkup(await SiteHeader());

    expect(html).toContain('aria-label="Admin access"');
    expect(html).not.toContain('aria-label="Owner access"');
  });

  it("OWNER has admin and owner affordances", async () => {
    authMock.mockResolvedValue({ user: { role: "USER", isOwner: true } });
    const { SiteHeader } = await import("@/components/site-header");
    const html = renderToStaticMarkup(await SiteHeader());

    expect(html).toContain('aria-label="Admin access"');
    expect(html).toContain('aria-label="Owner access"');
  });
});
