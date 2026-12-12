import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { GeminiError } from "@/lib/gemini";
import { generateTrip } from "@/lib/outfits";
import { loadStylistContext } from "@/lib/stylist";

// A whole trip is one long AI answer (and may try two models), so give it the
// Hobby plan's full 5 minutes instead of 60 seconds.
export const maxDuration = 300;

import { MAX_TRIP_DAYS, MAX_TRIP_OUTFITS, MAX_MUST_PACK } from "@/lib/wardrobe";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;

const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }

  let body: {
    city?: string;
    days?: number;
    outfits?: number;
    startDate?: string;
    note?: string;
    glasses?: string;
    mustIds?: unknown;
  } = {};
  try {
    body = await request.json();
  } catch {}

  const city = String(body.city ?? "").trim().slice(0, 60);
  if (!city) {
    return NextResponse.json({ error: "Type the city you are going to." }, { status: 400 });
  }
  const days = clampInt(body.days, 1, MAX_TRIP_DAYS, 3);
  const count = clampInt(body.outfits, 1, MAX_TRIP_OUTFITS, days);
  const startDate =
    typeof body.startDate === "string" && ISO.test(body.startDate) ? body.startDate : null;
  const note = String(body.note ?? "").trim().slice(0, 200);

  const ctx = await loadStylistContext(supabase, body.glasses);
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  // Must-pack pieces: only your own, tagged items (anything else is ignored)
  const known = new Set(ctx.items.map((i) => i.id));
  const mustIds = Array.from(
    new Set(
      (Array.isArray(body.mustIds) ? body.mustIds : [])
        .map((x) => String(x))
        .filter((x) => UUID.test(x) && known.has(x))
    )
  ).slice(0, MAX_MUST_PACK);

  try {
    // One AI request plans the whole trip.
    const plan = await generateTrip({
      items: ctx.items,
      city,
      days,
      startDate,
      count,
      note,
      mustIds,
      glassesMode: ctx.glassesMode,
      history: ctx.history,
    });

    if (plan.outfits.length === 0) {
      return NextResponse.json(
        { error: "The AI could not plan valid outfits this time. Please try again." },
        { status: 502 }
      );
    }

    const { data: trip, error: tripErr } = await supabase
      .from("trips")
      .insert({
        user_id: user.id,
        city,
        days,
        start_date: startDate,
        outfit_count: count,
        note: note || null,
        weather: plan.weather || null,
        temp_low: plan.lowC,
        temp_high: plan.highC,
        rain: plan.rain,
        tips: plan.tips,
        must_ids: mustIds,
      })
      .select("id")
      .single();
    if (tripErr || !trip) {
      return NextResponse.json(
        { error: tripErr?.message ?? "Could not save the trip" },
        { status: 500 }
      );
    }

    const { error: insErr } = await supabase.from("outfits").insert(
      plan.outfits.map((o) => ({
        user_id: user.id,
        occasion: o.activity,
        name: o.name,
        reason: o.reason,
        item_ids: o.itemIds,
        trip_id: trip.id,
        trip_day: o.day,
      }))
    );
    if (insErr) {
      // do not leave an empty trip behind
      await supabase.from("trips").delete().eq("id", trip.id);
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      id: trip.id,
      created: plan.outfits.length,
      missingMust: plan.missingMust.length,
      warning: ctx.warning,
    });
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
      { error: e instanceof Error ? e.message : "Could not plan the trip" },
      { status: 502 }
    );
  }
}
