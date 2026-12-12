"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { todayIso } from "@/lib/dates";

// A trip you put together yourself from outfits you like (no AI).
export default function NewPackingList() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [start, setStart] = useState("");
  const [minDate, setMinDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setMinDate(todayIso()), []);

  async function create() {
    if (!name.trim()) {
      setError("Give your trip a name, e.g. Goa in January.");
      return;
    }
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { data, error: err } = await supabase
      .from("trips")
      .insert({
        city: name.trim().slice(0, 60),
        kind: "manual",
        days: null,
        outfit_count: 0,
        start_date: start || null,
      })
      .select("id")
      .single();
    if (err || !data) {
      setError("Could not create the list. Please try again.");
      setSaving(false);
      return;
    }
    router.push(`/trips/${data.id}?add=1`);
  }

  return (
    <section className="card mt-4 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blush/70">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6h11M9 12h11M9 18h11" />
            <path d="M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2" />
          </svg>
        </span>
        <div>
          <h2 className="font-display text-xl">Pack from outfits you like</h2>
          <p className="mt-0.5 text-sm text-ink/60">
            Pick your own outfits for a trip and get every piece with a count and tick boxes. No AI.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_11rem_auto]">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void create();
          }}
          disabled={saving}
          maxLength={60}
          placeholder="Trip name, e.g. Goa in January"
          className="input"
          aria-label="Trip name"
        />
        <input
          type="date"
          value={start}
          min={minDate || undefined}
          onChange={(e) => setStart(e.target.value)}
          disabled={saving}
          className="input"
          aria-label="Leaving on (optional)"
        />
        <button onClick={create} disabled={saving} className="btn btn-primary">
          {saving ? "Creating..." : "Pick outfits"}
        </button>
      </div>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
    </section>
  );
}
