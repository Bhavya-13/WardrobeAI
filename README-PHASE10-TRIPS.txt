Outfi - Phase 10: Trip planner + layering

1) DATABASE FIRST
   Supabase > SQL Editor > New query > paste supabase/phase10.sql > Run.
   It adds the trips table and two columns on outfits (trip_id, trip_day).
   If you push the code first, the Outfits page will error (it filters on trip_id).

2) CODE
   Extract the zip, copy the CONTENTS of the inner "wardrobe-ai" folder into your project
   root. Overwrite when asked:
     lib/outfits.ts, lib/wardrobe.ts, lib/dates.ts,
     app/api/outfits/generate/route.ts, app/components/AppHeader.tsx, app/outfits/page.tsx
   New: lib/stylist.ts, app/api/trips/generate/route.ts, app/trips/ (whole folder)

3) TEST
   npm run build
   npm run dev
   - New "Trips" tab: city, leaving date, days (1-14), outfits (1-20), what you will do,
     glasses. Tap Plan.
   - The trip page shows: usual weather (AI estimate, NOT a live forecast), a packing list
     (every piece, and in how many outfits), packing tips, and outfits grouped by day.
   - Outfit cards on a trip work like normal ones (Like, Not for me, Wore it, delete).
   - "Delete trip" at the bottom (tap twice).
   - Layering: outfits can now have an open shirt / overshirt / cardigan / sweater over a
     base top, plus one jacket on the outside. The reason line says how to wear it.
     This also applies to the normal "Make 3 outfits".

4) git add . / git commit -m "Phase 10: trip planner and layering" / git push

NOTES
 - One trip = ONE AI request, whatever the number of outfits.
 - Trip outfits do not show in the Outfits list; they live on their trip page.
 - The weather is the AI's idea of the usual weather for that city and month.
