# Cleanbin Integrations

Cleanbin exposes a plain-text CLI endpoint at `POST /raw` and an OpenAPI 3.1 schema at `GET /api/openapi.json`.

## Shell Alias (`bash` / `zsh`)

```bash
# Add to ~/.bashrc or ~/.zshrc (one-line CLI helper with optional slug & tags)
export CLEANBIN_URL="https://cleanbin.xyz"
# Optional: create a personal token in /dashboard/account
# export CLEANBIN_TOKEN="cb_..."

cb() {
  local slug="${1:-}" tags="${2:-}" headers=()
  [ -n "${CLEANBIN_TOKEN:-}" ] && headers+=(-H "Authorization: Bearer $CLEANBIN_TOKEN")
  if [ -n "$tags" ]; then
    local json
    json=$(node -e 'const fs=require("fs");console.log(JSON.stringify({content:fs.readFileSync(0,"utf8"),slug:process.argv[1]||undefined,tags:process.argv[2].split(",").filter(Boolean),ttl:"30d"}))' "$slug" "$tags")
    curl -fsS "${headers[@]}" -H "Content-Type: application/json" -d "$json" "$CLEANBIN_URL/api/paste" | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(process.env.CLEANBIN_URL+"/"+d.id)'
  else
    [ -n "$slug" ] && headers+=(-H "X-Slug: $slug")
    curl -fsS "${headers[@]}" --data-binary @- "$CLEANBIN_URL/raw"
  fi
}
```

Usage:

```bash
git diff | cb
cat deploy.log | cb deploy-log
cat notes.md | cb my-notes "ops,deploy"
```

## PowerShell Function (Windows)

```powershell
function Send-Cleanbin {
  param([string]$Slug = "", [string]$Tags = "")
  $base = if ($env:CLEANBIN_URL) { $env:CLEANBIN_URL } else { "https://cleanbin.xyz" }
  $headers = @{}
  if ($env:CLEANBIN_TOKEN) { $headers["Authorization"] = "Bearer $env:CLEANBIN_TOKEN" }
  $body = ($input | Out-String)
  if ($Tags) {
    $payload = @{ content = $body; ttl = "30d"; tags = ($Tags -split "," | ForEach-Object { $_.Trim() } | Where-Object { $_ }) }
    if ($Slug) { $payload.slug = $Slug }
    $res = Invoke-RestMethod -Method Post -Uri "$base/api/paste" -Headers $headers -ContentType "application/json" -Body ($payload | ConvertTo-Json)
    "$base/$($res.id)"
  } else {
    if ($Slug) { $headers["X-Slug"] = $Slug }
    Invoke-RestMethod -Method Post -Uri "$base/raw" -Headers $headers -ContentType "text/plain; charset=utf-8" -Body $body
  }
}
Set-Alias cb Send-Cleanbin
```

## ShareX Custom Uploader (`.sxcu`)

Save as `cleanbin.sxcu` and import in ShareX → Destinations → Custom uploader settings:

```json
{
  "Version": "15.0.0",
  "Name": "Cleanbin",
  "DestinationType": "TextUploader",
  "RequestMethod": "POST",
  "RequestURL": "https://cleanbin.xyz/raw",
  "Headers": {
    "Authorization": "Bearer YOUR_CB_TOKEN_OR_REMOVE_LINE",
    "X-TTL": "30d"
  },
  "Body": "Binary",
  "URL": "{response}"
}
```

## Raycast Script Command

Save as `cleanbin-upload.sh`, `chmod +x`, and add the folder in Raycast → Extensions → Script Commands:

```bash
#!/bin/bash
# @raycast.schemaVersion 1
# @raycast.title Upload Clipboard to Cleanbin
# @raycast.mode silent
# @raycast.packageName Cleanbin

url=$(pbpaste | curl -fsS --data-binary @- "https://cleanbin.xyz/raw")
printf "%s" "$url" | pbcopy
echo "Copied: $url"
```
