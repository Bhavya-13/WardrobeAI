"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Modal from "../components/Modal";
import { CATEGORY_ORDER, OCCASIONS, pretty } from "@/lib/wardrobe";

// One piece of clothing, as shown in the builder's picker.
export type ClosetPick = { id: string; url: string; label: string; category: string };

const MAX_PIECES = 10;

function Check() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

// Build an outfit yourself: tap the pieces, name it, save. Saved outfits count as
// "liked", so the AI also learns your taste from them.
export default function OutfitBuilder({
  items,
  title = "Create an outfit",
  initialIds = [],
  initialOccasion,
  onClose,
}: {
  items: ClosetPick[];
  title?: string;
  initialIds?: string[];
  initialOccasion?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const byId = new Map(items.map((i) => [i.id, i]));
  const [picked, setPicked] = useState<string[]>(
    initialIds.filter((id) => byId.has(id)).slice(0, MAX_PIECES)
  );
  const [name, setName] = useState("");
  const [occasion, setOccasion] = useState<string>(initialOccasion || OCCASIONS[0]);
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories = Array.from(new Set(items.map((i) => i.category))).sort(
    (a, b) => (CATEGORY_ORDER[a] ?? 9) - (CATEGORY_ORDER[b] ?? 9)
  );
  const shown = filter === "all" ? items : items.filter((i) => i.category === filter);
  const chosen = picked
    .map((id) => byId.get(id))
    .filter((x): x is ClosetPick => Boolean(x))
    .sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9));

  const count = (c: string) => chosen.filter((i) => i.category === c).length;
  const complete = count("one_piece") >= 1 || (count("top") >= 1 && count("bottom") >= 1);
  const full = picked.length >= MAX_PIECES;

  function toggle(id: string) {
    setPicked((p) =>
      p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_PIECES ? p : [...p, id]
    );
  }

  async function save() {
    if (saving) return;
    if (chosen.length < 2) {
      setError("Pick at least 2 pieces.");
      return;
    }
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { error: err } = await supabase.from("outfits").insert({
      occasion,
      name: name.trim().slice(0, 40) || "My outfit",
      reason: note.trim().slice(0, 220) || "Put together by you.",
      item_ids: chosen.map((i) => i.id),
      liked: true, // you made it, so you like it (the AI learns from this)
      source: "user",
    });
    if (err) {
      setError("Could not save the outfit. Please try again.");
      setSaving(false);
      return;
    }
    startTransition(() => router.refresh());
    onClose();
  }

  return (
    <Modal
      label={title}
      onClose={saving ? undefined : onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-ink/60">
            {chosen.length} {chosen.length === 1 ? "piece" : "pieces"}
          </span>
          <div className="flex gap-2">
            <button onClick={onClose} disabled={saving} className="btn btn-ghost btn-sm">
              Cancel
            </button>
            <button
              onClick={save}
              disabled={saving || chosen.length < 2}
              className="btn btn-primary btn-sm"
            >
              {saving ? "Saving..." : "Save outfit"}
            </button>
          </div>
        </div>
      }
    >
      <h3 className="font-display text-2xl">{title}</h3>
      <p className="mt-1 text-sm text-ink/60">
        Tap the pieces you put together, then save it.
      </p>

      {/* the outfit so far */}
      <div className="mt-4 min-h-[5.5rem] rounded-2xl bg-sand/30 p-2">
        {chosen.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-ink/45">
            Your outfit will appear here
          </p>
        ) : (
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            {chosen.map((i) => (
              <button
                key={i.id}
                type="button"
                onClick={() => toggle(i.id)}
                title={`Remove ${i.label}`}
                aria-label={`Remove ${i.label}`}
                className="relative shrink-0"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={i.url} alt={i.label}
                  className="h-20 w-20 rounded-2xl bg-sand/40 object-cover" />
                <span className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-ink text-xs text-cream">
                  x
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      {chosen.length >= 2 && !complete && (
        <p className="mt-2 text-xs text-ink/55">
          Tip: most outfits have a top and a bottom, or a one-piece. You can still save this.
        </p>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-xs text-ink/70">
          Name (optional)
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            placeholder="e.g. Sunday brunch fit"
            className="input mt-1"
          />
        </label>
        <label className="block text-xs text-ink/70">
          Occasion
          <select
            value={occasion}
            onChange={(e) => setOccasion(e.target.value)}
            className="input mt-1"
          >
            {OCCASIONS.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="mt-3 block text-xs text-ink/70">
        Why you like it (optional)
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={220}
          placeholder="e.g. comfy, and the colours work"
          className="input mt-1"
        />
      </label>

      {/* closet */}
      <div className="no-scrollbar -mx-1 mt-5 flex gap-2 overflow-x-auto px-1 pb-1">
        {["all", ...categories].map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setFilter(c)}
            aria-pressed={filter === c}
            className="chip-btn shrink-0 capitalize"
          >
            {c === "all" ? "All" : pretty(c)}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <p className="mt-4 text-sm text-ink/60">Add clothes in Closet first.</p>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {shown.map((i) => {
            const on = picked.includes(i.id);
            return (
              <button
                key={i.id}
                type="button"
                onClick={() => toggle(i.id)}
                disabled={!on && full}
                aria-pressed={on}
                title={i.label}
                className={`relative overflow-hidden rounded-2xl text-left transition disabled:opacity-40 ${
                  on ? "ring-2 ring-clay ring-offset-2 ring-offset-paper" : ""
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={i.url} alt={i.label} loading="lazy" decoding="async"
                  className="aspect-square w-full bg-sand/40 object-cover" />
                <span className="block truncate px-1 py-1 text-[11px] capitalize text-ink/70">
                  {i.label}
                </span>
                {on && (
                  <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-clay text-white">
                    <Check />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {error && <p className="mt-4 text-sm text-red-700">{error}</p>}
    </Modal>
  );
}
