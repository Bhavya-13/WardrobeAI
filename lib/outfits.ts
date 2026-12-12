// Asks Gemini (text only, no photos) to build outfits from the tagged wardrobe:
// single occasions (generateOutfits) and whole trips (generateTrip).

import {
  callGeminiJson,
  GeminiError,
  OUTFIT_MODEL,
  TAG_MODEL,
} from "./gemini";
import type { GlassesMode } from "./wardrobe";

export type CatalogItem = {
  id: string;
  category: string | null;
  subtype: string | null;
  color: string | null;
  pattern: string | null;
  formality: string | null;
  season: string | null;
  tags: string[];
  is_prescription: boolean | null;
};

export type OutfitDraft = {
  name: string;
  itemIds: string[];
  reason: string;
};

export type StylistHistory = {
  liked: string[];
  disliked: string[];
  recentIds: string[];
};

export function describeItem(i: CatalogItem): string {
  return [i.color && i.color !== "unknown" ? i.color : null, i.subtype ?? i.category]
    .filter(Boolean)
    .join(" ");
}

// ---------- Shared pieces ----------

type Catalog = {
  lines: string[];
  shortToId: Map<string, string>;
  idToShort: Map<string, string>;
};

// Short ids (i1, i2...) keep the prompt small and stop the AI inventing ids.
function buildCatalog(items: CatalogItem[]): Catalog {
  const shortToId = new Map<string, string>();
  const idToShort = new Map<string, string>();
  const lines = items.map((it, idx) => {
    const sid = `i${idx + 1}`;
    shortToId.set(sid, it.id);
    idToShort.set(it.id, sid);
    const rx =
      it.category === "eyewear" ? (it.is_prescription ? "prescription" : "sunglasses") : "-";
    return [
      sid,
      it.category ?? "other",
      it.subtype ?? "-",
      it.color ?? "-",
      it.pattern ?? "-",
      it.formality ?? "-",
      it.season ?? "-",
      it.tags.slice(0, 5).join(", ") || "-",
      rx,
    ].join(" | ");
  });
  return { lines, shortToId, idToShort };
}

const CATALOG_COLUMNS =
  "Catalog columns: id | category | type | color | pattern | formality | season | tags | eyewear kind";

const OUTFIT_RULES = `- Every outfit needs EITHER exactly one "one_piece" item, OR exactly one "bottom" plus a base "top".
- Layering: when it suits the weather or the look, an open shirt, overshirt, flannel, cardigan or sweater may go over a base top (a t-shirt, tank, polo, or a shirt worn closed). Use at most 2 tops per outfit (one base plus one layer), never two base tops together, and at most one "outerwear" piece on the outside (jacket, blazer, hoodie, coat). Skip layers in hot weather unless the look really needs one.
- When an outfit is layered, say in the reason how to wear it, e.g. "leave the overshirt open over the tee".
- Add exactly one "footwear" item if the catalog has footwear that suits the look.
- "bag", "accessory" and "eyewear" items are optional. Add them only if they clearly improve the outfit. At most one pair of eyewear per outfit.
- Match formality to the occasion. Never mix clashing formality (for example formal trousers with athletic shorts).
- Good colour harmony: neutrals mix freely; use at most one bold colour or one bold pattern per outfit.`;

function glassesRule(mode: GlassesMode, rxShort: string[]): string {
  if (mode === "always" && rxShort.length > 0)
    return `- The user wears prescription glasses every day. EVERY outfit MUST include exactly one prescription frame from: ${rxShort.join(", ")}. Pick the frame that suits that outfit best. Do not use sunglasses.\n`;
  if (mode === "never" && rxShort.length > 0)
    return `- The user does not wear prescription glasses. Never use these prescription frames: ${rxShort.join(", ")}.\n`;
  return "";
}

function historyRules(history: StylistHistory, cat: Catalog): string {
  const recent = history.recentIds
    .map((id) => cat.idToShort.get(id))
    .filter((x): x is string => Boolean(x));
  let s = "";
  if (recent.length)
    s += `- RECENTLY WORN, avoid these when other options exist: ${recent.join(", ")}.\n`;
  if (history.liked.length)
    s += `- The user LIKED outfits like: ${history.liked.join(" | ")}. Prefer similar combinations.\n`;
  if (history.disliked.length)
    s += `- The user DISLIKED outfits like: ${history.disliked.join(" | ")}. Avoid similar combinations.\n`;
  return s;
}

// Try the smarter model first, fall back to the lighter one if it is busy or out of requests.
async function askStylist(
  prompt: string,
  schema: unknown,
  maxOutputTokens?: number
): Promise<Record<string, unknown>> {
  const models = OUTFIT_MODEL === TAG_MODEL ? [OUTFIT_MODEL] : [OUTFIT_MODEL, TAG_MODEL];
  let lastErr: unknown;
  for (const model of models) {
    try {
      return await callGeminiJson({
        model,
        parts: [{ text: prompt }],
        schema,
        temperature: 0.9,
        maxOutputTokens,
      });
    } catch (e) {
      lastErr = e;
      if (e instanceof GeminiError && [404, 429, 503].includes(e.status)) continue;
      throw e;
    }
  }
  throw lastErr;
}

// Tops that can be worn OVER another top (open shirt, overshirt, cardigan...).
const LAYER_RE = /(shirt|overshirt|shacket|flannel|cardigan|sweater|jumper|pullover|blouse|kimono|shrug)/;
// Base tops that never go over another top.
const BASE_RE = /(\bt-?shirts?\b|\btees?\b|\btank|camisole|\bcrop|\bpolo)/;

function isLayerTop(i: CatalogItem | undefined): boolean {
  const s = (i?.subtype ?? "").toLowerCase();
  if (!s || BASE_RE.test(s)) return false;
  return LAYER_RE.test(s);
}

// The code (not the AI) checks the outfit makes sense, layers included.
function isValidOutfit(ids: string[], byId: Map<string, CatalogItem>): boolean {
  const items = ids
    .map((id) => byId.get(id))
    .filter((x): x is CatalogItem => Boolean(x));
  const n = (c: string) => items.filter((i) => (i.category ?? "other") === c).length;
  const tops = items.filter((i) => i.category === "top");

  if (n("one_piece") === 1) {
    if (n("bottom") > 0 || n("top") > 0) return false;
  } else if (n("one_piece") === 0) {
    if (n("bottom") !== 1) return false;
    if (tops.length < 1 || tops.length > 2) return false;
    // two tops are only fine when one of them is a layer (e.g. open shirt over a tee)
    if (tops.length === 2 && !tops.some(isLayerTop)) return false;
  } else {
    return false;
  }
  if (n("footwear") > 1 || n("outerwear") > 1 || n("bag") > 1) return false;
  return true;
}

// The code (not the AI) makes sure the glasses setting is respected.
function applyEyewear(
  ids: string[],
  mode: GlassesMode,
  byId: Map<string, CatalogItem>,
  rxIds: string[],
  usage: Map<string, number>
): string[] {
  const isEye = (id: string) => byId.get(id)?.category === "eyewear";
  const eye = ids.filter(isEye);
  const rest = ids.filter((id) => !isEye(id));

  let chosen: string | null = null;
  if (mode === "always" && rxIds.length > 0) {
    // keep the AI's prescription pick, else the pair used least so far
    chosen =
      eye.find((id) => rxIds.includes(id)) ??
      [...rxIds].sort((a, b) => (usage.get(a) ?? 0) - (usage.get(b) ?? 0))[0];
  } else if (mode === "never") {
    chosen = eye.find((id) => !byId.get(id)?.is_prescription) ?? null;
  } else {
    chosen = eye[0] ?? null;
  }

  if (chosen) {
    usage.set(chosen, (usage.get(chosen) ?? 0) + 1);
    return [...rest, chosen];
  }
  return rest;
}

// Turns the AI's short ids into a checked list of real item ids, or null if unusable.
function makeChecker(items: CatalogItem[], cat: Catalog, glassesMode: GlassesMode) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const rxIds = items
    .filter((i) => i.category === "eyewear" && i.is_prescription === true)
    .map((i) => i.id);
  const seen = new Set<string>();
  const usage = new Map<string, number>();

  return (rawIds: unknown): string[] | null => {
    const ids: string[] = Array.isArray(rawIds)
      ? rawIds
          .map((x: unknown) => cat.shortToId.get(String(x).trim().toLowerCase()))
          .filter((x: string | undefined): x is string => Boolean(x))
      : [];
    const uniq = Array.from(new Set(ids));
    if (!isValidOutfit(uniq, byId)) return null;
    const finalIds = applyEyewear(uniq, glassesMode, byId, rxIds, usage);
    const key = [...finalIds].sort().join("|");
    if (seen.has(key)) return null;
    seen.add(key);
    return finalIds;
  };
}

function rxShortIds(items: CatalogItem[], cat: Catalog): string[] {
  return items
    .filter((i) => i.category === "eyewear" && i.is_prescription === true)
    .map((i) => cat.idToShort.get(i.id))
    .filter((x): x is string => Boolean(x));
}

const OUTFIT_ITEM_SCHEMA = {
  name: { type: "STRING" },
  item_ids: { type: "ARRAY", items: { type: "STRING" } },
  reason: { type: "STRING" },
};

// ---------- One occasion ----------

const SCHEMA = {
  type: "OBJECT",
  properties: {
    outfits: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: OUTFIT_ITEM_SCHEMA,
        required: ["name", "item_ids", "reason"],
        propertyOrdering: ["name", "item_ids", "reason"],
      },
    },
  },
  required: ["outfits"],
};

export async function generateOutfits(args: {
  items: CatalogItem[];
  occasion: string;
  note: string;
  count: number;
  glassesMode: GlassesMode;
  history: StylistHistory;
}): Promise<OutfitDraft[]> {
  const { items, occasion, note, count, glassesMode, history } = args;
  const cat = buildCatalog(items);

  const prompt = `You are a personal stylist with good, modern, wearable taste.
Build ${count} DIFFERENT outfits for this occasion: "${occasion}".${note ? `\nExtra request from the user: "${note}"` : ""}

Use ONLY items from the catalog below, referenced by their id (like i3).
${CATALOG_COLUMNS}
${cat.lines.join("\n")}

Rules:
${OUTFIT_RULES}
${glassesRule(glassesMode, rxShortIds(items, cat))}- Do not repeat the same combination, and spread different items across outfits when the catalog is large enough.
${historyRules(history, cat)}
For each outfit return: a short catchy name (max 4 words), the item ids, and one friendly sentence (max 25 words) explaining why it works, written to the user.`;

  const raw = await askStylist(prompt, SCHEMA);
  const check = makeChecker(items, cat, glassesMode);
  const out: OutfitDraft[] = [];
  const list = Array.isArray(raw.outfits) ? (raw.outfits as Record<string, unknown>[]) : [];
  for (const o of list) {
    const ids = check(o.item_ids);
    if (!ids) continue;
    out.push({
      name: String(o.name ?? "").trim().slice(0, 40) || "Outfit",
      itemIds: ids,
      reason: String(o.reason ?? "").trim().slice(0, 220),
    });
  }
  return out.slice(0, count);
}

// ---------- A whole trip ----------

export type TripOutfitDraft = OutfitDraft & { day: number; activity: string };

export type TripPlan = {
  missingMust: string[]; // must-pack pieces the AI did not use
  weather: string;
  lowC: number | null;
  highC: number | null;
  rain: boolean | null;
  tips: string[];
  outfits: TripOutfitDraft[];
};

const TRIP_SCHEMA = {
  type: "OBJECT",
  properties: {
    climate: {
      type: "OBJECT",
      properties: {
        summary: { type: "STRING" },
        low_c: { type: "INTEGER" },
        high_c: { type: "INTEGER" },
        rain: { type: "BOOLEAN" },
      },
      required: ["summary", "low_c", "high_c", "rain"],
      propertyOrdering: ["summary", "low_c", "high_c", "rain"],
    },
    outfits: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          day: { type: "INTEGER" },
          activity: { type: "STRING" },
          ...OUTFIT_ITEM_SCHEMA,
        },
        required: ["day", "activity", "name", "item_ids", "reason"],
        propertyOrdering: ["day", "activity", "name", "item_ids", "reason"],
      },
    },
    tips: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["climate", "outfits", "tips"],
  propertyOrdering: ["climate", "outfits", "tips"],
};

function monthOf(iso: string | null): string {
  const d = iso ? new Date(`${iso}T00:00:00Z`) : new Date();
  return d.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
}

function temp(v: unknown): number | null {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.max(-60, Math.min(60, Math.round(n)));
}

export async function generateTrip(args: {
  items: CatalogItem[];
  city: string;
  days: number;
  startDate: string | null;
  count: number;
  note: string;
  mustIds: string[];
  glassesMode: GlassesMode;
  history: StylistHistory;
}): Promise<TripPlan> {
  const { items, city, days, startDate, count, note, mustIds, glassesMode, history } = args;
  const cat = buildCatalog(items);
  const month = monthOf(startDate);

  const mustShort = mustIds
    .map((id) => cat.idToShort.get(id))
    .filter((x): x is string => Boolean(x));
  const mustRule = mustShort.length
    ? `- MUST-PACK: the user is definitely bringing ${mustShort.join(", ")}. EVERY one of these MUST appear in at least one outfit (use the more versatile ones in several). Build the rest of the trip around them, choosing other pieces that go well with them, so the whole bag mixes and matches.\n`
    : "";

  const spread =
    count >= days
      ? "Give every day at least one outfit; put any extra outfits on days with evening plans or special events."
      : "There are fewer outfits than days, so some outfits will be worn again on other days: make them versatile.";

  const prompt = `You are a travel stylist. You plan outfits for a trip and pack a light, mix-and-match capsule wardrobe.
Trip: ${days} ${days === 1 ? "day" : "days"} in "${city}", travelling in ${month}${startDate ? ` (starting ${startDate})` : ""}.${note ? `\nPlans and notes from the user: "${note}"` : ""}

Step 1 - Weather: estimate the TYPICAL weather in ${city} in ${month} from what you know (this is not a live forecast): a short summary (max 15 words), the usual low and high in degrees Celsius, and whether rain is likely.

Step 2 - Outfits: plan exactly ${count} outfits for days 1 to ${days}. ${spread}
Use ONLY items from the catalog below, referenced by their id (like i3).
${CATALOG_COLUMNS}
${cat.lines.join("\n")}

Rules:
${OUTFIT_RULES}
${mustRule}${glassesRule(glassesMode, rxShortIds(items, cat))}- Dress for the weather you estimated: layers for cold days, mornings or evenings; light, breathable pieces for heat; closed shoes if rain is likely.
- Pack light: reuse bottoms, footwear and outerwear across days; use at most 2 or 3 pairs of footwear for the whole trip; a top may appear at most twice unless the catalog has too few tops.
- Every outfit must be a different combination. Match each outfit to that day's likely activity (travel day, sightseeing, beach, dinner, event...).
${historyRules(history, cat)}
For each outfit return: day (a number from 1 to ${days}), activity (2 to 4 words, e.g. "Travel day", "Sightseeing", "Dinner out"), a short catchy name (max 4 words), the item ids, and one friendly sentence (max 30 words) on why it works, including how to layer it when it is layered.

Step 3 - Tips: 3 to 5 short packing tips for this trip (max 15 words each).`;

  const raw = await askStylist(prompt, TRIP_SCHEMA, 8192);
  const check = makeChecker(items, cat, glassesMode);

  const outfits: TripOutfitDraft[] = [];
  const list = Array.isArray(raw.outfits) ? (raw.outfits as Record<string, unknown>[]) : [];
  for (const o of list) {
    const ids = check(o.item_ids);
    if (!ids) continue;
    const dayNum = Math.round(Number(o.day));
    outfits.push({
      day: Number.isFinite(dayNum) ? Math.min(days, Math.max(1, dayNum)) : 1,
      activity: String(o.activity ?? "").trim().slice(0, 40) || "Travel",
      name: String(o.name ?? "").trim().slice(0, 40) || "Outfit",
      itemIds: ids,
      reason: String(o.reason ?? "").trim().slice(0, 260),
    });
    if (outfits.length >= count) break;
  }
  outfits.sort((a, b) => a.day - b.day);

  const climate = (raw.climate ?? {}) as Record<string, unknown>;
  const tips = Array.isArray(raw.tips)
    ? raw.tips.map((t) => String(t).trim().slice(0, 140)).filter(Boolean).slice(0, 5)
    : [];

  const used = new Set(outfits.flatMap((o) => o.itemIds));
  const missingMust = mustIds.filter((id) => cat.idToShort.has(id) && !used.has(id));

  return {
    missingMust,
    weather: String(climate.summary ?? "").trim().slice(0, 140),
    lowC: temp(climate.low_c),
    highC: temp(climate.high_c),
    rain: typeof climate.rain === "boolean" ? climate.rain : null,
    tips,
    outfits,
  };
}
