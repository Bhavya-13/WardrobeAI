Outfi - Phase 10b: must-pack pieces for trips

Needs Phase 10 (trip planner) installed first.

1) DATABASE FIRST
   Supabase > SQL Editor > New query > paste supabase/phase10b.sql > Run.
   (Adds one column, trips.must_ids.) If Phase 10's phase10.sql is not run yet, run that first.

2) CODE
   Extract the zip, copy the CONTENTS of the inner "wardrobe-ai" folder into your project
   root. Overwrite when asked. New file: app/trips/MustPackPicker.tsx

3) TEST
   npm run build / npm run dev
   - Trips > "Must-pack pieces" > Choose: tap up to 8 clothes (filter by type at the top), Done.
   - Plan the trip. Every must-pack piece should appear in at least one outfit, and the rest
     of the trip is built to go with them.
   - On the trip page, must-pack pieces come first in the packing list with a "Must" badge.
     If the AI skipped one, a note says which.

4) git add . / git commit -m "Trips: must-pack pieces" / git push
