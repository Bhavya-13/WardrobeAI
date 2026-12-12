import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/user";
import { imageUrl } from "@/lib/imgUrl";
import AppHeader from "../../components/AppHeader";
import OutfitCard, { type OutfitView } from "../../outfits/OutfitCard";
import TripActions from "./TripActions";
import PackingList, { type PackPiece } from "./PackingList";
import AddOutfits, { type PickOutfit } from "./AddOutfits";
import RemoveFromTrip from "./RemoveFromTrip";
import { CATEGORY_ORDER, pretty } from "@/lib/wardrobe";
import { addDaysIso, formatWornDate } from "@/lib/dates";

// Per-user page (reads the login cookie), so it renders on every request.
export const instant = false;

const UUID = /^[0-9a-f-]{36}$/i;

type OutfitRow = {
  id: string;
  occasion: string | null;
  name: string | null;
  reason: string | null;
  item_ids: string[] | null;
  liked: boolean | null;
  worn_count: number | null;
  source: string | null;
  trip_id: string | null;
  trip_day: number | null;
};

type ItemInfo = {
  id: string;
  image_path: string;
  thumb_path: string | null;
  category: string | null;
  subtype: string | null;
  color: string | null;
};

const OUTFIT_COLS =
  "id, occasion, name, reason, item_ids, liked, worn_count, source, trip_id, trip_day";

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ add?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) redirect("/login");
  if (!UUID.test(id)) notFound();

  const [tripRes, aiRes, linkRes, packedRes, allRes, itemsRes] = await Promise.all([
    supabase
      .from("trips")
      .select(
        "id, city, days, start_date, note, weather, temp_low, temp_high, rain, tips, must_ids, kind"
      )
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle(),
    // outfits the AI planned for this trip
    supabase
      .from("outfits")
      .select(OUTFIT_COLS)
      .eq("trip_id", id)
      .eq("hidden", false)
      .is("deleted_at", null)
      .order("trip_day", { ascending: true })
      .order("created_at", { ascending: true }),
    // outfits you added yourself
    supabase
      .from("trip_outfits")
      .select("outfit_id")
      .eq("trip_id", id)
      .order("created_at", { ascending: true }),
    supabase.from("trip_packed").select("item_id").eq("trip_id", id),
    // your outfits, for the "Add outfits" picker
    supabase
      .from("outfits")
      .select(OUTFIT_COLS)
      .eq("hidden", false)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("items")
      .select("id, image_path, thumb_path, category, subtype, color")
      .is("deleted_at", null)
      .limit(500),
  ]);

  const trip = tripRes.data;
  if (!trip) notFound();

  const aiRows = (aiRes.data ?? []) as unknown as OutfitRow[];
  const allRows = (allRes.data ?? []) as unknown as OutfitRow[];
  const linkIds = (linkRes.data ?? []).map((r) => r.outfit_id as string);

  const outfitById = new Map(allRows.map((o) => [o.id, o]));
  const missing = linkIds.filter((x) => !outfitById.has(x));
  if (missing.length > 0) {
    const { data } = await supabase
      .from("outfits")
      .select(OUTFIT_COLS)
      .in("id", missing)
      .eq("hidden", false)
      .is("deleted_at", null);
    for (const o of (data ?? []) as unknown as OutfitRow[]) outfitById.set(o.id, o);
  }

  const aiIds = new Set(aiRows.map((o) => o.id));
  const linkSet = new Set(linkIds);
  const pickedRows = linkIds
    .map((x) => outfitById.get(x))
    .filter((o): o is OutfitRow => Boolean(o) && !aiIds.has(o!.id));

  const itemById = new Map<string, ItemInfo>();
  for (const r of (itemsRes.data ?? []) as unknown as ItemInfo[]) itemById.set(r.id, r);

  const shownPath = (i: ItemInfo) => i.thumb_path ?? i.image_path;
  const labelOf = (i: ItemInfo) =>
    pretty(
      [i.color && i.color !== "unknown" ? i.color : null, i.subtype ?? i.category]
        .filter(Boolean)
        .join(" ")
    );
  const byCategory = (a: ItemInfo, b: ItemInfo) =>
    (CATEGORY_ORDER[a.category ?? "other"] ?? 9) - (CATEGORY_ORDER[b.category ?? "other"] ?? 9);

  const toView = (o: OutfitRow): OutfitView => {
    const ids = o.item_ids ?? [];
    return {
      id: o.id,
      name: o.name ?? "Outfit",
      reason: o.reason ?? "",
      occasion: o.occasion ?? "",
      liked: o.liked ?? null,
      worn_count: o.worn_count ?? 0,
      itemIds: ids,
      mine: o.source === "user",
      items: ids
        .map((iid) => itemById.get(iid))
        .filter((x): x is ItemInfo => Boolean(x))
        .sort(byCategory)
        .map((i) => ({ id: i.id, key: shownPath(i), url: imageUrl(shownPath(i)), label: labelOf(i) })),
    };
  };

  // ---- Packing list: every piece across all outfits on this trip, with a count
  const tripOutfits = [...aiRows, ...pickedRows];
  const usage = new Map<string, number>();
  for (const o of tripOutfits) {
    for (const iid of new Set(o.item_ids ?? [])) {
      if (itemById.has(iid)) usage.set(iid, (usage.get(iid) ?? 0) + 1);
    }
  }
  const mustIds = (trip.must_ids as string[] | null) ?? [];
  const mustSet = new Set(mustIds);
  const pieces: PackPiece[] = Array.from(usage.keys())
    .map((iid) => itemById.get(iid)!)
    .sort((a, b) => Number(mustSet.has(b.id)) - Number(mustSet.has(a.id)) || byCategory(a, b))
    .map((i) => ({
      id: i.id,
      url: imageUrl(shownPath(i)),
      label: labelOf(i),
      category: i.category ?? "other",
      count: usage.get(i.id) ?? 0,
      must: mustSet.has(i.id),
    }));
  const packedIds = (packedRes.data ?? [])
    .map((r) => r.item_id as string)
    .filter((x) => usage.has(x));
  const unusedMust = mustIds
    .map((iid) => itemById.get(iid))
    .filter((x): x is ItemInfo => Boolean(x) && !usage.has(x!.id));

  // ---- Outfits you can still add
  const pickOptions: PickOutfit[] = allRows
    .filter((o) => !aiIds.has(o.id) && !linkSet.has(o.id))
    .map((o) => {
      const items = (o.item_ids ?? [])
        .map((iid) => itemById.get(iid))
        .filter((x): x is ItemInfo => Boolean(x))
        .sort(byCategory);
      return {
        id: o.id,
        name: o.name ?? "Outfit",
        occasion: o.occasion ?? "",
        liked: o.liked === true,
        mine: o.source === "user",
        thumbs: items.slice(0, 3).map((i) => imageUrl(shownPath(i))),
        count: items.length,
      };
    })
    .filter((o) => o.count > 0);

  // ---- AI outfits grouped by day
  const byDay = new Map<number, OutfitView[]>();
  for (const o of aiRows) {
    const d = o.trip_day ?? 1;
    byDay.set(d, [...(byDay.get(d) ?? []), toView(o)]);
  }
  const dayNumbers = Array.from(byDay.keys()).sort((a, b) => a - b);

  const manual = trip.kind === "manual";
  const days = (trip.days as number | null) ?? null;
  const start = trip.start_date as string | null;
  const dateRange = start
    ? days && days > 1
      ? `${formatWornDate(start)} - ${formatWornDate(addDaysIso(start, days - 1))}`
      : formatWornDate(start)
    : null;
  const temps =
    trip.temp_low != null && trip.temp_high != null
      ? `${trip.temp_low}°C to ${trip.temp_high}°C`
      : null;
  const tips = (trip.tips as string[] | null) ?? [];
  const name = user.name ?? user.email ?? "there";

  const subtitle = [
    manual ? "Your packing list" : days ? `${days} ${days === 1 ? "day" : "days"}` : null,
    dateRange,
    (trip.note as string | null) || null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="min-h-screen bg-cream pb-28 text-ink md:pb-12">
      <AppHeader name={name} active="trips" />

      <main className="fade-up mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        <Link href="/trips" className="text-sm text-ink/60 hover:text-ink">
          &larr; All trips
        </Link>

        <div className="mb-6 mt-3">
          <h1 className="font-display text-3xl capitalize tracking-tight sm:text-4xl">
            {trip.city as string}
          </h1>
          {subtitle && <p className="mt-1 text-sm text-ink/60">{subtitle}</p>}
        </div>

        {(trip.weather || temps) && (
          <section className="card mb-4 flex items-center gap-4 p-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-sage-soft/70 text-lg">
              {trip.rain ? "☂" : "☀"}
            </div>
            <div className="min-w-0">
              <p className="font-display text-lg leading-tight">
                {[temps, trip.rain ? "rain likely" : null].filter(Boolean).join(", ")}
              </p>
              {trip.weather && <p className="text-xs text-ink/60">{trip.weather as string}</p>}
              <p className="mt-0.5 text-[11px] text-ink/40">Usual weather (AI estimate, not a forecast)</p>
            </div>
          </section>
        )}

        <PackingList
          tripId={trip.id as string}
          pieces={pieces}
          initialPacked={packedIds}
          outfitCount={tripOutfits.length}
        />

        {(unusedMust.length > 0 || tips.length > 0) && (
          <div className="mb-8 space-y-3">
            {unusedMust.length > 0 && (
              <p className="rounded-2xl bg-blush/50 px-4 py-3 text-sm text-ink/75">
                Must-pack pieces not in any outfit yet:{" "}
                <span className="capitalize">{unusedMust.map(labelOf).join(", ")}</span>. Add an
                outfit with them, or pack them anyway.
              </p>
            )}
            {tips.length > 0 && (
              <ul className="space-y-1.5 rounded-2xl bg-sage-soft/50 p-4 text-sm text-ink/75">
                {tips.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* AI-planned days */}
        {dayNumbers.map((d) => (
          <section key={d} className="mb-8">
            <h2 className="mb-3 font-display text-2xl">
              Day {d}
              {start && (
                <span className="ml-2 text-base text-ink/50">
                  {formatWornDate(addDaysIso(start, d - 1))}
                </span>
              )}
            </h2>
            <div className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {(byDay.get(d) ?? []).map((v) => (
                <OutfitCard key={v.id} outfit={v} />
              ))}
            </div>
          </section>
        ))}

        {/* outfits you picked */}
        <section className="mb-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl">
              {manual || dayNumbers.length === 0 ? "Outfits on this trip" : "Outfits you added"}
              {pickedRows.length > 0 && (
                <span className="ml-2 text-base text-ink/50">{pickedRows.length}</span>
              )}
            </h2>
            <AddOutfits
              tripId={trip.id as string}
              outfits={pickOptions}
              autoOpen={sp.add === "1" && pickedRows.length === 0}
            />
          </div>
          {pickedRows.length === 0 ? (
            <div className="card px-6 py-10 text-center">
              <p className="text-sm text-ink/60">
                {manual
                  ? "Tap Add outfits and tick the ones you want to take. Liked and your own outfits are one tap away."
                  : "Want to take another look too? Add any outfit you like and its pieces join the packing list."}
              </p>
            </div>
          ) : (
            <div className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {pickedRows.map((o) => (
                <div key={o.id} className="flex flex-col">
                  <OutfitCard outfit={toView(o)} />
                  <RemoveFromTrip tripId={trip.id as string} outfitId={o.id} />
                </div>
              ))}
            </div>
          )}
        </section>

        <TripActions tripId={trip.id as string} />
      </main>
    </div>
  );
}
