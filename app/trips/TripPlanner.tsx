"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  GLASSES_MODES,
  MAX_TRIP_DAYS,
  MAX_TRIP_OUTFITS,
  type GlassesMode,
} from "@/lib/wardrobe";
import { todayIso } from "@/lib/dates";
import HangerLoader from "../components/HangerLoader";
import MustPackPicker, { type PickItem } from "./MustPackPicker";

const HINTS = [
  "Checking the usual weather there...",
  "Picking pieces that mix and match...",
  "Planning layers for cool evenings...",
  "Keeping your bag light...",
  "Matching outfits to each day...",
];

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="text-xs text-ink/70">
      {label}
      <div className="mt-1 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(value - 1)}
          disabled={disabled || value <= min}
          aria-label={`Fewer ${label.toLowerCase()}`}
          className="btn btn-ghost btn-sm !h-10 !w-10 !p-0 text-lg"
        >
          -
        </button>
        <span className="min-w-8 text-center text-base font-medium text-ink" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(value + 1)}
          disabled={disabled || value >= max}
          aria-label={`More ${label.toLowerCase()}`}
          className="btn btn-ghost btn-sm !h-10 !w-10 !p-0 text-lg"
        >
          +
        </button>
      </div>
    </div>
  );
}

export default function TripPlanner({
  initialGlasses,
  items,
}: {
  initialGlasses: GlassesMode;
  items: PickItem[];
}) {
  const router = useRouter();
  const [city, setCity] = useState("");
  const [start, setStart] = useState("");
  const [minDate, setMinDate] = useState("");
  const [days, setDays] = useState(3);
  const [outfits, setOutfits] = useState(3);
  const [outfitsTouched, setOutfitsTouched] = useState(false);
  const [note, setNote] = useState("");
  const [mustIds, setMustIds] = useState<string[]>([]);
  const [glasses, setGlasses] = useState<GlassesMode>(initialGlasses);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState(0);

  // today's date on this phone (set after load, so server and phone agree)
  useEffect(() => {
    const t = todayIso();
    setMinDate(t);
    setStart((s) => s || t);
  }, []);

  useEffect(() => {
    if (!loading) return;
    setHint(0);
    const t = setInterval(() => setHint((h) => (h + 1) % HINTS.length), 2200);
    return () => clearInterval(t);
  }, [loading]);

  function changeDays(n: number) {
    const d = Math.min(MAX_TRIP_DAYS, Math.max(1, n));
    setDays(d);
    // one outfit per day, until you pick a number yourself
    if (!outfitsTouched) setOutfits(Math.min(d, MAX_TRIP_OUTFITS));
  }

  function changeOutfits(n: number) {
    setOutfitsTouched(true);
    setOutfits(Math.min(MAX_TRIP_OUTFITS, Math.max(1, n)));
  }

  async function plan() {
    if (!city.trim()) {
      setError("Type the city you are going to.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/trips/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city: city.trim(),
          days,
          outfits,
          startDate: start || null,
          note,
          glasses,
          mustIds,
        }),
      });
      if (res.status === 504) {
        setError(
          "Planning took too long. Try fewer outfits or days, or try again in a minute."
        );
        setLoading(false);
        return;
      }
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.id) {
        setError(body.error ?? "Something went wrong. Please try again.");
        setLoading(false);
        return;
      }
      router.push(`/trips/${body.id}`);
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="card relative p-5 sm:p-6">
      <h2 className="font-display text-xl">Plan a trip</h2>
      <p className="mt-1 text-sm text-ink/60">
        Outfits for every day, built from your closet, with a packing list.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-xs text-ink/70">
          City
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            disabled={loading}
            maxLength={60}
            placeholder="e.g. Manali, Goa, Dubai"
            className="input mt-1"
          />
        </label>
        <label className="block text-xs text-ink/70">
          Leaving on
          <input
            type="date"
            value={start}
            min={minDate || undefined}
            onChange={(e) => setStart(e.target.value)}
            disabled={loading}
            className="input mt-1"
          />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap gap-8">
        <Stepper
          label="Days"
          value={days}
          min={1}
          max={MAX_TRIP_DAYS}
          onChange={changeDays}
          disabled={loading}
        />
        <Stepper
          label="Outfits"
          value={outfits}
          min={1}
          max={MAX_TRIP_OUTFITS}
          onChange={changeOutfits}
          disabled={loading}
        />
      </div>
      {outfits < days && (
        <p className="mt-2 text-xs text-ink/55">
          Fewer outfits than days, so some outfits will be worn twice.
        </p>
      )}
      {outfits > days && (
        <p className="mt-2 text-xs text-ink/55">
          Extra outfits go to evenings and special plans.
        </p>
      )}

      <label className="mt-4 block text-xs text-ink/70">
        What will you do there? (optional)
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={loading}
          maxLength={200}
          placeholder="e.g. sightseeing, a trek, one wedding, dinner out"
          className="input mt-1"
        />
      </label>

      <MustPackPicker
        items={items}
        value={mustIds}
        onChange={setMustIds}
        disabled={loading}
      />

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <label className="flex flex-wrap items-center gap-2 text-sm text-ink/70">
          Glasses
          <select
            value={glasses}
            onChange={(e) => setGlasses(e.target.value as GlassesMode)}
            disabled={loading}
            className="input !min-h-9 !w-auto !py-1 !text-sm"
          >
            {GLASSES_MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <button onClick={plan} disabled={loading} className="btn btn-primary sm:min-w-44">
          {loading ? "Planning..." : `Plan ${outfits} ${outfits === 1 ? "outfit" : "outfits"}`}
        </button>
      </div>

      {error && <p className="mt-4 text-sm text-red-700">{error}</p>}

      {loading && (
        <div className="absolute inset-0 z-10 grid place-items-center rounded-3xl bg-paper/90">
          <HangerLoader size={64} label={HINTS[hint]} />
        </div>
      )}
    </div>
  );
}
