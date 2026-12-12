"use client";

import { useState } from "react";
import OutfitBuilder, { type ClosetPick } from "./OutfitBuilder";

export default function CreateOutfitButton({ items }: { items: ClosetPick[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="card group flex h-full w-full items-center gap-3 p-4 text-left transition hover:-translate-y-0.5"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blush/70 text-xl text-ink/80">
          +
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">Create your own</span>
          <span className="block text-xs text-ink/60">Save a combo you put together</span>
        </span>
        <span aria-hidden="true" className="text-ink/30 transition group-hover:text-ink/60">
          &rarr;
        </span>
      </button>
      {open && <OutfitBuilder items={items} onClose={() => setOpen(false)} />}
    </>
  );
}
