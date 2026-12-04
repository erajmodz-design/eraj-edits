#!/bin/bash
# usage: gem.sh video.mp4 "prompt" [model]
F="$1"; P="$2"; M="${3:-gemini-3.7-flash}"; H="x-goog-api-key: x"; B=https://generativelanguage.googleapis.com
N=$(stat -c%s "$F")
URL=$(curl -s -D - -o /dev/null -X POST "$B/upload/v1beta/files" -H "$H" -H "X-Goog-Upload-Protocol: resumable" -H "X-Goog-Upload-Command: start" -H "X-Goog-Upload-Header-Content-Length: $N" -H "X-Goog-Upload-Header-Content-Type: video/mp4" -H "Content-Type: application/json" -d '{"file":{"display_name":"v"}}' | grep -i '^x-goog-upload-url' | cut -d' ' -f2 | tr -d '\r')
URI=$(curl -s "$URL" -H "$H" -H "Content-Length: $N" -H "X-Goog-Upload-Offset: 0" -H "X-Goog-Upload-Command: upload, finalize" --data-binary "@$F" | jq -r .file.uri)
NAME=${URI#*v1beta/}
for i in $(seq 60); do S=$(curl -s "$B/v1beta/$NAME" -H "$H" | jq -r .state); [ "$S" = ACTIVE ] && break; sleep 3; done
jq -n --arg u "$URI" --arg p "$P" '{contents:[{parts:[{file_data:{mime_type:"video/mp4",file_uri:$u}},{text:$p}]}]}' > /tmp/claude-0/s/462381694739/scratchpad/greq.json
curl -s -X POST "$B/v1beta/models/$M:generateContent" -H "$H" -H "Content-Type: application/json" -d @/tmp/claude-0/s/462381694739/scratchpad/greq.json | jq -r '.candidates[0].content.parts[].text // .error.message'
