#!/usr/bin/env bash
# Run on YOUR machine: downloads every encrypted artifact of a run and decrypts it.
# Usage: bash scripts/collect.sh <run_id> [private_key.pem] [out_dir]
# Default key: the one setup.sh created in ~/.mobile-agent-testers/
set -euo pipefail
export PYTHONUTF8=1   # Python on Windows writes cp1252 otherwise: titles in Arabic or Turkish would stop it
RUN=$1
REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)
PRIV=${2:-$HOME/.mobile-agent-testers/${REPO//\//_}.pem}; OUT=${3:-runs/$1}
# MoneyPad: the key pair was created for the earlier SenaAkyuz/fynpad-testers repo
[ -f "$PRIV" ] || PRIV=$HOME/.mobile-agent-testers/SenaAkyuz_fynpad-testers.pem
# a clean start: what an earlier try left there makes gh refuse to extract ("file exists")
rm -rf "$OUT/enc"; mkdir -p "$OUT/enc"
# only the testers' results, one folder each (not the app, which is large, nor the build log)
# newest artifact per name (a re-run job uploads a second one with the same name)
for pair in $(gh api "repos/$REPO/actions/runs/$RUN/artifacts" --paginate -q '[.artifacts[] | select(.expired | not) | select((.name|startswith("results-")) or (.name|startswith("build-log-")))] | group_by(.name)[] | max_by(.id) | "\(.name)=\(.id)"'); do
  art=${pair%%=*}; id=${pair#*=}
  mkdir -p "$OUT/enc/$art"
  ok=""
  for try in 1 2 3 4; do   # downloads sometimes stop half way: retry until the zip opens
    gh api "repos/$REPO/actions/artifacts/$id/zip" > "$OUT/enc/$art.zip" 2>/dev/null || true
    if python3 -c 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$OUT/enc/$art.zip" "$OUT/enc/$art" 2>/dev/null \
      || python -c 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$OUT/enc/$art.zip" "$OUT/enc/$art" 2>/dev/null; then ok=1; break; fi
    echo "download of $art incomplete, retrying ($try)"; sleep 3
  done
  [ -n "$ok" ] || { echo "::error::could not download $art"; exit 1; }
  rm -f "$OUT/enc/$art.zip"
done
for key in "$OUT"/enc/*/*.key.bin; do
  [ -f "$key" ] || { echo "No results or build logs to decrypt in run $RUN (expired, or the run is still going)"; exit 1; }
  name=$(basename "$key" .key.bin); dir=$(dirname "$key")
  pass=$(openssl pkeyutl -decrypt -inkey "$PRIV" -pkeyopt rsa_padding_mode:oaep -in "$key")
  mkdir -p "$OUT/$name"
  tgz="$dir/$name.tgz"
  openssl enc -d -aes-256-cbc -pbkdf2 -in "$dir/$name.tgz.enc" -pass "pass:$pass" -out "$tgz"
  # The archive was built by jobs that ran untrusted code (the app's own build and the agent that
  # reads the app): refuse a member that escapes the output directory, and refuse symlinks.
  LIST=$(tar tzf "$tgz") || { rm -f "$tgz"; echo "::error::cannot read $name: not a tar archive"; exit 1; }
  if printf '%s\n' "$LIST" | grep -E '(^|/)\.\.(/|$)|^/' >/dev/null; then
    rm -f "$tgz"; echo "::error::refusing $name: an archive member escapes the output directory"; exit 1
  fi
  LISTV=$(tar tvzf "$tgz")
  if printf '%s\n' "$LISTV" | grep -E '^l' >/dev/null; then
    rm -f "$tgz"; echo "::error::refusing $name: the archive contains a symlink"; exit 1
  fi
  tar xzf "$tgz" -C "$OUT/$name"
  rm -f "$tgz"
  # no agent-output.json: no agent ran (map=robot, the map maker with no model)
  [ -f "$OUT/$name/results/agent-output.json" ] && python3 -c "" 2>/dev/null && python3 "$(dirname "$0")/agent_status.py" "$OUT/$name/results/agent-output.json" "$OUT/$name/results/agent-errors.txt" "$name" || true
done
echo "Decrypted into $OUT"
# MoneyPad: a failed build gets its own short report next to the full log
for log in "$OUT"/build-log-*/results/build-*.log; do
  [ -f "$log" ] || continue
  rep="$(dirname "$log")/BUILD-ERRORS.md"
  { echo "# Build errors: $(basename "$log")"; echo; echo '```';
    grep -nE "What went wrong|FAILED|error:|Error:|ERROR|Exception|not found|Cannot find|Unable to" "$log" | head -80; echo '```'; } > "$rep"
  echo "Build report: $rep"
done
if python3 -c "" 2>/dev/null; then   # Windows without Python: the results are there, only the summary is skipped
  python3 "$(dirname "$0")/summarize.py" "$OUT" > "$OUT/SUMMARY.md" && echo "Summary: $OUT/SUMMARY.md"
  # opt-in: a short version to your Slack or Discord webhook, from this machine only
  [ -n "${SUMMARY_WEBHOOK_URL:-}" ] && python3 "$(dirname "$0")/notify.py" "$OUT" || true
fi
echo "How did it go? Tell us what it found, or where it got in the way: https://github.com/pierridotite/mobile-agent-testers/issues/new?template=usage-feedback.yml"
