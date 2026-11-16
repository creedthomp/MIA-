#!/bin/bash
set -e

export PATH="$HOME/.local/share/supabase:$HOME/.local/bin:$HOME/.bun/bin:$PATH"
export DOCKER_HOST="unix://$HOME/.colima/default/docker.sock"

# Load .env.local so config.toml env() substitution (e.g. Google OAuth) resolves
if [ -f .env.local ]; then
  set -a; . ./.env.local; set +a
fi

echo ""
echo "── Mia Dev ──────────────────────────────"

# 1. Colima (Docker VM)
if colima status 2>&1 | grep -q "Running"; then
  echo "  colima       already running"
else
  echo "→ starting colima (this takes ~30s)..."
  colima start
  echo "  colima       ready"
fi

# 2. Supabase local stack
echo "→ starting supabase..."
# After a VM restart Docker revives the containers itself, and `supabase start`
# fails if it checks while the database is still recovering — wait that out.
for _ in {1..30}; do
  [ "$(docker inspect -f '{{.State.Health.Status}}' supabase_db_Mia 2>/dev/null)" = "starting" ] || break
  sleep 2
done
supabase start
# `supabase start` exits early when the stack is already up, leaving the edge
# runtime stopped if Docker didn't revive it (functions then return 503).
docker start supabase_edge_runtime_Mia >/dev/null 2>&1 || true
echo "  supabase     ready"

# 3. Expo dev server
echo ""
echo "→ starting expo..."
echo "─────────────────────────────────────────"
echo ""
bun start
