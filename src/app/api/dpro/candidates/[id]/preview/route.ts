import { NextResponse } from "next/server";
import { handler } from "@/server/http";
import { requireUser } from "@/server/auth";
import { getDproCandidateLpPreview } from "@/server/services/candidates";

/** First-view preview (OGP or first images) of a candidate's LP, fetched on demand. The browser caches it for a day. */
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await requireUser("review_candidates");
  const preview = await getDproCandidateLpPreview((await params).id);
  return NextResponse.json({ preview }, { headers: { "cache-control": "private, max-age=86400" } });
});
