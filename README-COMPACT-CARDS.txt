Outfi - compact outfit cards

One file: app/outfits/OutfitCard.tsx (overwrite). No database changes.
Builds on the Liked-outfits version, so install that first.

 - Cards are only as tall as their content (no empty space under short cards).
 - Photos sit in one row of equal tiles; more than 4 pieces shows "+N" on the last tile.
 - Name, then small chips (occasion, Made by you, From a trip) on one line.
 - Description is cut to 2 lines, the pieces list to 1 line (hover shows all).
 - Like, Not for me, Wore it, Tweak and Delete sit on ONE row as icon buttons.
 - Also applies on trip pages (same card).

npm run build
git add . / git commit -m "Compact outfit cards" / git push
