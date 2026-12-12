"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Delete the whole trip. Tap once to arm, tap again to confirm (no popup).
export default function TripActions({ tripId }: { tripId: string }) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!armed) {
      setArmed(true);
      setTimeout(() => setArmed(false), 4000);
      return;
    }
    setBusy(true);
    const supabase = createClient();
    const { error: err } = await supabase
      .from("trips")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", tripId);
    if (err) {
      setError("Could not delete the trip. Please try again.");
      setBusy(false);
      return;
    }
    router.push("/trips");
    router.refresh();
  }

  return (
    <div className="mt-4 flex flex-col items-center gap-2 border-t border-line pt-6">
      <button
        onClick={remove}
        disabled={busy}
        className={`btn btn-sm ${armed ? "bg-red-700 text-white" : "btn-ghost text-ink/60"}`}
      >
        {busy ? "Deleting..." : armed ? "Tap again to delete this trip" : "Delete trip"}
      </button>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
