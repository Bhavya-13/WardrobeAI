"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Takes an outfit off this trip. The outfit itself is kept.
export default function RemoveFromTrip({ tripId, outfitId }: { tripId: string; outfitId: string }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("trip_outfits")
      .delete()
      .eq("trip_id", tripId)
      .eq("outfit_id", outfitId);
    if (error) {
      setBusy(false);
      return;
    }
    startTransition(() => router.refresh());
  }

  return (
    <button
      onClick={remove}
      disabled={busy}
      className="mt-1.5 w-full rounded-xl py-1.5 text-xs text-ink/50 transition hover:bg-sand/50 hover:text-ink disabled:opacity-50"
    >
      {busy ? "Removing..." : "Remove from this trip"}
    </button>
  );
}
