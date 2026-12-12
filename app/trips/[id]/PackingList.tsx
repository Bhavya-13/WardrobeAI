"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type PackPiece = {
  id: string;
  url: string;
  label: string;
  category: string;
  count: number; // how many outfits on this trip use it
  must: boolean;
};

const GROUPS: { key: string; label: string }[] = [
  { key: "outerwear", label: "Jackets & layers" },
  { key: "top", label: "Tops" },
  { key: "one_piece", label: "One-pieces" },
  { key: "bottom", label: "Bottoms" },
  { key: "footwear", label: "Shoes" },
  { key: "eyewear", label: "Eyewear" },
  { key: "bag", label: "Bags" },
  { key: "accessory", label: "Accessories" },
  { key: "other", label: "Other" },
];
const KNOWN = new Set(GROUPS.map((g) => g.key));
const groupOf = (c: string) => (KNOWN.has(c) ? c : "other");

function Check() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

// Every piece the trip needs, with a count, and a tick box for packing.
export default function PackingList({
  tripId,
  pieces,
  initialPacked,
  outfitCount,
}: {
  tripId: string;
  pieces: PackPiece[];
  initialPacked: string[];
  outfitCount: number;
}) {
  const [packed, setPacked] = useState<Set<string>>(() => new Set(initialPacked));
  const [hidePacked, setHidePacked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const done = pieces.filter((p) => packed.has(p.id)).length;
  const total = pieces.length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  function flip(id: string) {
    setPacked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function toggle(id: string) {
    const was = packed.has(id);
    flip(id); // shown at once, saved in the background
    setError(null);
    const supabase = createClient();
    const { error: err } = was
      ? await supabase.from("trip_packed").delete().eq("trip_id", tripId).eq("item_id", id)
      : await supabase
          .from("trip_packed")
          .upsert(
            { trip_id: tripId, item_id: id },
            { onConflict: "trip_id,item_id", ignoreDuplicates: true }
          );
    if (err) {
      flip(id);
      setError("Could not save that tick. Check your connection and try again.");
    }
  }

  async function untickAll() {
    const before = packed;
    setPacked(new Set());
    const supabase = createClient();
    const { error: err } = await supabase.from("trip_packed").delete().eq("trip_id", tripId);
    if (err) {
      setPacked(before);
      setError("Could not clear the ticks. Please try again.");
    }
  }

  if (total === 0) {
    return (
      <section className="card mb-6 p-5">
        <h2 className="font-display text-xl">Packing list</h2>
        <p className="mt-2 text-sm text-ink/60">
          Add outfits to this trip and every piece you need appears here, with a count.
        </p>
      </section>
    );
  }

  const groups = GROUPS.map((g) => ({
    ...g,
    pieces: pieces.filter((p) => groupOf(p.category) === g.key),
  })).filter((g) => g.pieces.length > 0);

  return (
    <section className="card mb-6 overflow-hidden">
      <div className="p-5 pb-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-xl">Packing list</h2>
          <p className="text-xs text-ink/60">
            {total} {total === 1 ? "piece" : "pieces"} for {outfitCount}{" "}
            {outfitCount === 1 ? "outfit" : "outfits"}
          </p>
        </div>

        {/* summary by type */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {groups.map((g) => (
            <span key={g.key} className="rounded-full bg-sand/60 px-2.5 py-1 text-[11px] text-ink/70">
              {g.label} <span className="font-semibold text-ink">{g.pieces.length}</span>
            </span>
          ))}
        </div>

        {/* progress */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className={done === total ? "font-medium text-sage" : "text-ink/70"}>
              {done === total ? "All packed. Have a great trip!" : `${done} of ${total} packed`}
            </span>
            <span className="flex gap-3">
              <button
                onClick={() => setHidePacked((h) => !h)}
                className="text-ink/55 underline-offset-2 hover:underline"
              >
                {hidePacked ? "Show packed" : "Hide packed"}
              </button>
              {done > 0 && (
                <button onClick={untickAll} className="text-ink/55 underline-offset-2 hover:underline">
                  Untick all
                </button>
              )}
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-sand/60">
            <div className="h-full rounded-full bg-sage transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
      </div>

      <div className="border-t border-line px-3 py-2">
        {groups.map((g) => {
          const list = hidePacked ? g.pieces.filter((p) => !packed.has(p.id)) : g.pieces;
          if (list.length === 0) return null;
          const groupDone = g.pieces.filter((p) => packed.has(p.id)).length;
          return (
            <div key={g.key} className="py-1.5">
              <p className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wider text-ink/45">
                {g.label} · {groupDone}/{g.pieces.length}
              </p>
              <ul>
                {list.map((p) => {
                  const on = packed.has(p.id);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        onClick={() => toggle(p.id)}
                        className="flex w-full items-center gap-3 rounded-2xl px-2 py-1.5 text-left transition hover:bg-sand/40 active:scale-[0.99]"
                      >
                        <span
                          className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition ${
                            on ? "border-sage bg-sage text-white" : "border-ink/20"
                          }`}
                        >
                          {on && <Check />}
                        </span>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.url}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className={`h-11 w-11 shrink-0 rounded-xl bg-sand/40 object-cover transition ${
                            on ? "opacity-40" : ""
                          }`}
                        />
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block truncate text-sm capitalize ${
                              on ? "text-ink/40 line-through" : "text-ink"
                            }`}
                          >
                            {p.label}
                          </span>
                          {p.must && (
                            <span className="mt-0.5 inline-block rounded-full bg-clay px-1.5 py-px text-[10px] font-medium text-white">
                              Must pack
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 text-right text-xs text-ink/55">
                          <span className="block text-sm font-semibold text-ink/80">x{p.count}</span>
                          {p.count === 1 ? "outfit" : "outfits"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
