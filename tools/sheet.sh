#!/bin/sh
# Contact sheet: tools/sheet.sh out.jpg cols a.jpg b.jpg ...   (needs ffmpeg; used only for reviewing pictures)
out=$1; cols=$2; shift 2; n=$#; rows=$(( (n + cols - 1) / cols )); in=""; f=""; i=0
for p in "$@"; do in="$in -i $p"; f="$f[$i:v]scale=${W:-960}:-1,setsar=1[v$i];"; i=$((i+1)); done
l=""; i=0; while [ $i -lt $n ]; do x=$((i % cols)); y=$((i / cols)); X=0; Y=0; k=1; [ $x -gt 0 ] && X="w0" && while [ $k -lt $x ]; do X="$X+w0"; k=$((k+1)); done; k=1; [ $y -gt 0 ] && Y="h0" && while [ $k -lt $y ]; do Y="$Y+h0"; k=$((k+1)); done; l="$l$X"_"$Y|"; i=$((i+1)); done
v=""; i=0; while [ $i -lt $n ]; do v="$v[v$i]"; i=$((i+1)); done
ffmpeg -loglevel error -y $in -filter_complex "$f${v}xstack=inputs=$n:layout=${l%|}:fill=black" -frames:v 1 -q:v 3 "$out"
