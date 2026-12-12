"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Modal from "../../components/Modal";

export type PickOutfit = {
  id: string;
  name: string;
  occasion: string;
  liked: boolean;
  mine: boolean;
  thumbs: string[];
  count: number; // pieces in the outfit
};

type Filter = "all" | "liked" | "mine";

function Check() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

// Pick outfits you like (filter: All / Liked / Made by you) and add them to this trip.
export default function AddOutfits({
  tripId,
  outfits,
  autoOpen = false,
}: {
  tripId: string;
  outfits: PickOutfit[];
  autoOpen?: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("liked");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opened = useRef(false);

  const counts = {
    all: outfits.length,
    liked: outfits.filter((o) => o.liked).length,
    mine: outfits.filter((o) => o.mine).length,
  };

  // a new list opens the picker straight away
  useEffect(() => {
    if (autoOpen && !opened.current && outfits.length > 0) {
      opened.current = true;
      setFilter(outfits.some((o) => o.liked) ? "liked" : "all");
      setOpen(true);
    }
  }, [autoOpen, outfits]);

  const shown = outfits.filter((o) =>
    filter === "all" ? true : filter === "liked" ? o.liked : o.mine
  );
  const allShownPicked = shown.length > 0 && shown.every((o) => selected.has(o.id));

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllShown() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allShownPicked) shown.forEach((o) => next.delete(o.id));
      else shown.forEach((o) => next.add(o.id));
      return next;
    });
  }

  function openPicker() {
    setSelected(new Set());
    setError(null);
    setFilter(counts.liked > 0 ? "liked" : "all");
    setOpen(true);
  }

  async function save() {
    if (selected.size === 0 || saving) return;
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const rows = Array.from(selected).map((outfit_id) => ({ trip_id: tripId, outfit_id }));
    const { error: err } = await supabase
      .from("trip_outfits")
      .upsert(rows, { onConflict: "trip_id,outfit_id", ignoreDuplicates: true });
    setSaving(false);
    if (err) {
      setError("Could not add those outfits. Please try again.");
      return;
    }
    setOpen(false);
    setSelected(new Set());
    startTransition(() => {
      router.replace(`/trips/${tripId}`, { scroll: false });
      router.refresh();
    });
  }

  const FILTERS: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "liked", label: "Liked" },
    { key: "mine", label: "Made by you" },
  ];

  return (
    <>
      <button
        onClick={openPicker}
        disabled={outfits.length === 0}
        className="btn btn-primary btn-sm"
        title={outfits.length === 0 ? "Every outfit is already on this trip" : undefined}
      >
        + Add outfits
      </button>

      {open && (
        <Modal
          label="Add outfits to this trip"
          onClose={saving ? undefined : () => setOpen(false)}
          footer={
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-ink/60">{selected.size} selected</span>
              <div className="flex gap-2">
                <button onClick={() => setOpen(false)} disabled={saving} className="btn btn-ghost btn-sm">
                  Cancel
                </button>
                <button
                  onClick={save}
                  disabled={saving || selected.size === 0}
                  className="btn btn-primary btn-sm"
                >
                  {saving
                    ? "Adding..."
                    : `Add ${selected.size || ""} ${selected.size === 1 ? "outfit" : "outfits"}`}
                </button>
              </div>
            </div>
          }
        >
          <h3 className="font-display text-2xl">Add outfits</h3>
          <p className="mt-1 text-sm text-ink/60">
            Tick the outfits you want to take. Every piece goes on the packing list.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1 rounded-full bg-sand/50 p-1">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  aria-pressed={filter === f.key}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    filter === f.key ? "bg-ink text-cream" : "text-ink/65 hover:text-ink"
                  }`}
                >
                  {f.label} <span className="opacity-60">{counts[f.key]}</span>
                </button>
              ))}
            </div>
            {shown.length > 0 && (
              <button
                type="button"
                onClick={toggleAllShown}
                className="text-xs text-ink/60 underline-offset-2 hover:underline"
              >
                {allShownPicked ? "Untick these" : "Tick all shown"}
              </button>
            )}
          </div>

          {shown.length === 0 ? (
            <p className="mt-6 rounded-2xl bg-sand/40 px-4 py-8 text-center text-sm text-ink/60">
              {filter === "liked"
                ? "No liked outfits to add. Heart some outfits first, or choose All."
                : filter === "mine"
                  ? "No outfits made by you to add. Create one on the Outfits page."
                  : "Every outfit is already on this trip."}
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {shown.map((o) => {
                const on = selected.has(o.id);
                const thumbs = o.thumbs.slice(0, 3);
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => toggle(o.id)}
                    aria-pressed={on}
                    className={`relative overflow-hidden rounded-2xl border bg-paper text-left transition active:scale-[0.98] ${
                      on ? "border-clay ring-2 ring-clay" : "border-line hover:border-ink/25"
                    }`}
                  >
                    <div
                      className="grid h-20 gap-0.5 bg-sand/30"
                      style={{ gridTemplateColumns: `repeat(${Math.max(thumbs.length, 1)}, minmax(0, 1fr))` }}
                    >
                      {thumbs.length === 0 ? (
                        <div className="grid place-items-center text-[11px] text-ink/40">No photos</div>
                      ) : (
                        thumbs.map((u, i) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={i} src={u} alt="" loading="lazy" decoding="async"
                            className="h-full w-full object-cover" />
                        ))
                      )}
                    </div>
                    <div className="p-2">
                      <p className="line-clamp-1 text-sm font-medium">{o.name}</p>
                      <p className="line-clamp-1 text-[11px] text-ink/55">
                        {o.count} {o.count === 1 ? "piece" : "pieces"}
                        {o.occasion ? ` · ${o.occasion}` : ""}
                      </p>
                      <div className="mt-1 flex gap-1">
                        {o.liked && (
                          <span className="rounded-full bg-blush/70 px-1.5 py-px text-[10px] text-ink/70">Liked</span>
                        )}
                        {o.mine && (
                          <span className="rounded-full bg-sage-soft px-1.5 py-px text-[10px] text-ink/70">
                            Made by you
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full border-2 transition ${
                        on ? "border-clay bg-clay text-white" : "border-white/90 bg-ink/20"
                      }`}
                    >
                      {on && <Check />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {error && <p className="mt-4 text-sm text-red-700">{error}</p>}
        </Modal>
      )}
    </>
  );
}
