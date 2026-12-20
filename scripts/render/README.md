# Orchid turntable render

Cycles CPU render of the Poliigon PlantOrchid001 (`~/Downloads/PlantOrchid001/`, never saved over).

## Run
Use the real binary; the `~/.local/bin/blender` symlink loses Blender's resources and crashes (`bpy_types`).

```
B=/Applications/Blender.app/Contents/MacOS/Blender
M=~/Downloads/PlantOrchid001/PlantOrchid001_Blender_Cycles.blend
# single frame
$B -b $M --python scripts/render/orchid_turntable.py -- --frame 1 --samples 96 --threshold 0.05 --out DIR
# full, resumable sequence (one process, persistent data; existing frames are skipped)
caffeinate -i $B -b $M --python scripts/render/orchid_turntable.py -- --all --samples 96 --threshold 0.05 --out DIR
```
Options: `--frames N` (168), `--res WxH` (1200x1500), `--samples`, `--threshold`, `--first/--last`, `--preview` (300x375), plus light/look knobs (see the script header).

Output is 16-bit RGBA PNG with a transparent background (`film_transparent`), composited over flat `#0f1a14` at encode time. A static shadow-catcher floor carries the contact shadow. Fixed seed, no compositor grain: frame N+1 equals frame 1.

## Choices
- N = 168 frames at 14 fps (12 s per turn), motion blur on (shutter 0.5), 10 threads.
- 96 max samples, adaptive threshold 0.05, OpenImageDenoise.
- AgX "Punchy" look, 85 mm, f/5.6, camera elevation 7 degrees.
- No spike wobble: the model is a single mesh without bones.

## Measured (i7-9750H, 1200x1500)
- 256 samples / 0.03: 3 min 39 s per frame. 96 samples / 0.05: about 1m45s to 2m10s per frame.
- Seam check (frame 1 vs frame 169, preview size, raw 16-bit): PSNR 70.3 dB.
