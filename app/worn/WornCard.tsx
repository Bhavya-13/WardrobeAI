"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { stableUrl } from "@/lib/urlCache";
import { formatWornDate, todayIso } from "@/lib/dates";
import { UNDO_MS } from "@/lib/wardrobe";
import WearModal from "../components/WearModal";

export type WornView = {
  id: string;
  outfitId: string | null;
  name: string;
  occasion: string;
  place: string;
  wornOn: string; // YYYY-MM-DD
  itemIds: string[];
  items: { id: string; key: string; url: string; label: string }[];
};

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

function PinIcon() {
  return (
    <svg {...ico} width={14} height={14}>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </svg>
  );
}
function EditIcon() {
  return (
    <svg {...ico}>
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  );
}
function AgainIcon() {
  return (
    <svg {...ico}>
      <path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5" />
      <path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5" />
    </svg>
  );
}
function TrashIcon() {
  return (
    <svg {...ico}>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  );
}

export default function WornCard({ entry }: { entry: WornView }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [place, setPlace] = useState(entry.place);
  const [wornOn, setWornOn] = useState(entry.wornOn);
  const [removed, setRemoved] = useState(false);
  const [modal, setModal] = useState<null | { mode: "edit" | "again"; today: string }>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setPlace(entry.place);
    setWornOn(entry.wornOn);
  }, [entry.place, entry.wornOn]);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const refresh = () => startTransition(() => router.refresh());

  async function saveEdit(newPlace: string, date: string): Promise<string | null> {
    const supabase = createClient();
    const { error } = await supabase
      .from("outfit_wears")
      .update({ place: newPlace || null, worn_on: date })
      .eq("id", entry.id);
    if (error) return "Could not save that. Please try again.";
    setPlace(newPlace);
    setWornOn(date);
    refresh();
    return null;
  }

  async function wearAgain(newPlace: string, date: string): Promise<string | null> {
    const supabase = createClient();
    const { error } = await supabase.from("outfit_wears").insert({
      outfit_id: entry.outfitId,
      outfit_name: entry.name,
      occasion: entry.occasion || null,
      item_ids: entry.itemIds,
      place: newPlace || null,
      worn_on: date,
    });
    if (error) return "Could not save that. Please try again.";
    if (entry.outfitId) {
      const { data } = await supabase
        .from("outfits")
        .select("worn_count")
        .eq("id", entry.outfitId)
        .maybeSingle();
      if (data) {
        const values: Record<string, unknown> = {
          worn_count: ((data.worn_count as number | null) ?? 0) + 1,
        };
        if (date === todayIso()) values.last_worn_at = new Date().toISOString();
        await supabase.from("outfits").update(values).eq("id", entry.outfitId);
      }
    }
    refresh();
    return null;
  }

  async function remove() {
    setRemoved(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("outfit_wears")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", entry.id);
    if (error) {
      setRemoved(false);
      return;
    }
    timer.current = setTimeout(refresh, UNDO_MS);
  }

  async function undo() {
    if (timer.current) clearTimeout(timer.current);
    setRemoved(false);
    const supabase = createClient();
    await supabase.from("outfit_wears").update({ deleted_at: null }).eq("id", entry.id);
    refresh();
  }

  if (removed) {
    return (
      <article className="flex items-center justify-between gap-3 rounded-3xl bg-sand/50 px-5 py-5 text-sm">
        <span className="text-ink/70">Removed from your diary.</span>
        <button onClick={undo} className="btn btn-ghost btn-sm">
          Undo
        </button>
      </article>
    );
  }

  const shown = entry.items.slice(0, 5);
  const extra = entry.items.length - shown.length;
  const action =
    "flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition active:scale-95";

  return (
    <>
      <article className="card overflow-hidden">
        <div className="flex items-start gap-3 px-4 pt-4">
          {/* date block */}
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-sand/60 text-center leading-none">
            <span>
              <span className="block font-display text-lg">{wornOn.slice(8, 10)}</span>
              <span className="block text-[10px] uppercase tracking-wide text-ink/55">
                {formatWornDate(wornOn).split(" ").pop()}
              </span>
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="line-clamp-1 font-display text-lg leading-tight" title={entry.name}>
              {entry.name}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/60">
              <span>{formatWornDate(wornOn)}</span>
              {place ? (
                <span className="flex min-w-0 items-center gap-1 text-ink/80">
                  <PinIcon />
                  <span className="line-clamp-1">{place}</span>
                </span>
              ) : (
                <span className="text-ink/40">No place added</span>
              )}
            </div>
          </div>
          {entry.occasion && (
            <span className="shrink-0 rounded-full bg-sand/70 px-2 py-0.5 text-[11px] text-ink/70">
              {entry.occasion}
            </span>
          )}
        </div>

        <div className="px-4 pb-3 pt-3">
          {entry.items.length === 0 ? (
            <p className="rounded-2xl bg-sand/40 px-4 py-4 text-center text-xs text-ink/50">
              These items were removed from your closet
            </p>
          ) : (
            <div className="grid grid-cols-5 gap-1.5">
              {shown.map((it, idx) => (
                <div key={it.id} className="relative aspect-square overflow-hidden rounded-xl bg-sand/40">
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
                    <span className="absolute inset-0 grid place-items-center bg-ink/55 text-xs font-medium text-cream">
                      +{extra}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
          {entry.items.length > 0 && (
            <p
              className="mt-2 line-clamp-1 text-xs capitalize text-ink/45"
              title={entry.items.map((i) => i.label).join(" + ")}
            >
              {entry.items.map((i) => i.label).join(" + ")}
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-0.5 border-t border-line px-1.5 py-1">
          <button
            onClick={() => setModal({ mode: "edit", today: todayIso() })}
            className={`${action} text-ink/65 hover:bg-sand/50`}
          >
            <EditIcon />
            {place ? "Edit" : "Add place"}
          </button>
          <button
            onClick={() => setModal({ mode: "again", today: todayIso() })}
            className={`${action} text-ink/65 hover:bg-sand/50`}
          >
            <AgainIcon />
            Wear again
          </button>
          <button
            onClick={remove}
            aria-label="Remove from diary"
            className={`${action} text-ink/45 hover:bg-red-50 hover:text-red-700`}
          >
            <TrashIcon />
            Remove
          </button>
        </div>
      </article>

      {modal?.mode === "edit" && (
        <WearModal
          title="Edit this entry"
          subtitle={entry.name}
          initialPlace={place}
          initialDate={wornOn}
          maxDate={modal.today}
          onSave={saveEdit}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.mode === "again" && (
        <WearModal
          title="Wear it again"
          subtitle={entry.name}
          initialDate={modal.today}
          maxDate={modal.today}
          saveLabel="Save to diary"
          onSave={wearAgain}
          onClose={() => setModal(null)}
        />
      )}
    </>
  );
}
