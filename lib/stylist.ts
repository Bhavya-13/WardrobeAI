// Everything the AI stylist needs to know about the user, read once per request:
// their tagged clothes, glasses setting, and what they liked, disliked and wore.

import type { createClient } from "./supabase/server";
import {
  describeItem,
  type CatalogItem,
  type StylistHistory,
} from "./outfits";
import type { GlassesMode } from "./wardrobe";

type Supa = Awaited<ReturnType<typeof createClient>>;

const MODES = ["always", "sometimes", "never"];

export type StylistContext = {
  items: CatalogItem[];
  glassesMode: GlassesMode;
  history: StylistHistory;
  warning: string | null;
};

export async function loadStylistContext(
  supabase: Supa,
  glassesInput: unknown
): Promise<StylistContext | { error: string; status: number }> {
  // Glasses setting: this request's choice, else the saved profile, else "sometimes"
  let glassesMode: GlassesMode = "sometimes";
  if (typeof glassesInput === "string" && MODES.includes(glassesInput)) {
    glassesMode = glassesInput as GlassesMode;
  } else {
    const { data: profile } = await supabase
      .from("profiles")
      .select("glasses_mode")
      .maybeSingle();
    const saved = profile?.glasses_mode as string | undefined;
    if (saved && MODES.includes(saved)) glassesMode = saved as GlassesMode;
  }

  // The user's tagged wardrobe (Row Level Security limits this to their items)
  const { data: rows, error: itemsErr } = await supabase
    .from("items")
    .select(
      "id, category, subtype, color, pattern, formality, season, tags, is_prescription"
    )
    .eq("tag_status", "done")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(150);
  if (itemsErr) return { error: "Could not read your closet", status: 500 };

  const items: CatalogItem[] = (rows ?? []).map((r) => ({
    id: r.id as string,
    category: (r.category as string | null) ?? null,
    subtype: (r.subtype as string | null) ?? null,
    color: (r.color as string | null) ?? null,
    pattern: (r.pattern as string | null) ?? null,
    formality: (r.formality as string | null) ?? null,
    season: (r.season as string | null) ?? null,
    tags: (r.tags as string[] | null) ?? [],
    is_prescription: (r.is_prescription as boolean | null) ?? null,
  }));

  const has = (c: string) => items.some((i) => i.category === c);
  if (!has("one_piece") && !(has("top") && has("bottom"))) {
    return {
      error:
        "Add at least one top and one bottom (or a one-piece) and let AI tagging finish first.",
      status: 400,
    };
  }

  const hasRx = items.some((i) => i.category === "eyewear" && i.is_prescription === true);
  const warning =
    glassesMode === "always" && !hasRx
      ? "Glasses are set to Always, but none of your eyewear is marked as prescription. Open Closet, tap Edit on your glasses and tick Prescription."
      : null;

  // What the user liked, disliked and wore recently
  // (hidden "Not for me" outfits still count as a dislike; deleted ones do not)
  const { data: past } = await supabase
    .from("outfits")
    .select("item_ids, liked, last_worn_at")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(40);

  const byId = new Map(items.map((i) => [i.id, i]));
  const describeSet = (ids: string[]) =>
    ids
      .map((id) => byId.get(id))
      .filter((x): x is CatalogItem => Boolean(x))
      .map(describeItem)
      .join(" + ");

  const liked: string[] = [];
  const disliked: string[] = [];
  const recentIds = new Set<string>();
  const cutoff = Date.now() - 4 * 24 * 3600 * 1000;
  for (const p of past ?? []) {
    const ids = (p.item_ids as string[] | null) ?? [];
    const text = describeSet(ids);
    if (text && p.liked === true && liked.length < 8) liked.push(text);
    if (text && p.liked === false && disliked.length < 8) disliked.push(text);
    if (p.last_worn_at && new Date(p.last_worn_at as string).getTime() >= cutoff) {
      ids.forEach((id) => recentIds.add(id));
    }
  }

  return {
    items,
    glassesMode,
    history: { liked, disliked, recentIds: Array.from(recentIds) },
    warning,
  };
}
