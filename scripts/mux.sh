#!/bin/sh
set -eu
# Arguments are the raw Annex B video, PCM mix, and destination.
"${FFMPEG:-ffmpeg}" -v warning -y -framerate 60 -i "$1" -f s16le -ar 48000 -ac 2 -i "$2" -map 0:v:0 -map 1:a:0 -c:v copy -bsf:v 'setts=ts=N*1000' -video_track_timescale 60000 -c:a aac -b:a 192k -movflags +faststart "$3"
