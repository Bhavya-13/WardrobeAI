"use client";

import { useState } from "react";
import Modal from "../components/Modal";
import { MAX_MUST_PACK, pretty } from "@/lib/wardrobe";

export type PickItem = { id: string; url: string; label: string; category: string };

function Check() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

// "Must pack": pieces you are definitely taking. Every trip outfit plan uses them.
export default function MustPackPicker({
  items,
  value,
  onChange,
  disabled,
}: {
  items: PickItem[];
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>(value);
  const [filter, setFilter] = useState<string>("all");

  const byId = new Map(items.map((i) => [i.id, i]));
  const chosen = value.map((id) => byId.get(id)).filter((x): x is PickItem => Boolean(x));
  const categories = Array.from(new Set(items.map((i) => i.category)));
  const shown = filter === "all" ? items : items.filter((i) => i.category === filter);
  const full = draft.length >= MAX_MUST_PACK;

  function toggle(id: string) {
    setDraft((d) =>
      d.includes(id) ? d.filter((x) => x !== id) : d.length >= MAX_MUST_PACK ? d : [...d, id]
    );
  }

  function openPicker() {
    setDraft(value);
    setFilter("all");
    setOpen(true);
  }

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-ink/70">
          Must-pack pieces (optional)
          <span className="block text-ink/45">
            Clothes you are definitely taking. Outfits are built around them.
          </span>
        </p>
        <button
          type="button"
          onClick={openPicker}
          disabled={disabled || items.length === 0}
          className="btn btn-ghost btn-sm shrink-0"
        >
          {chosen.length ? "Change" : "Choose"}
        </button>
      </div>

      {chosen.length > 0 && (
        <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
          {chosen.map((i) => (
            <div key={i.id} className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={i.url} alt={i.label} title={i.label}
                className="h-16 w-16 rounded-2xl bg-sand/40 object-cover" />
              <button
                type="button"
                onClick={() => onChange(value.filter((x) => x !== i.id))}
                disabled={disabled}
                aria-label={`Remove ${i.label}`}
                className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-ink text-xs text-cream"
              >
                x
              </button>
            </div>
          ))}
        </div>
      )}

      {open && (
        <Modal
          label="Choose must-pack pieces"
          onClose={() => setOpen(false)}
          footer={
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-ink/60">
                {draft.length} of {MAX_MUST_PACK} chosen
              </span>
              <div className="flex gap-2">
                <button onClick={() => setDraft([])} className="btn btn-ghost btn-sm">
                  Clear
                </button>
                <button
                  onClick={() => {
                    onChange(draft);
                    setOpen(false);
                  }}
                  className="btn btn-primary btn-sm"
                >
                  Done
                </button>
              </div>
            </div>
          }
        >
          <h3 className="font-display text-2xl">Must-pack pieces</h3>
          <p className="mt-1 text-sm text-ink/60">
            Tap the clothes you are definitely taking (up to {MAX_MUST_PACK}).
          </p>

          <div className="no-scrollbar -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1">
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

          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {shown.map((i) => {
              const on = draft.includes(i.id);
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
          {full && (
            <p className="mt-3 text-xs text-ink/55">
              That is the maximum. Remove one to pick another.
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
