# Cleanbin Integrations

Cleanbin exposes a plain-text CLI endpoint at `POST /raw` and an OpenAPI 3.1 schema at `GET /api/openapi.json`.

## Shell Alias (`bash` / `zsh`)

```bash
# Add to ~/.bashrc or ~/.zshrc
export CLEANBIN_URL="https://cleanbin.xyz"
# Optional: create a personal token in /dashboard/account
# export CLEANBIN_TOKEN="cb_..."

cb() {
  local headers=()
  if [ -n "${CLEANBIN_TOKEN:-}" ]; then
    headers+=(-H "Authorization: Bearer $CLEANBIN_TOKEN")
  fi
  if [ -n "${1:-}" ]; then
    headers+=(-H "X-Slug: $1")
  fi
  curl -fsS "${headers[@]}" --data-binary @- "$CLEANBIN_URL/raw"
}
```

Usage:

```bash
git diff | cb
cat deploy.log | cb deploy-log
```

## PowerShell Function (Windows)

```powershell
function cb {
  param([string]$Slug = "")
  $uri = "https://cleanbin.xyz/raw"
  $headers = @{}
  if ($env:CLEANBIN_TOKEN) { $headers["Authorization"] = "Bearer $env:CLEANBIN_TOKEN" }
  if ($Slug) { $headers["X-Slug"] = $Slug }
  $body = ($input | Out-String)
  Invoke-RestMethod -Method Post -Uri $uri -Headers $headers -ContentType "text/plain; charset=utf-8" -Body $body
}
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
