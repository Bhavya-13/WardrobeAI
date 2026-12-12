Outfi - Liked outfits in one place

No database changes (needs Phase 11's phase11.sql to be run already).

Overwrite: app/outfits/page.tsx, app/outfits/OutfitCard.tsx
These already include Phase 11 (create your own outfit). Install Phase 11 first or together.

Outfits page > "Your outfits" now has: All | Liked | Made by you
 - Liked: every outfit you hearted, including trip outfits (with a "From a trip" link),
   and outfits you made yourself (they are saved as liked). Newest first, up to 100.
 - Un-heart an outfit there and it leaves the list.
 - Links work directly too: /outfits?view=liked

npm run build
git add . / git commit -m "Liked outfits view" / git push
