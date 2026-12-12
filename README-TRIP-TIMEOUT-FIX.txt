Fix: 504 when planning a trip

The trip planner's server function was allowed only 60 seconds. A full trip (one long AI
answer, sometimes tried on two models) can take longer, so Vercel stopped it (504).

Changed files (overwrite when asked):
  app/api/trips/generate/route.ts    60s -> 300s (the Hobby plan maximum)
  app/api/outfits/generate/route.ts  60s -> 120s
  app/trips/TripPlanner.tsx          clear message if it still times out

npm run build
git add . / git commit -m "Give trip planning more time" / git push
