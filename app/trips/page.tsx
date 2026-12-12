import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/user";
import AppHeader from "../components/AppHeader";
import TripPlanner from "./TripPlanner";
import NewPackingList from "./NewPackingList";
import { formatWornDate } from "@/lib/dates";
import { imageUrl } from "@/lib/imgUrl";
import { CATEGORY_ORDER, pretty, type GlassesMode } from "@/lib/wardrobe";
import type { PickItem } from "./MustPackPicker";

// Per-user page (reads the login cookie), so it renders on every request.
export const instant = false;

export default async function TripsPage() {
  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) redirect("/login");

  const [profileRes, tripsRes, countRes, itemsRes, linksRes] = await Promise.all([
    supabase.from("profiles").select("glasses_mode").maybeSingle(),
    supabase
      .from("trips")
      .select("id, city, days, start_date, weather, temp_low, temp_high, kind")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("outfits")
      .select("trip_id")
      .not("trip_id", "is", null)
      .eq("hidden", false)
      .is("deleted_at", null),
    // tagged clothes, for choosing must-pack pieces
    supabase
      .from("items")
      .select("id, image_path, thumb_path, category, subtype, color")
      .eq("tag_status", "done")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(150),
    // outfits you added to trips yourself
    supabase.from("trip_outfits").select("trip_id"),
  ]);

  const pickItems: PickItem[] = (itemsRes.data ?? [])
    .map((i) => {
      const path = ((i.thumb_path as string | null) ?? (i.image_path as string)) as string;
      const category = (i.category as string | null) ?? "other";
      return {
        id: i.id as string,
        url: imageUrl(path),
        category,
        label: pretty(
          [i.color && i.color !== "unknown" ? (i.color as string) : null, (i.subtype as string | null) ?? category]
            .filter(Boolean)
            .join(" ")
        ),
      };
    })
    .sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9));

  const savedMode = profileRes.data?.glasses_mode as string | undefined;
  const glassesMode: GlassesMode =
    savedMode === "always" || savedMode === "never" ? savedMode : "sometimes";

  const counts = new Map<string, number>();
  for (const r of [...(countRes.data ?? []), ...(linksRes.data ?? [])]) {
    const id = r.trip_id as string;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const trips = tripsRes.data ?? [];
  const name = user.name ?? user.email ?? "there";

  return (
    <div className="min-h-screen bg-cream pb-28 text-ink md:pb-12">
      <AppHeader name={name} active="trips" />

      <main className="fade-up mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="mb-6">
          <h1 className="font-display text-3xl tracking-tight sm:text-4xl">Trips</h1>
          <p className="mt-1 text-sm text-ink/60">
            Pack less, look good every day.
          </p>
        </div>

        <TripPlanner initialGlasses={glassesMode} items={pickItems} />
        <NewPackingList />

        <h2 className="mb-3 mt-10 font-display text-2xl">Your trips</h2>
        {trips.length === 0 ? (
          <div className="card px-6 py-12 text-center">
            <p className="font-display text-xl">No trips yet</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-ink/60">
              Type a city, pick the days and how many outfits you want, and tap Plan.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {trips.map((t) => {
              const n = counts.get(t.id as string) ?? 0;
              const days = (t.days as number | null) ?? null;
              const temps =
                t.temp_low != null && t.temp_high != null
                  ? `${t.temp_low}-${t.temp_high}°C`
                  : null;
              return (
                <Link
                  key={t.id as string}
                  href={`/trips/${t.id}`}
                  className="card group flex items-center gap-4 p-4 transition hover:-translate-y-0.5"
                >
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-sage-soft/70 text-center leading-none">
                    <span>
                      {days ? (
                        <>
                          <span className="block font-display text-xl">{days}</span>
                          <span className="block text-[10px] uppercase tracking-wide text-ink/55">
                            {days === 1 ? "day" : "days"}
                          </span>
                        </>
                      ) : (
                        <span className="block text-[10px] font-medium uppercase tracking-wide text-ink/60">
                          My
                          <br />
                          list
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 font-display text-xl capitalize leading-tight">
                      {t.city as string}
                    </p>
                    <p className="mt-1 text-xs text-ink/60">
                      {t.start_date ? `From ${formatWornDate(t.start_date as string)} · ` : ""}
                      {n} {n === 1 ? "outfit" : "outfits"}
                    </p>
                    {(t.weather || temps) && (
                      <p className="mt-1.5 line-clamp-1 text-xs text-ink/50" title={(t.weather as string | null) ?? ""}>
                        {temps && (
                          <span className="mr-1.5 rounded-full bg-sand/70 px-2 py-0.5 text-[11px] text-ink/70">
                            {temps}
                          </span>
                        )}
                        {t.weather as string | null}
                      </p>
                    )}
                  </div>
                  <span aria-hidden="true" className="text-ink/30 transition group-hover:translate-x-0.5 group-hover:text-ink/60">
                    &rarr;
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
