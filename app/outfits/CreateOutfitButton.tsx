"use client";

import { useState } from "react";
import OutfitBuilder, { type ClosetPick } from "./OutfitBuilder";

export default function CreateOutfitButton({ items }: { items: ClosetPick[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-4 py-3 text-left text-sm transition hover:bg-sand/40"
      >
        <span>
          <span className="font-medium">Made your own combo?</span>{" "}
          <span className="text-ink/70">Create and save an outfit yourself.</span>
        </span>
        <span aria-hidden="true" className="text-lg">+</span>
      </button>
      {open && <OutfitBuilder items={items} onClose={() => setOpen(false)} />}
    </>
  );
}
