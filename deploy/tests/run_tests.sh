#!/bin/bash
# Usage: bash run_tests.sh https://192.168.131.10
# Wait 60 seconds between runs: the login rate limit counts the logins made here.
BASE=${1:?usage: bash run_tests.sh https://host}
J='Content-Type: application/json'
S=$RANDOM

show() { printf '%-45s expected %-4s got %s\n' "$1" "$2" "$3"; }
code() { curl -sk -o /dev/null -w '%{http_code}' "$@"; }

signup() {
  B=$(printf '{"username":"%s","email":"%s@example.com","password":"Password123"}' "$1" "$1")
  curl -sk -o /dev/null -X POST "$BASE/api/v1/auth/register" -H "$J" -d "$B"
  L=$(printf '{"username":"%s","password":"Password123"}' "$1")
  curl -sk -o /dev/null -c "/tmp/$1.txt" -X POST "$BASE/api/v1/auth/login" -H "$J" -d "$L"
}

newitem() {
  curl -sk -b "$1" -X POST "$BASE/api/v1/items" -H "$J" -d '{"category":"Keys","title":"Test keys","description":"Test item","location":"Lab","date_occurred":"2026-01-01","secret_detail":"Dinosaur","contact_phone":"03009998877"}' | grep -o '"id":[0-9]*' | head -1 | cut -d: -f2
}

claim() {
  A=$(printf '{"answer":"%s"}' "$3")
  code -b "$1" -X POST "$BASE/api/v1/items/$2/claim" -H "$J" -d "$A"
}

F=finder$S
C=claimer$S
signup $F
signup $C
ITEM_A=$(newitem /tmp/$F.txt)
ITEM_B=$(newitem /tmp/$F.txt)

show 'health' 200 "$(code $BASE/api/v1/health)"
show 'bad register input' 400 "$(code -X POST $BASE/api/v1/auth/register -H "$J" -d '{"username":"a"}')"
show 'items without login' 401 "$(code $BASE/api/v1/items)"
show 'missing item' 404 "$(code -b /tmp/$C.txt $BASE/api/v1/items/999999)"
show 'finder claims own item' 403 "$(claim /tmp/$F.txt $ITEM_A x)"
show 'user edits other user item' 403 "$(code -b /tmp/$C.txt -X PUT $BASE/api/v1/items/$ITEM_A -H "$J" -d '{"title":"hack","description":"hack","location":"hack"}')"
show 'user calls admin route' 403 "$(code -b /tmp/$C.txt $BASE/api/v1/admin/items)"
for n in 1 2 3; do show "wrong guess $n" 200 "$(claim /tmp/$C.txt $ITEM_A wrong$n)"; done
show 'fourth wrong guess' 429 "$(claim /tmp/$C.txt $ITEM_A wrong4)"

echo 'Correct claim on item B (answer typed with spaces and capitals):'
curl -sk -b /tmp/$C.txt -X POST $BASE/api/v1/items/$ITEM_B/claim -H "$J" -d '{"answer":"  DINOSAUR "}'
echo
echo 'Times the phone appears in the item list (must be 0):'
curl -sk -b /tmp/$C.txt $BASE/api/v1/items | grep -c 03009998877
