# Hero: photoreal orchid turntable — design

Approved by the captain 2026-12-21.

## Intent and why
The home page should make visitors feel the nursery is **real and lush**. The captain wants a **real-looking plant, not an animated/stylised one**, that still **turns in 3D**: it should look exactly like a real potted orchid filmed on a spinning tray in a studio.

## Goals
- Replace the hero's WebGL plant scene with a looping video of a photoreal potted **orchid** (Poliigon PlantOrchid001: pink-veined Phalaenopsis, two spikes, white ceramic pot) turning slowly, rendered in Blender Cycles.
- Indistinguishable at a glance from a filmed studio turntable: soft studio key light from front-left, fill, back/rim light making petals glow and separating the silhouette from the page's dark green; real-camera feel (slightly long lens, natural falloff, light film grain, no CG-clean look); constant slow spin (one turn ≈ 12–16 s), tiny natural wobble of the flower spikes as on a real tray.
- HD and sharp on desktop; lighter (≈720p) on phones; seamless loop (last frame flows into the first).
- Blends into the page: background matches the hero base green (#0f1a14) with edges softened so the video never reads as a box.

## Non-goals
- Drag-to-spin (auto-rotation only).
- Changing the pot (keep the real white ceramic pot) or any other hero copy/layout.
- Keeping the floating leaves / pollen / three.js plant scene in the hero.

## Anti-goals (failure even if it "works")
- Plastic-looking leaves, too-perfect petals, CG lighting, visible loop jump, a visible rectangle around the video, a jarring swap from poster to video, slower page load than today.

## Constraints
- Intel i7-9750H MacBook, no Blender-usable GPU: Cycles on CPU, so render time is hours; use denoising and a sample count chosen from a test frame.
- Tools: Blender 4.5 LTS (`blender` in ~/.local/bin), ffmpeg 9.0.2 (`~/.local/bin/ffmpeg`, static build: H.264/VP9/AV1 availability to be checked; no HEVC-with-alpha assumed).
- Model: ~/Downloads/PlantOrchid001 (Poliigon, `PlantOrchid001_Blender_Cycles.blend` + 4K maps incl. SSS). Licence: Poliigon free asset; captain to confirm commercial use is allowed (noted on the order of the backlog, not blocking the render).
- Next.js 16.5 App Router on Cloudflare Workers (OpenNext); static files are free and unlimited on the plan; keep video files small (target: desktop ≤ ~4 MB, phone ≤ ~1.5 MB).
- Protected files (package.json etc.) untouched; no new npm dependencies.
- Reduced motion: poster still only. No-JS: poster still.

## Approaches considered
1. **Rendered turntable video (chosen).** Cycles render of the scanned-quality model, encoded as a looping video. Most photoreal; fixed angles; heavy one-off render time.
2. Live three.js model with studio lighting. True 3D and interactive, no render time; visibly less real in a browser and a 5–15 MB download.
3. AI-generated (Veo) turntable / phone 3D scan. Rejected: not consistent / patchy foliage; the Gemini attempt produced a labelled image grid, not a video.

## Decided how (captain + first mate)
- Blender Cycles (captain asked which engine; Cycles chosen).
- Rendered with the background colour baked in to match the page (no alpha video), edges softened with a CSS radial mask like the current phone box.
- `<video autoplay muted loop playsinline>` with WebM (VP9 or AV1) + MP4 (H.264) sources, poster = a rendered frame; desktop and phone sizes; reduced-motion and static/no-JS get the poster.
- The three.js hero scene (`src/hero/Scene.tsx`, the lazy chunk, capability gate for 3D) is removed from the hero; `HeroStage` becomes the video island. Unused hero code is deleted, not left dead.
- Proof gates: (1) one test frame side by side with real orchid photos, judged by an overseer for CG tells; (2) the full spin; (3) preview opened in Chrome for the captain.

## Left to the builder
- Exact framing per breakpoint (plant right of headline on desktop, in the 4:5 box on phones), camera angle, lens, light sizes/energies, sample count, frame count and fps (smooth at the chosen speed), encoder settings, how the loop seam is guaranteed (exact 360° over N frames with the wobble periodic in N).
