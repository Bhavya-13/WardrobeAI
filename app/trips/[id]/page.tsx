import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/user";
import { imageUrl } from "@/lib/imgUrl";
import AppHeader from "../../components/AppHeader";
import OutfitCard, { type OutfitView } from "../../outfits/OutfitCard";
import TripActions from "./TripActions";
import { CATEGORY_ORDER, pretty } from "@/lib/wardrobe";
import { addDaysIso, formatWornDate } from "@/lib/dates";

// Per-user page (reads the login cookie), so it renders on every request.
export const instant = false;

const UUID = /^[0-9a-f-]{36}$/i;

export default async function TripPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) redirect("/login");
  if (!UUID.test(id)) notFound();

  const [tripRes, outfitsRes] = await Promise.all([
    supabase
      .from("trips")
      .select("id, city, days, start_date, note, weather, temp_low, temp_high, rain, tips, must_ids")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("outfits")
      .select("id, occasion, name, reason, item_ids, liked, worn_count, trip_day")
      .eq("trip_id", id)
      .eq("hidden", false)
      .is("deleted_at", null)
      .order("trip_day", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const trip = tripRes.data;
  if (!trip) notFound();
  const outfits = outfitsRes.data ?? [];

  type ItemInfo = {
    id: string;
    image_path: string;
    thumb_path: string | null;
    category: string | null;
    subtype: string | null;
    color: string | null;
  };
  const mustIds = (trip.must_ids as string[] | null) ?? [];
  const itemIds = Array.from(
    new Set([...outfits.flatMap((o) => (o.item_ids as string[] | null) ?? []), ...mustIds])
  );
  const itemById = new Map<string, ItemInfo>();
  if (itemIds.length > 0) {
    const { data: itemRows } = await supabase
      .from("items")
      .select("id, image_path, thumb_path, category, subtype, color")
      .is("deleted_at", null)
      .in("id", itemIds);
    (itemRows ?? []).forEach((r) => itemById.set(r.id as string, r as ItemInfo));
  }

  const shownPath = (i: ItemInfo) => i.thumb_path ?? i.image_path;
  const labelOf = (i: ItemInfo) =>
    pretty(
      [i.color && i.color !== "unknown" ? i.color : null, i.subtype ?? i.category]
        .filter(Boolean)
        .join(" ")
    );
  const byCategory = (a: ItemInfo, b: ItemInfo) =>
    (CATEGORY_ORDER[a.category ?? "other"] ?? 9) -
    (CATEGORY_ORDER[b.category ?? "other"] ?? 9);

  // Packing list: every piece used by the trip's outfits, and how often
  const usage = new Map<string, number>();
  for (const o of outfits) {
    for (const iid of (o.item_ids as string[] | null) ?? []) {
      if (itemById.has(iid)) usage.set(iid, (usage.get(iid) ?? 0) + 1);
    }
  }
  const mustSet = new Set(mustIds);
  const packing = Array.from(usage.keys())
    .map((iid) => itemById.get(iid)!)
    // must-pack pieces first, then by category
    .sort((a, b) => Number(mustSet.has(b.id)) - Number(mustSet.has(a.id)) || byCategory(a, b));
  // must-pack pieces that no outfit uses (the AI missed them, or they were removed)
  const unusedMust = mustIds
    .map((iid) => itemById.get(iid))
    .filter((x): x is ItemInfo => Boolean(x) && !usage.has(x!.id));

  // Outfits grouped by day
  const days = trip.days as number;
  const byDay = new Map<number, OutfitView[]>();
  for (const o of outfits) {
    const ids = (o.item_ids as string[] | null) ?? [];
    const view: OutfitView = {
      id: o.id as string,
      name: (o.name as string | null) ?? "Outfit",
      reason: (o.reason as string | null) ?? "",
      occasion: (o.occasion as string | null) ?? "",
      liked: (o.liked as boolean | null) ?? null,
      worn_count: (o.worn_count as number | null) ?? 0,
      itemIds: ids,
      items: ids
        .map((iid) => itemById.get(iid))
        .filter((x): x is ItemInfo => Boolean(x))
        .sort(byCategory)
        .map((i) => ({
          id: i.id,
          key: shownPath(i),
          url: imageUrl(shownPath(i)),
          label: labelOf(i),
        })),
    };
    const d = (o.trip_day as number | null) ?? 1;
    byDay.set(d, [...(byDay.get(d) ?? []), view]);
  }
  const dayNumbers = Array.from(byDay.keys()).sort((a, b) => a - b);

  const start = trip.start_date as string | null;
  const dateRange = start
    ? days === 1
      ? formatWornDate(start)
      : `${formatWornDate(start)} - ${formatWornDate(addDaysIso(start, days - 1))}`
    : null;
  const temps =
    trip.temp_low != null && trip.temp_high != null
      ? `${trip.temp_low}°C to ${trip.temp_high}°C`
      : null;
  const tips = (trip.tips as string[] | null) ?? [];
  const name = user.name ?? user.email ?? "there";

  return (
    <div className="min-h-screen bg-cream pb-28 text-ink md:pb-12">
      <AppHeader name={name} active="trips" />

      <main className="fade-up mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        <Link href="/trips" className="text-sm text-ink/60 hover:text-ink">
          &larr; All trips
        </Link>

        <div className="mb-6 mt-3">
          <h1 className="font-display text-3xl tracking-tight sm:text-4xl">
            {trip.city as string}
          </h1>
          <p className="mt-1 text-sm text-ink/60">
            {days} {days === 1 ? "day" : "days"}
            {dateRange ? `, ${dateRange}` : ""}
            {trip.note ? ` - ${trip.note as string}` : ""}
          </p>
        </div>

        {(trip.weather || temps) && (
          <section className="card mb-4 p-5">
            <p className="text-xs uppercase tracking-wide text-ink/50">
              Usual weather (AI estimate, not a forecast)
            </p>
            <p className="mt-1 font-display text-xl">
              {[temps, trip.rain ? "rain likely" : null].filter(Boolean).join(", ")}
            </p>
            {trip.weather && (
              <p className="mt-1 text-sm text-ink/70">{trip.weather as string}</p>
            )}
          </section>
        )}

        <section className="card mb-8 p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-xl">Packing list</h2>
            <p className="text-sm text-ink/60">
              {packing.length} {packing.length === 1 ? "piece" : "pieces"} for{" "}
              {outfits.length} {outfits.length === 1 ? "outfit" : "outfits"}
            </p>
          </div>
          {packing.length === 0 ? (
            <p className="mt-3 text-sm text-ink/60">Nothing to pack yet.</p>
          ) : (
            <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6">
              {packing.map((i) => {
                const n = usage.get(i.id) ?? 0;
                const must = mustSet.has(i.id);
                return (
                  <li key={i.id} className="relative text-center">
                    {must && (
                      <span className="absolute left-1.5 top-1.5 z-[1] rounded-full bg-clay px-2 py-0.5 text-[10px] font-medium text-white">
                        Must
                      </span>
                    )}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageUrl(shownPath(i))}
                      alt={labelOf(i)}
                      className="aspect-square w-full rounded-2xl bg-sand/40 object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                    <p className="mt-1 truncate text-xs capitalize text-ink/70">{labelOf(i)}</p>
                    <p className="text-[11px] text-ink/45">
                      {n} {n === 1 ? "outfit" : "outfits"}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          {unusedMust.length > 0 && (
            <p className="mt-4 rounded-2xl bg-blush/50 px-4 py-3 text-sm text-ink/75">
              Not used in any outfit yet:{" "}
              <span className="capitalize">{unusedMust.map(labelOf).join(", ")}</span>. Plan the
              trip again, or check that piece&apos;s tags in Closet.
            </p>
          )}
          {tips.length > 0 && (
            <ul className="mt-5 space-y-1.5 rounded-2xl bg-sage-soft/50 p-4 text-sm text-ink/75">
              {tips.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          )}
        </section>

        {dayNumbers.length === 0 ? (
          <div className="card px-6 py-12 text-center">
            <p className="font-display text-xl">No outfits left in this trip</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-ink/60">
              Plan the trip again from the Trips tab.
            </p>
          </div>
        ) : (
          dayNumbers.map((d) => (
            <section key={d} className="mb-8">
              <h2 className="mb-3 font-display text-2xl">
                Day {d}
                {start && (
                  <span className="ml-2 text-base text-ink/50">
                    {formatWornDate(addDaysIso(start, d - 1))}
                  </span>
                )}
              </h2>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {(byDay.get(d) ?? []).map((v) => (
                  <OutfitCard key={v.id} outfit={v} />
                ))}
              </div>
            </section>
          ))
        )}

        <TripActions tripId={trip.id as string} />
      </main>
    </div>
  );
}
