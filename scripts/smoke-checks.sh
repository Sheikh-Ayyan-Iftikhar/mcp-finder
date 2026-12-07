#!/bin/sh
FAIL=0
text() { curl -s -m 30 "$BASE$1" | sed -e 's/<script[^>]*>[^<]*<\/script>//g' -e 's/<style[^>]*>[^<]*<\/style>//g' -e 's/<[^>]*>/ /g' | tr -s ' \n' ' '; }
check() { # name, haystack, pattern
  if printf '%s' "$2" | grep -qE "$3"; then echo "PASS  $1"; else echo "FAIL  $1  (expected /$3/)"; FAIL=1; fi
}
nocheck() {
  if printf '%s' "$2" | grep -qE "$3"; then echo "FAIL  $1  (unexpected /$3/)"; FAIL=1; else echo "PASS  $1"; fi
}
T=$(text /); check "landing: headline" "$T" "Find the Right MCP for Anything You Want to Build"
check "landing: categories from real data" "$T" "Browse by category"
check "landing: recently updated section" "$T" "Recently updated"
nocheck "landing: no fabricated 'Featured' section" "$T" "Featured"
T=$(text "/search?q=I+need+an+MCP+for+PostgreSQL+database+operations"); check "search: NL query finds Postgres Tools" "$T" "Postgres Tools"
check "search: keyword-mode banner shown" "$T" "Keyword results"
check "search: unknown data labelled" "$T" "Not available"
check "search: category marked Inferred" "$T" "Inferred"
check "search: result count" "$T" "1 server"
T=$(text "/search?transport=streamable-http&unknown=0"); check "filters from URL: only http server" "$T" "browser-tester"; nocheck "filters from URL: excludes stdio" "$T" "Postgres Tools|github-helper"
check "filters from URL: count" "$T" "1 server"
check "filters from URL: chip rendered" "$T" "Remove filter streamable-http"
T=$(text "/search?language=Rust&unknown=0"); check "empty state with active filter" "$T" "No servers match your search"; check "empty state offers clear filters" "$T" "Clear all filters"
T=$(text "/search?q=zzzzqqqq"); check "empty state for no match" "$T" "Nothing matched"
T=$(text "/search?sort=freshness"); check "sort=freshness honoured" "$T" "Recently updated"
CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/search?sort=evil&page=-1&unknown=zzz&language=%3Cscript%3E"); [ "$CODE" = "200" ] && echo "PASS  hostile params -> 200" || { echo "FAIL  hostile params -> $CODE"; FAIL=1; }
T=$(text "/search?page=999"); check "page beyond range handled" "$T" "No servers match|0 servers|Page 999"
S=$(curl -s "$BASE/api/suggest?q=postg"); check "suggest returns real match" "$S" "Postgres Tools"
S=$(curl -s "$BASE/api/suggest?q=p"); check "suggest ignores 1-char query" "$S" '"suggestions":\[\]'
CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/api/cron/sync"); [ "$CODE" = "401" ] && echo "PASS  cron requires auth" || { echo "FAIL  cron -> $CODE"; FAIL=1; }
CODE=$(curl -s -o /dev/null -w "%{http_code}" -H "authorization: Bearer wrong" "$BASE/api/cron/sync"); [ "$CODE" = "401" ] && echo "PASS  cron rejects wrong secret" || { echo "FAIL  cron wrong -> $CODE"; FAIL=1; }
HTML=$(curl -s "$BASE/search?q=postgres")
nocheck "no service-role key or secrets in HTML" "$HTML" "SERVICE_ROLE|s3cret"
echo "---"; [ $FAIL = 0 ] && echo "ALL SMOKE CHECKS PASSED" || echo "SMOKE CHECKS FAILED"
exit $FAIL
