import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

export const runtime = "nodejs";

const ANALYTICS_PATH = path.join(process.cwd(), "data", "analytics.ndjson");

// Extremely lightweight event collector for a single-node deployment.
// It intentionally stores only coarse events to help you tune the funnel.
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const event = typeof body?.event === "string" ? body.event : "unknown";
    const props = typeof body?.props === "object" && body?.props ? body.props : {};

    // Basic size guard.
    const line = JSON.stringify({
      ts: Date.now(),
      event,
      props,
    });

    if (line.length > 8_000) {
      return NextResponse.json({ ok: false, error: "payload_too_large" }, { status: 413 });
    }

    await fs.mkdir(path.dirname(ANALYTICS_PATH), { recursive: true });
    await fs.appendFile(ANALYTICS_PATH, line + "\n", "utf8");
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "bad_request" }, { status: 400 });
  }
}
