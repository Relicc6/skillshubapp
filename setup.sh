#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# SkillsHub Team App — One-command setup
# Run this once after cloning the repo. It sets up your database,
# creates your .env file, installs packages, and launches the app.
# ─────────────────────────────────────────────────────────────────────────────
set -e

echo ""
echo "╔════════════════════════════════════════════════╗"
echo "║       SkillsHub Team App — Setup Wizard        ║"
echo "╚════════════════════════════════════════════════╝"
echo ""
echo "You need 3 values from your Supabase project."
echo "They are all found on ONE page: Dashboard → Settings → API"
echo ""
echo "  1. PROJECT URL   (looks like https://xxxx.supabase.co)"
echo "  2. ANON KEY      (long string under 'anon public')"
echo ""
echo "  3. ACCESS TOKEN  — this one is on a different page:"
echo "     supabase.com → click your Account icon (top-right)"
echo "     → Access Tokens → Generate New Token"
echo "     (Name it anything, e.g. 'setup')"
echo ""
echo "─────────────────────────────────────────────────"
echo ""

# ── Collect credentials ──────────────────────────────────────────────────────
read -rp "1. Paste your Project URL:    " SUPABASE_URL
read -rp "2. Paste your Anon Key:       " SUPABASE_ANON_KEY
read -rp "3. Paste your Access Token:   " SUPABASE_ACCESS_TOKEN

echo ""

# Validate that URL looks right
if [[ "$SUPABASE_URL" != https://*.supabase.co* ]]; then
  echo "⚠️  That URL doesn't look right. It should start with https:// and contain .supabase.co"
  echo "   Please re-run setup.sh and try again."
  exit 1
fi

# Extract the project ref (the part between https:// and .supabase.co)
PROJECT_REF=$(echo "$SUPABASE_URL" | sed 's|https://||' | sed 's|\.supabase\.co.*||')

echo "⏳ Applying database schema to your Supabase project..."
echo ""

# JSON-encode the schema SQL (handles quotes, newlines, special chars safely)
if command -v jq &>/dev/null; then
  SCHEMA_JSON=$(jq -Rs '.' supabase/schema.sql)
else
  # Fall back to python3 if jq is not installed
  SCHEMA_JSON=$(python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))' < supabase/schema.sql)
fi

# Send the schema SQL to Supabase via the Management API
RESPONSE=$(curl -s -w "\n%{http_code}" \
  -X POST "https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query" \
  -H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"query\": ${SCHEMA_JSON}}")

HTTP_BODY=$(echo "$RESPONSE" | head -n -1)
HTTP_STATUS=$(echo "$RESPONSE" | tail -n 1)

if [[ "$HTTP_STATUS" == "200" ]]; then
  echo "✅ Database schema applied successfully!"
elif [[ "$HTTP_STATUS" == "401" ]]; then
  echo "❌ Access token was rejected (401). Please:"
  echo "   • Make sure you copied the full token"
  echo "   • Generate a new token at supabase.com → Account → Access Tokens"
  exit 1
elif [[ "$HTTP_STATUS" == "403" ]]; then
  echo "❌ Access token doesn't have permission to this project (403)."
  echo "   The token must belong to the same Supabase account as the project."
  exit 1
else
  echo "⚠️  Schema API returned status $HTTP_STATUS."
  echo "   Response: $HTTP_BODY"
  echo ""
  echo "   This might be fine if the schema was already applied."
  echo "   If the app doesn't work, run the SQL manually:"
  echo "   Supabase Dashboard → SQL Editor → paste contents of supabase/schema.sql"
fi

echo ""

# ── Create .env file ─────────────────────────────────────────────────────────
cat > .env <<EOF
EXPO_PUBLIC_SUPABASE_URL=${SUPABASE_URL}
EXPO_PUBLIC_SUPABASE_ANON_KEY=${SUPABASE_ANON_KEY}
EOF

echo "✅ Created .env with your Supabase credentials"
echo ""

# ── Install npm dependencies ──────────────────────────────────────────────────
echo "⏳ Installing dependencies (this takes about a minute)..."
echo ""
npm install
echo ""
echo "✅ Dependencies installed"
echo ""

# ── Done — launch the app ─────────────────────────────────────────────────────
echo "╔════════════════════════════════════════════════╗"
echo "║              Everything is ready!              ║"
echo "╚════════════════════════════════════════════════╝"
echo ""
echo "📱 Next:"
echo "   1. Install 'Expo Go' on your phone (free, App Store / Google Play)"
echo "   2. Scan the QR code that appears below"
echo "   3. The app will open on your phone!"
echo ""
echo "⚠️  Push notifications only work on real devices, not simulators."
echo ""
echo "Starting Expo..."
echo ""
npx expo start
