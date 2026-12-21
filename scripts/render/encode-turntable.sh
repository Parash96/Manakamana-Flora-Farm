#!/bin/sh
# encode-turntable.sh <frames-dir> <fps> [out-dir]
# Frames: orchid_0001..orchid_NNNN.png (16-bit RGBA, transparent bg), exactly one turn.
# Composites over a flat BG colour, encodes WebM(VP9)+MP4(H.264) at 1200x1500 and 600x750,
# BT.709 / limited range, then makes posters from decoded frame 0 of the encoded MP4.
# Env: BG (hex, default 101a16 = #0f1a14 compensated for decode shifts), N (frame count,
#      default = number of frames in dir), CRF_VP9_1200/600, CRF_X264_1200/600, FFMPEG.
set -eu
DIR=$1; FPS=$2; OUT=${3:-public/hero}
FF=${FFMPEG:-ffmpeg}
BG=${BG:-101a16}   # page is #0f1a14; this decodes to it in Chrome and WebKit (measured)
N=${N:-$(ls "$DIR"/orchid_[0-9][0-9][0-9][0-9].png | wc -l | tr -d ' ')}
mkdir -p "$OUT"
TAGS="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"

enc() { # size crf_vp9 crf_x264
  W=$1; H=$(( W * 5 / 4 ))
  VF="[1:v]format=rgba64le[f];[0:v][f]overlay=format=gbrp:shortest=1,scale=${W}:${H}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p"
  IN="-framerate $FPS -start_number 1 -i $DIR/orchid_%04d.png"
  SRC="-f lavfi -i color=c=0x$BG:s=1200x1500:r=$FPS"
  $FF -y -loglevel error $SRC $IN -filter_complex "$VF" -frames:v "$N" -an $TAGS \
    -c:v libvpx-vp9 -b:v 0 -crf "$2" -row-mt 1 -deadline good -cpu-used 1 -g "$N" -pix_fmt yuv420p "$OUT/orchid-$W.webm"
  $FF -y -loglevel error $SRC $IN -filter_complex "$VF" -frames:v "$N" -an $TAGS \
    -c:v libx264 -crf "$3" -preset slow -pix_fmt yuv420p -movflags +faststart -tag:v avc1 "$OUT/orchid-$W.mp4"
  # poster = decoded frame 0 of the encoded MP4 (same colour pipeline as the video)
  $FF -y -loglevel error -i "$OUT/orchid-$W.mp4" -frames:v 1 -vf "scale=in_color_matrix=bt709:in_range=tv:out_color_matrix=bt709,format=rgb24" -c:v libwebp -quality 80 "$OUT/orchid-poster-$W.webp"
}
enc 1200 "${CRF_VP9_1200:-26}" "${CRF_X264_1200:-18}"
enc 600 "${CRF_VP9_600:-28}" "${CRF_X264_600:-20}"
ls -l "$OUT"/orchid-*
