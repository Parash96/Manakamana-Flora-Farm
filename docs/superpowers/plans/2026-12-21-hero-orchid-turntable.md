# Hero orchid turntable Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the home hero's three.js plant with a looping, photoreal Cycles-rendered turntable video of the Poliigon orchid that looks filmed on a spinning tray.

**Architecture:** A Blender Python script (run headless against the Poliigon .blend) builds a studio, animates one exact 360° turn over N frames and renders a 4:5 PNG sequence; an ffmpeg script encodes WebM + MP4 at two sizes plus posters into `public/hero/`; a small client island `HeroOrchid` plays the video inside a soft-masked 4:5 box (right of the headline on desktop, the existing box on phones). The three.js hero (Scene, HeroStage, capabilities, stills pipeline) is deleted.

**Tech Stack:** Blender 4.5 LTS Cycles (CPU), ffmpeg 9.0.2 (static, `~/.local/bin/ffmpeg`), Next.js 16.5 App Router, React 19, Tailwind v4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-21-hero-orchid-turntable-design.md`

## Global Constraints

- Worktree `/Users/parash/Developer/manakamana-flora-farm/.worktrees/hero-turntable`, branch `fm/hero-turntable`. No push, merge or deploy.
- Protected files untouched: README.md, AGENTS.md, package.json, package-lock.json, next.config.ts, vercel.json, tsconfig.json. No new npm dependencies (three stays: CategoryRing/WhyUs use it).
- Model source (read-only): `~/Downloads/PlantOrchid001/PlantOrchid001_Blender_Cycles.blend` + its 4K maps. Never edit it in place; `--python` scripts open it and save nothing back.
- Page base colour `#0f1a14`; rendered background must match it after encoding (measured corner pixels within ΔE ≈ 2).
- One revolution ≈ 12–16 s; seamless loop; spike wobble periodic in the loop.
- Video size targets: desktop ≤ ~4 MB per format, phone ≤ ~1.5 MB per format.
- Reduced motion, Save-Data, no JS, failed video → poster image only. Headless browsers only for checks; captain's port 3000 never touched; use 3140+.
- Next.js 16.5 differs from training data: read `node_modules/next/dist/docs/` before touching Next APIs (AGENTS.md).

## Review Focus

1. iOS Safari / Low Power Mode refuses autoplay → poster stays, no native play button or black box (`play()` rejection caught, no `controls`).
2. Poster → video swap must not jump: poster is exactly frame 0 of the same encode, same box, same mask.
3. Loop seam: frame N must equal frame 0 so the wrap is invisible (camera, light and wobble all periodic).
4. Off-screen / hidden tab → video paused (battery, CPU on phones); resumes when visible.
5. Encoded colour shift (BT.709 / full vs limited range) making the baked background differ from `#0f1a14` → visible box edge.

---

### Task 1: Studio scene + test frame (Blender specialist; overseer reviews)

**Files:**
- Create: `scripts/render/orchid_turntable.py` (Blender Python; args after `--`: `--frames N --res WxH --samples S --out DIR [--frame K] [--preview]`)
- Create: `scripts/render/README.md` (how to run; timings measured)

**Interfaces:**
- Produces: PNG frames `DIR/orchid_%04d.png` (frame 1..N), 4:5, base resolution 1200×1500; `--frame K` renders a single frame.

- [ ] **Step 1:** Write the script: open nothing (the .blend is passed on the command line), find the plant root, set the world to a dark studio (world colour so the render background lands on `#0f1a14` after view transform; use Filmic/AgX "Standard" view if needed to hit the colour exactly), add a large soft key area light front-left, a fill, a rim/back light behind the plant to light petals through their SSS, a turntable empty parented to the plant rotating Z 0→360° with LINEAR interpolation over frames 1..N+1 (render 1..N), a periodic spike wobble (sin of 2π·frame/N, a degree or less) on the flower-spike bones/objects if separable (skip if not), a camera ~70–85 mm, slight high angle, plant filling ~80% of the frame height, Cycles CPU, denoise (OpenImageDenoise), compositor film grain subtle, 16-bit PNG.
- [ ] **Step 2:** Render test frame: `blender -b ~/Downloads/PlantOrchid001/PlantOrchid001_Blender_Cycles.blend --python scripts/render/orchid_turntable.py -- --frame 1 --res 1200x1500 --samples 256 --out /private/tmp/claude-501/s/903126741262/scratchpad/orchid/test` → `orchid_0001.png` exists; record render time.
- [ ] **Step 3:** Overseer gate: overseer compares the test frame side by side with 3+ real studio photos of potted Phalaenopsis (found online, saved to the same scratch dir) and lists CG tells (plastic leaves, flat petals, wrong light, background mismatch). Specialist fixes, re-renders. Repeat until overseer verdict PASS (max 3 rounds, then report).
- [ ] **Step 4:** Seam check: render frames 1 and N+1 at 300×375 (`--preview`) and assert mean absolute pixel difference < 1/255 (small Python/numpy or ffmpeg `psnr` check; PSNR ≥ 45 dB). Expected: PASS.
- [ ] **Step 5:** Commit script + README (never the renders).

### Task 2: Full render + encode

**Files:**
- Create: `scripts/render/encode-turntable.sh` (`encode-turntable.sh <frames-dir> <fps>`)
- Create: `public/hero/orchid-1200.webm`, `public/hero/orchid-1200.mp4`, `public/hero/orchid-600.webm`, `public/hero/orchid-600.mp4`, `public/hero/orchid-poster-1200.webp`, `public/hero/orchid-poster-600.webp`

**Interfaces:**
- Consumes: Task 1 PNG frames.
- Produces: the six files above; posters are frame 1 of the same render.

- [ ] **Step 1:** Choose N and fps from the measured per-frame time so the render finishes in ≤ ~6 h: preferred N = 192 at 16 fps (12 s/turn); fallback N = 144 at 12 fps. Record the choice in `scripts/render/README.md`.
- [ ] **Step 2:** Full render in the background to `/private/tmp/claude-501/s/903126741262/scratchpad/orchid/frames` (resumable: skip existing frames).
- [ ] **Step 3:** Encode: VP9 WebM (`-c:v libvpx-vp9 -b:v 0 -crf ~32 -row-mt 1`), H.264 MP4 (`-c:v libx264 -crf ~22 -preset slow -pix_fmt yuv420p -movflags +faststart -tag:v avc1`), both `-an`, BT.709 tagged; 1200×1500 and 600×750; posters with sharp or ffmpeg webp q≈80.
- [ ] **Step 4:** Verify: sizes within targets; `ffmpeg -i orchid-1200.mp4 -vf "select=eq(n\,0)"` corner pixel vs `#0f1a14` within ΔE ≈ 2; last frame vs first frame PSNR ≥ 40 dB on the encoded file. Expected: all PASS.
- [ ] **Step 5:** Commit script + public/hero media.

### Task 3: `HeroOrchid` island + Hero layout; remove the three.js hero

**Files:**
- Create: `src/hero/HeroOrchid.tsx`
- Modify: `src/hero/Hero.tsx`
- Delete: `src/hero/Scene.tsx`, `src/hero/HeroStage.tsx`, `src/hero/capabilities.ts`, `scripts/dev/hero-still.mjs`, `public/hero/hero-still-{1920,960,box}.webp`, `src/__tests__/heroStage.test.tsx`, `src/__tests__/heroStageBox.test.tsx`, `src/__tests__/capabilities.test.ts`
- Modify: `src/__tests__/home.test.tsx` (hero still assertion), `src/__tests__/imageLoader.test.ts:17` (use an orchid poster path)
- Test: `src/__tests__/heroOrchid.test.tsx`

**Interfaces:**
- Produces: `export function HeroOrchid({ size, className }: { size: "1200" | "600"; className?: string }): JSX.Element` — renders the poster `<img>` (server-renderable) and, on the client when allowed, a `<video>` over it.

- [ ] **Step 1: Write failing tests** in `heroOrchid.test.tsx`:
  - `renders the poster for the size`: `img[src="/hero/orchid-poster-1200.webp"]`, `alt=""`, `fetchPriority="high"`.
  - `adds a muted looping inline autoplay video with webm then mp4`: after mount (matchMedia reduced-motion false, no saveData) a `video` with `muted`, `loop`, `playsInline`, `autoPlay`, no `controls`, `aria-hidden`, poster = same webp; `source[0]` type `video/webm` src `/hero/orchid-1200.webm`, `source[1]` `video/mp4` `/hero/orchid-1200.mp4`.
  - `reduced motion → no video`: matchMedia `(prefers-reduced-motion: reduce)` true → no `video` element, poster present.
  - `Save-Data → no video`: `navigator.connection.saveData = true` → no `video`.
  - `play() rejection keeps the poster and hides the video`: `HTMLMediaElement.prototype.play` rejects → video has `data-failed` / opacity 0, no throw.
  - `video error → removed`: dispatch `error` on the video → poster only.
  - `pauses when off-screen and resumes when visible`: mock IntersectionObserver; not intersecting → `pause` called; intersecting → `play` called; `document.visibilityState = "hidden"` + `visibilitychange` → `pause`.
  - `fades in only after playing`: before `playing` event opacity 0, after it 1.
- [ ] **Step 2:** Run `npx vitest run src/__tests__/heroOrchid.test.tsx` → FAIL (module not found).
- [ ] **Step 3:** Implement `HeroOrchid` ("use client"): poster img always; `useEffect` decides allowed (reduced-motion via matchMedia, saveData); video absolutely positioned over the poster, `preload="metadata"` on phones (`size === "600"`) else `"auto"`, opacity transition ~0.4 s on `playing`; IntersectionObserver + visibilitychange pause/resume; `play().catch(...)` → failed state; `error` → remove video.
- [ ] **Step 4:** Run the test file → PASS.
- [ ] **Step 5:** Update `Hero.tsx`: remove the full-bleed `<picture data-hero-still>`, `HeroStage`, and keep the left-to-right scrim only if the plant box overlaps copy (it should not). Desktop: a right-side 4:5 box (height ≈ 82% of the hero, right-aligned within `max-w-[90rem]`, vertically centred) containing the radial glow div and `<HeroOrchid size="1200">` with the existing mask `[mask-image:radial-gradient(closest-side,#000_70%,transparent)]`. Phones: the existing 4:5 box keeps its glow + mask, contents become `<HeroOrchid size="600">`; delete `data-hero-box`. Each breakpoint renders only its own island (`md:hidden` / `max-md:hidden` wrappers) so a phone never downloads the 1200 video (the island must not start the video when its wrapper is `display:none`: check `offsetParent`/IO before adding the video). Update the doc comment.
- [ ] **Step 6:** Delete the files listed above; fix `home.test.tsx` to assert the desktop poster `img[src="/hero/orchid-poster-1200.webp"]` and phone poster 600; fix `imageLoader.test.ts:17` path.
- [ ] **Step 7:** `npm run test:run` → all pass; `npx tsc --noEmit` → no new errors; `npm run build` → green; `grep -rn "hero-still\|HeroStage\|capabilities" src scripts` → nothing.
- [ ] **Step 8:** Commit.

### Task 4: Real-browser verification + preview

- [ ] **Step 1:** Run the worktree app on port 3140 (`npm run dev -- -p 3140` or `next start` after build). Headless Chrome (puppeteer-core/Playwright installed in scratch only) at 1920×1080, 1440×900, 1280×800, iPhone 14 (390×844), iPad: screenshot at t=0 (poster) and t=3 s (playing); confirm `video.paused === false`, no visible box edge (sample pixels at the box border vs `#0f1a14`), copy not overlapped, no console errors, no horizontal overflow; emulate reduced motion → no video element; emulate a hidden tab → paused.
- [ ] **Step 2:** Record a 15 s real-time capture (CDP screencast → ffmpeg) of desktop showing one full loop; save with screenshots to `/Users/parash/Developer/manakamana-flora-farm/.firstmate/reports/hero-turntable/`.
- [ ] **Step 3:** Network check: phone viewport downloads only the 600 files; desktop only the 1200 files.
- [ ] **Step 4:** Report STATUS to `.firstmate/reports/hero-turntable.md`. First mate then opens the preview in Chrome for the captain (captain's standing request).
