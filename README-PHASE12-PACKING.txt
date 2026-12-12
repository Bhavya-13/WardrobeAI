Outfi - Phase 12: packing lists from outfits you pick, with tick boxes

1) DATABASE FIRST: Supabase > SQL Editor > paste supabase/phase12.sql > Run.
   (Needs phase10.sql and phase10b.sql already run.)

2) CODE: copy the CONTENTS of the inner "wardrobe-ai" folder into your project root.
   Overwrite: app/trips/page.tsx, app/trips/[id]/page.tsx
   New: app/trips/NewPackingList.tsx, app/trips/[id]/PackingList.tsx,
        app/trips/[id]/AddOutfits.tsx, app/trips/[id]/RemoveFromTrip.tsx
   Check the [id] folder keeps its square brackets.

3) TEST: npm run build / npm run dev
   - Trips > "Pack from outfits you like": type a name (date optional) > Pick outfits.
   - The picker opens: filter All / Liked / Made by you, tick outfits (or "Tick all shown"), Add.
   - Packing list: every piece, grouped (Tops, Bottoms, Shoes...), with "x3 outfits",
     tick boxes, "8 of 12 packed" bar, Hide packed, Untick all. Ticks are saved.
   - "Remove from this trip" under an outfit takes it off the trip (the outfit is kept).
   - AI-planned trips get the same tick boxes and an "Add outfits" button too.

4) git add . / git commit -m "Phase 12: packing lists with tick boxes" / git push
