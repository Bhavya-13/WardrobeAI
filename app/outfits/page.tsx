import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/user";
import { imageUrl } from "@/lib/imgUrl";
import AppHeader from "../components/AppHeader";
import OutfitGenerator from "./OutfitGenerator";
import OutfitToolbar from "./OutfitToolbar";
import OutfitCard, { type OutfitView } from "./OutfitCard";
import CreateOutfitButton from "./CreateOutfitButton";
import type { ClosetPick } from "./OutfitBuilder";
import { CATEGORY_ORDER, pretty, type GlassesMode } from "@/lib/wardrobe";

// Per-user page (reads the login cookie), so it renders on every request.
export const instant = false;

type View = "all" | "liked" | "mine";

const VIEWS: { key: View; label: string }[] = [
  { key: "all", label: "All" },
  { key: "liked", label: "Liked" },
  { key: "mine", label: "Made by you" },
];

export default async function OutfitsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const sp = await searchParams;
  const view: View = sp.view === "liked" || sp.view === "mine" ? sp.view : "all";

  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) redirect("/login");

  // Three independent questions, asked at the same time (faster than one by one)
  const [profileRes, statsRes, outfitsRes, closetRes] = await Promise.all([
    supabase.from("profiles").select("glasses_mode").maybeSingle(),
    supabase
      .from("items")
      .select("category, tag_status, is_prescription")
      .is("deleted_at", null),
    (() => {
      let q = supabase
        .from("outfits")
        .select("id, occasion, name, reason, item_ids, liked, worn_count, source, trip_id")
        .eq("hidden", false)
        .is("deleted_at", null);
      if (view === "liked") {
        // every outfit you liked, trip outfits included
        q = q.eq("liked", true);
      } else if (view === "mine") {
        q = q.eq("source", "user");
      } else {
        q = q.is("trip_id", null); // trip outfits live on their trip's page
      }
      return q.order("created_at", { ascending: false }).limit(view === "all" ? 24 : 100);
    })(),
    // your clothes, for building outfits yourself
    supabase
      .from("items")
      .select("id, image_path, thumb_path, category, subtype, color")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(300),
  ]);

  const pickItems: ClosetPick[] = (closetRes.data ?? [])
    .map((i) => {
      const path = ((i.thumb_path as string | null) ?? (i.image_path as string)) as string;
      const category = (i.category as string | null) ?? "other";
      return {
        id: i.id as string,
        url: imageUrl(path),
        category,
        label: pretty(
          [
            i.color && i.color !== "unknown" ? (i.color as string) : null,
            (i.subtype as string | null) ?? category,
          ]
            .filter(Boolean)
            .join(" ")
        ),
      };
    })
    .sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9));

  const savedMode = profileRes.data?.glasses_mode as string | undefined;
  const glassesMode: GlassesMode =
    savedMode === "always" || savedMode === "never" ? savedMode : "sometimes";

  // Closet stats, used for helpful hints
  const all = statsRes.data ?? [];
  const done = all.filter((s) => s.tag_status === "done");
  const countCat = (c: string) => done.filter((s) => s.category === c).length;
  const pending = all.length - done.length;
  const rxCount = done.filter(
    (s) => s.category === "eyewear" && s.is_prescription === true
  ).length;

  const hints: string[] = [];
  if (all.length === 0) hints.push("Your closet is empty. Add photos in Closet first.");
  if (pending > 0)
    hints.push(
      `${pending} ${pending === 1 ? "item is" : "items are"} still being tagged. Open Closet and let tagging finish.`
    );
  if (done.length > 0 && countCat("footwear") === 0)
    hints.push("No footwear yet. Add photos of your shoes for complete outfits.");
  if (done.length > 0 && countCat("top") + countCat("one_piece") === 0)
    hints.push("No tops yet. Outfits need a top and a bottom (or a one-piece).");
  if (done.length > 0 && countCat("bottom") + countCat("one_piece") === 0)
    hints.push("No bottoms yet. Outfits need a top and a bottom (or a one-piece).");
  if (glassesMode === "always" && rxCount === 0)
    hints.push(
      "Glasses are set to Always, but no prescription pair is marked. In Closet, tap Edit on your glasses, set the category to Eyewear and tick Prescription."
    );

  const outfits = outfitsRes.data ?? [];
  const itemIds = Array.from(
    new Set(outfits.flatMap((o) => (o.item_ids as string[] | null) ?? []))
  );

  type ItemInfo = {
    id: string;
    image_path: string;
    thumb_path: string | null;
    category: string | null;
    subtype: string | null;
    color: string | null;
  };
  const itemById = new Map<string, ItemInfo>();
  const shownPath = (i: ItemInfo) => i.thumb_path ?? i.image_path;

  if (itemIds.length > 0) {
    const { data: itemRows } = await supabase
      .from("items")
      .select("id, image_path, thumb_path, category, subtype, color")
      .is("deleted_at", null)
      .in("id", itemIds);
    (itemRows ?? []).forEach((r) => itemById.set(r.id as string, r as ItemInfo));
  }

  const views: OutfitView[] = outfits.map((o) => {
    const ids = (o.item_ids as string[] | null) ?? [];
    const items = ids
      .map((id) => itemById.get(id))
      .filter((x): x is ItemInfo => Boolean(x))
      .sort(
        (a, b) =>
          (CATEGORY_ORDER[a.category ?? "other"] ?? 9) -
          (CATEGORY_ORDER[b.category ?? "other"] ?? 9)
      )
      .map((i) => ({
        id: i.id,
        key: shownPath(i),
        url: imageUrl(shownPath(i)),
        label: pretty(
          [i.color && i.color !== "unknown" ? i.color : null, i.subtype ?? i.category]
            .filter(Boolean)
            .join(" ")
        ),
      }));
    return {
      id: o.id as string,
      name: (o.name as string | null) ?? "Outfit",
      reason: (o.reason as string | null) ?? "",
      occasion: (o.occasion as string | null) ?? "",
      liked: (o.liked as boolean | null) ?? null,
      worn_count: (o.worn_count as number | null) ?? 0,
      itemIds: ids,
      items,
      mine: o.source === "user",
      tripId: (o.trip_id as string | null) ?? null,
    };
  });

  const notLikedIds = views.filter((v) => v.liked !== true).map((v) => v.id);
  const name = user.name ?? user.email ?? "there";

  return (
    <div className="min-h-screen bg-cream pb-28 text-ink md:pb-12">
      <AppHeader name={name} active="outfits" />

      <main className="fade-up mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="mb-6">
          <h1 className="font-display text-3xl tracking-tight sm:text-4xl">Outfits</h1>
          <p className="mt-1 text-sm text-ink/60">
            Fresh looks from the clothes you already own.
          </p>
        </div>

        <OutfitGenerator initialGlasses={glassesMode} />

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <CreateOutfitButton items={pickItems} />
          <Link
            href="/trips"
            className="card group flex items-center gap-3 p-4 transition hover:-translate-y-0.5"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sage-soft/80">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="4" y="7" width="16" height="13" rx="2.5" />
                <path d="M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2M9 11v5M15 11v5" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">Plan a trip</span>
              <span className="block text-xs text-ink/60">Outfits for every day + packing list</span>
            </span>
            <span aria-hidden="true" className="text-ink/30 transition group-hover:text-ink/60">
              &rarr;
            </span>
          </Link>
        </div>

        {hints.length > 0 && (
          <div className="mt-3 flex gap-2.5 rounded-2xl bg-blush/40 px-4 py-3 text-xs leading-relaxed text-ink/70">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" className="mt-0.5 shrink-0" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5M12 8h.01" />
            </svg>
            <ul className="space-y-1">
              {hints.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          </div>
        )}

        <h2 id="your-outfits" className="mb-3 mt-10 scroll-mt-24 font-display text-2xl">
          Your outfits
        </h2>

        <nav
          aria-label="Show outfits"
          className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0"
        >
          {VIEWS.map((v) => (
            <Link
              key={v.key}
              href={v.key === "all" ? "/outfits#your-outfits" : `/outfits?view=${v.key}#your-outfits`}
              scroll={false}
              aria-current={view === v.key ? "page" : undefined}
              className={`shrink-0 rounded-full px-4 py-2 text-sm transition ${
                view === v.key
                  ? "bg-ink text-cream"
                  : "border border-line bg-paper text-ink/70 hover:bg-sand/40"
              }`}
            >
              {v.label}
            </Link>
          ))}
        </nav>

        {view === "all" && <OutfitToolbar ids={notLikedIds} />}
        {view !== "all" && views.length > 0 && (
          <p className="mb-3 text-sm text-ink/60">
            {views.length} {views.length === 1 ? "outfit" : "outfits"}
            {view === "liked" ? " you liked, newest first." : " you put together."}
          </p>
        )}
        {views.length === 0 ? (
          <div className="card px-6 py-14 text-center">
            <p className="font-display text-xl">
              {view === "liked"
                ? "No liked outfits yet"
                : view === "mine"
                  ? "You have not made an outfit yet"
                  : "No outfits yet"}
            </p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-ink/60">
              {view === "liked"
                ? "Tap the heart on any outfit and it will be saved here."
                : view === "mine"
                  ? "Tap \u201cMade your own combo?\u201d above to create one."
                  : "Pick an occasion above and tap \u201cMake 3 outfits\u201d, or create one yourself."}
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {views.map((v) => (
              <OutfitCard key={v.id} outfit={v} pickItems={pickItems} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
