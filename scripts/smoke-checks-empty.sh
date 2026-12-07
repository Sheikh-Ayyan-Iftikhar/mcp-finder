#!/bin/sh
FAIL=0
text() { curl -s -m 30 "$BASE$1" | sed -e 's/<script[^>]*>[^<]*<\/script>//g' -e 's/<style[^>]*>[^<]*<\/style>//g' -e 's/<[^>]*>/ /g' | tr -s ' \n' ' '; }
check() { if printf '%s' "$2" | grep -qE "$3"; then echo "PASS  $1"; else echo "FAIL  $1 (expected /$3/)"; FAIL=1; fi; }
nocheck() { if printf '%s' "$2" | grep -qE "$3"; then echo "FAIL  $1 (unexpected /$3/)"; FAIL=1; else echo "PASS  $1"; fi; }
T=$(text /); check "empty catalog: landing says syncing" "$T" "Catalog is syncing"; nocheck "empty catalog: no cards/categories invented" "$T" "Browse by category|Recently updated|Recently added"
T=$(text "/search?q=github"); check "empty catalog: search says syncing" "$T" "Catalog is syncing"
echo "---"; [ $FAIL = 0 ] && echo "EMPTY-STATE CHECKS PASSED" || echo "EMPTY-STATE CHECKS FAILED"; exit $FAIL
