"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { stableUrl } from "@/lib/urlCache";
import { todayIso } from "@/lib/dates";
import { UNDO_MS } from "@/lib/wardrobe";
import WearModal from "../components/WearModal";
import OutfitBuilder, { type ClosetPick } from "./OutfitBuilder";

export type OutfitView = {
  id: string;
  name: string;
  reason: string;
  occasion: string;
  liked: boolean | null;
  worn_count: number;
  itemIds: string[]; // every item in the outfit (kept for the Worn diary)
  items: { id: string; key: string; url: string; label: string }[];
  mine?: boolean; // you made this one yourself
  tripId?: string | null; // set when the outfit belongs to a trip
};

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20.5s-7.5-4.6-9.2-9.2A5 5 0 0 1 12 6.6a5 5 0 0 1 9.2 4.7c-1.7 4.6-9.2 9.2-9.2 9.2z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  );
}

export default function OutfitCard({
  outfit,
  pickItems,
}: {
  outfit: OutfitView;
  // your closet, for "Tweak" (start a new outfit from this one); hidden when absent
  pickItems?: ClosetPick[];
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [removed, setRemoved] = useState<null | "deleted" | "hidden">(null);
  // shown straight away; the database catches up in the background
  const [liked, setLiked] = useState<boolean | null>(outfit.liked);
  const [worn, setWorn] = useState(outfit.worn_count);
  // the "where did you wear it?" pop-up (holds today's date from the moment you tapped)
  const [wearing, setWearing] = useState<{ today: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [tweaking, setTweaking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setLiked(outfit.liked);
    setWorn(outfit.worn_count);
  }, [outfit.liked, outfit.worn_count]);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
      if (savedTimer.current) clearTimeout(savedTimer.current);
    };
  }, []);

  const refresh = () => startTransition(() => router.refresh());

  // Saves a change quietly. If it fails, the card goes back to how it was.
  async function save(values: Record<string, unknown>, revert: () => void) {
    const supabase = createClient();
    const { error } = await supabase
      .from("outfits")
      .update(values)
      .eq("id", outfit.id);
    if (error) revert();
    else refresh();
  }

  function toggleLike() {
    const prev = liked;
    const next = prev === true ? null : true;
    setLiked(next);
    void save({ liked: next }, () => setLiked(prev));
  }

  function openWear() {
    setWearing({ today: todayIso() });
  }

  // Adds an entry to the Worn diary (with where and when), then updates this card.
  async function logWear(place: string, date: string): Promise<string | null> {
    const supabase = createClient();
    const { error: wearErr } = await supabase.from("outfit_wears").insert({
      outfit_id: outfit.id,
      outfit_name: outfit.name,
      occasion: outfit.occasion,
      item_ids: outfit.itemIds,
      place: place || null,
      worn_on: date,
    });
    if (wearErr) return "Could not save that. Please try again.";

    const prevWorn = worn;
    const prevLiked = liked;
    setWorn(prevWorn + 1);
    if (prevLiked === null) setLiked(true);

    const values: Record<string, unknown> = { worn_count: prevWorn + 1 };
    if (date === todayIso()) values.last_worn_at = new Date().toISOString();
    if (prevLiked === null) values.liked = true;
    void save(values, () => {
      setWorn(prevWorn);
      setLiked(prevLiked);
    });

    setSaved(true);
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSaved(false), 5000);
    return null;
  }

  // No popup: the card is hidden at once and can be brought back with Undo.
  async function removeWith(kind: "deleted" | "hidden") {
    setBusy(true);
    setRemoved(kind);
    const supabase = createClient();
    const values =
      kind === "deleted"
        ? { deleted_at: new Date().toISOString() }
        : { hidden: true, liked: false }; // "Not for me" also teaches the AI
    const { error } = await supabase
      .from("outfits")
      .update(values)
      .eq("id", outfit.id);
    setBusy(false);
    if (error) {
      setRemoved(null);
      return;
    }
    timer.current = setTimeout(refresh, UNDO_MS);
  }

  async function undo() {
    if (timer.current) clearTimeout(timer.current);
    const was = removed;
    setRemoved(null);
    const supabase = createClient();
    const values =
      was === "deleted"
        ? { deleted_at: null }
        : { hidden: false, liked: outfit.liked };
    await supabase.from("outfits").update(values).eq("id", outfit.id);
    refresh();
  }

  if (removed) {
    return (
      <article className="flex items-center justify-between gap-3 self-start rounded-3xl bg-sand/50 px-5 py-6 text-sm">
        <span className="text-ink/70">
          {removed === "deleted"
            ? "Outfit deleted."
            : "Hidden. I will avoid looks like this."}
        </span>
        <button onClick={undo} disabled={busy} className="btn btn-ghost btn-sm">
          Undo
        </button>
      </article>
    );
  }

  const shown = outfit.items.slice(0, 4);
  const extra = outfit.items.length - shown.length;
  const cols = Math.max(shown.length, 1);

  const action =
    "flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-medium transition active:scale-95 disabled:opacity-50";

  return (
    <>
      {/* self-start: the card is only as tall as its content (no empty space) */}
      <article className="card flex flex-col self-start overflow-hidden">
        {outfit.items.length === 0 ? (
          <div className="flex h-28 items-center justify-center bg-sand/40 text-xs text-ink/50">
            These items were removed
          </div>
        ) : (
          <div
            className="grid h-28 gap-1 bg-paper p-1.5 sm:h-32"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {shown.map((it, idx) => (
              <div key={it.id} className="relative h-full min-w-0 overflow-hidden rounded-2xl bg-sand/40">
                {it.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={stableUrl(it.key, it.url)}
                    suppressHydrationWarning
                    alt={it.label}
                    title={it.label}
                    className="h-full w-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <div className="skeleton h-full w-full" />
                )}
                {idx === shown.length - 1 && extra > 0 && (
                  <span className="absolute inset-0 grid place-items-center bg-ink/55 text-sm font-medium text-cream">
                    +{extra}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="px-4 pb-2 pt-3">
          <h3 className="line-clamp-1 font-display text-lg leading-tight" title={outfit.name}>
            {outfit.name}
          </h3>

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {outfit.occasion && (
              <span className="rounded-full bg-sand/70 px-2 py-0.5 text-[11px] text-ink/70">
                {outfit.occasion}
              </span>
            )}
            {outfit.mine && (
              <span className="rounded-full bg-sage-soft px-2 py-0.5 text-[11px] text-ink/70">
                Made by you
              </span>
            )}
            {outfit.tripId && (
              <Link
                href={`/trips/${outfit.tripId}`}
                className="rounded-full bg-blush/70 px-2 py-0.5 text-[11px] text-ink/70 hover:underline"
              >
                From a trip
              </Link>
            )}
          </div>

          {outfit.reason && (
            <p className="mt-2 line-clamp-2 text-sm leading-snug text-ink/70" title={outfit.reason}>
              {outfit.reason}
            </p>
          )}
          <p
            className="mt-1 line-clamp-1 text-xs capitalize text-ink/45"
            title={outfit.items.map((i) => i.label).join(" + ")}
          >
            {outfit.items.map((i) => i.label).join(" + ")}
          </p>

          {saved && (
            <p className="mt-2 text-xs text-sage">
              Saved to your{" "}
              <Link href="/worn" className="underline">
                Worn diary
              </Link>
              .
            </p>
          )}
        </div>

        {/* all actions on one line */}
        <div
          className={`mt-auto grid gap-0.5 border-t border-line px-1.5 py-1 ${
            pickItems && pickItems.length > 0 ? "grid-cols-5" : "grid-cols-4"
          }`}
        >
          <button
            onClick={toggleLike}
            aria-pressed={liked === true}
            className={`${action} ${liked === true ? "text-clay" : "text-ink/60 hover:bg-sand/50"}`}
          >
            <HeartIcon filled={liked === true} />
            {liked === true ? "Liked" : "Like"}
          </button>
          <button
            disabled={busy}
            onClick={() => removeWith("hidden")}
            className={`${action} text-ink/60 hover:bg-sand/50`}
          >
            <NopeIcon />
            Not for me
          </button>
          <button onClick={openWear} className={`${action} text-ink/60 hover:bg-sand/50`}>
            <WoreIcon />
            {worn > 0 ? `Wore it (${worn})` : "Wore it"}
          </button>
          {pickItems && pickItems.length > 0 && (
            <button
              onClick={() => setTweaking(true)}
              className={`${action} text-ink/60 hover:bg-sand/50`}
            >
              <TweakIcon />
              Tweak
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => removeWith("deleted")}
            aria-label="Delete outfit"
            className={`${action} text-ink/45 hover:bg-red-50 hover:text-red-700`}
          >
            <TrashIcon />
            Delete
          </button>
        </div>
      </article>

      {tweaking && pickItems && (
        <OutfitBuilder
          items={pickItems}
          title="Tweak this outfit"
          initialIds={outfit.itemIds}
          initialOccasion={outfit.occasion}
          onClose={() => setTweaking(false)}
        />
      )}

      {wearing && (
        <WearModal
          title="Where did you wear it?"
          subtitle={outfit.name}
          initialDate={wearing.today}
          maxDate={wearing.today}
          saveLabel="Save to diary"
          onSave={logWear}
          onClose={() => setWearing(null)}
        />
      )}
    </>
  );
}

const ico = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function NopeIcon() {
  return (
    <svg {...ico}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M6 6l12 12" />
    </svg>
  );
}

function WoreIcon() {
  return (
    <svg {...ico}>
      <rect x="4" y="5" width="16" height="15" rx="3" />
      <path d="M4 10h16M8 3v4M16 3v4M9.5 15l2 2 3.5-3.5" />
    </svg>
  );
}

function TweakIcon() {
  return (
    <svg {...ico}>
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  );
}
