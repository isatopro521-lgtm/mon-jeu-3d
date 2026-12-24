#!/bin/bash
# mix brut -> mix normalise a -14 LUFS, crete vraie -1 dBTP (deux passes loudnorm) ; usage : finaliser.sh brut.wav sortie.wav
set -e
J=$(ffmpeg -hide_banner -y -i "$1" -af loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
g(){ echo "$J" | python3 -c "import json,sys;print(json.load(sys.stdin)['$1'])"; }
ffmpeg -hide_banner -loglevel error -y -i "$1" -af "loudnorm=I=-14:TP=-1.0:LRA=11:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset):linear=true,alimiter=limit=0.89:level=false" -ar 48000 "$2"
