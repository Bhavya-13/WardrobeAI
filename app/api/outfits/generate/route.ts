import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { GeminiError } from "@/lib/gemini";
import { generateOutfits } from "@/lib/outfits";
import { loadStylistContext } from "@/lib/stylist";

// Room for the better model plus the fallback model if the first is busy.
export const maxDuration = 120;

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }

  let body: { occasion?: string; note?: string; count?: number; glasses?: string } = {};
  try {
    body = await request.json();
  } catch {}
  const occasion = String(body.occasion ?? "").trim().slice(0, 80) || "Casual day out";
  const note = String(body.note ?? "").trim().slice(0, 200);
  const count = Math.min(5, Math.max(1, Number(body.count) || 3));

  const ctx = await loadStylistContext(supabase, body.glasses);
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  try {
    const drafts = await generateOutfits({
      items: ctx.items,
      occasion,
      note,
      count,
      glassesMode: ctx.glassesMode,
      history: ctx.history,
    });

    if (drafts.length === 0) {
      return NextResponse.json(
        { error: "The AI could not build a valid outfit this time. Please try again." },
        { status: 502 }
      );
    }

    const { error: insErr } = await supabase.from("outfits").insert(
      drafts.map((d) => ({
        user_id: user.id,
        occasion,
        name: d.name,
        reason: d.reason,
        item_ids: d.itemIds,
      }))
    );
    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, created: drafts.length, warning: ctx.warning });
  } catch (e) {
    if (e instanceof GeminiError) {
      if (e.status === 429 || e.status === 500 || e.status === 503) {
        return NextResponse.json(
          {
            error: "The AI is busy (free tier limit). Wait about a minute and try again.",
            retry: true,
          },
          { status: e.status === 429 ? 429 : 503 }
        );
      }
      if ([400, 401, 403, 404].includes(e.status)) {
        return NextResponse.json({ error: e.message, fatal: true }, { status: 500 });
      }
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Could not generate outfits" },
      { status: 502 }
    );
  }
}
