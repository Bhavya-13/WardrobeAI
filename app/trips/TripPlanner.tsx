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

const label = "mb-1.5 block text-xs font-medium text-ink/60";

function Stepper({
  title,
  value,
  min,
  max,
  onChange,
  disabled,
}: {
  title: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  disabled?: boolean;
}) {
  const btn =
    "grid h-9 w-9 place-items-center rounded-full text-lg text-ink/70 transition hover:bg-sand/60 active:scale-95 disabled:opacity-30";
  return (
    <div>
      <span className={label}>{title}</span>
      <div className="flex h-12 items-center justify-between rounded-full border border-line bg-paper px-1.5">
        <button
          type="button"
          onClick={() => onChange(value - 1)}
          disabled={disabled || value <= min}
          aria-label={`Fewer ${title.toLowerCase()}`}
          className={btn}
        >
          &minus;
        </button>
        <span className="text-base font-medium" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(value + 1)}
          disabled={disabled || value >= max}
          aria-label={`More ${title.toLowerCase()}`}
          className={btn}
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
        setError("Planning took too long. Try fewer outfits or days, or try again in a minute.");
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
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl">Plan a trip</h2>
          <p className="mt-0.5 text-sm text-ink/60">
            Outfits for every day, from your closet, with a packing list.
          </p>
        </div>
      </div>

      {/* where and when */}
      <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_12rem]">
        <label className="block">
          <span className={label}>City</span>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            disabled={loading}
            maxLength={60}
            placeholder="e.g. Manali, Goa, Dubai"
            className="input"
          />
        </label>
        <label className="block">
          <span className={label}>Leaving on</span>
          <input
            type="date"
            value={start}
            min={minDate || undefined}
            onChange={(e) => setStart(e.target.value)}
            disabled={loading}
            className="input"
          />
        </label>
      </div>

      {/* how long, how many, glasses */}
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-[9rem_9rem_1fr]">
        <Stepper title="Days" value={days} min={1} max={MAX_TRIP_DAYS} onChange={changeDays} disabled={loading} />
        <Stepper
          title="Outfits"
          value={outfits}
          min={1}
          max={MAX_TRIP_OUTFITS}
          onChange={changeOutfits}
          disabled={loading}
        />
        <label className="col-span-2 block sm:col-span-1">
          <span className={label}>Glasses</span>
          <select
            value={glasses}
            onChange={(e) => setGlasses(e.target.value as GlassesMode)}
            disabled={loading}
            className="input"
          >
            {GLASSES_MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {outfits !== days && (
        <p className="mt-2 text-xs text-ink/50">
          {outfits < days
            ? "Fewer outfits than days, so some outfits will be worn twice."
            : "Extra outfits go to evenings and special plans."}
        </p>
      )}

      <label className="mt-3 block">
        <span className={label}>What will you do there? (optional)</span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={loading}
          maxLength={200}
          placeholder="e.g. sightseeing, a trek, one wedding, dinner out"
          className="input"
        />
      </label>

      <div className="mt-4 rounded-2xl border border-dashed border-line px-4 pb-3 pt-1">
        <MustPackPicker items={items} value={mustIds} onChange={setMustIds} disabled={loading} />
      </div>

      <div className="mt-5 flex justify-end">
        <button onClick={plan} disabled={loading} className="btn btn-primary w-full sm:w-auto sm:min-w-48">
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
