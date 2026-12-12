Outfi - Phase 11: create and save your own outfits

1) DATABASE FIRST
   Supabase > SQL Editor > New query > paste supabase/phase11.sql > Run.
   (Adds outfits.source = 'ai' or 'user'.) If you push first, the Outfits page will error.

2) CODE
   Copy the CONTENTS of the inner "wardrobe-ai" folder into your project root.
   Overwrite: app/outfits/OutfitCard.tsx, app/outfits/page.tsx
   New: app/outfits/OutfitBuilder.tsx, app/outfits/CreateOutfitButton.tsx

3) TEST: npm run build / npm run dev
   - Outfits > "Made your own combo?": tap pieces, name it, pick the occasion, Save outfit.
   - It appears in Your outfits with a "Made by you" badge, already Liked.
   - "Tweak" on any outfit opens the builder with its pieces, to save a new version.

4) git add . / git commit -m "Phase 11: create your own outfits" / git push
