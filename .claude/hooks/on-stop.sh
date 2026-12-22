#!/bin/bash
# .claude/hooks/on-stop.sh – zanim Claude skończy, scripts/check.sh musi przejść.

# Tylko w sesji chmurowej (lokalnie nie spowalniamy każdej odpowiedzi).
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 2

# Nic do sprawdzenia: brak zmian względem main albo ten sam kod już przeszedł kontrolę.
# Gdy odcisku nie da się policzyć, sprawdzamy normalnie.
tree=$(bash scripts/tree-hash.sh 2>/dev/null)
if [ -n "$tree" ]; then
  base=$(git merge-base HEAD origin/main 2>/dev/null)
  [ -n "$base" ] && [ "$tree" = "$(git rev-parse "$base^{tree}")" ] && exit 0
  [ "$tree" = "$(cat "$(git rev-parse --git-path check-ok)" 2>/dev/null)" ] && exit 0
fi

# Kontrole przechodzą, więc Claude może skończyć.
if bash scripts/check.sh > /tmp/check.log 2>&1 < /dev/null; then
  rm -f /tmp/check.tries; exit 0
fi

# Po trzech nieudanych próbach odpuszczamy, żeby nie kręcić się w kółko.
echo try >> /tmp/check.tries
if [ "$(wc -l < /tmp/check.tries)" -gt 3 ]; then
  rm -f /tmp/check.tries
  echo '{"systemMessage": "scripts/check.sh nadal nie przechodzi po trzech próbach"}'
  exit 0
fi

# Pokaż Claude'owi, co nie przeszło, i odeślij go do poprawek.
echo "scripts/check.sh nie przeszedł:" >&2
tail -n 80 /tmp/check.log | tail -c 8000 >&2
echo "Jeśli kontrola jest błędna albo czegoś nie da się uruchomić, nie obchodź tego – napisz, co blokuje." >&2
echo "Checks failed"
exit 2
