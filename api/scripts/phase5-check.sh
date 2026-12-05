#!/usr/bin/env bash
API=http://localhost:4000
PASS=0; FAIL=0

ok()  { echo "  PASS  $1"; PASS=$((PASS+1)); }
bad() { echo "  FAIL  $1"; FAIL=$((FAIL+1)); }
check() { if [ "$2" = "$3" ]; then ok "$1"; else bad "$1 (expected $2, got $3)"; fi; }
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }
js() { node -pe "const d=JSON.parse(require('fs').readFileSync(0));$1"; }

new_lead() { # name email phone message
  node -e '
    const [name,email,phone,message]=process.argv.slice(1);
    const b={clinicId:"mintleaf-demo",name,message};
    if(email) b.email=email; if(phone) b.phone=phone;
    console.log(JSON.stringify(b));' "$1" "$2" "$3" "$4" \
  | curl -s -X POST $API/leads -H "Content-Type: application/json" -d @- | js 'd.id'
}

wait_draft() { # leadId -> message id of its draft
  local id=""
  for i in $(seq 1 20); do
    id=$(curl -s "$API/messages?status=DRAFT" -H "$AUTH" | js "(d.find(m=>m.leadId==='$1')||{}).id||''")
    [ -n "$id" ] && break
    sleep 2
  done
  echo "$id"
}

echo "== Auth =="
check "GET /leads without a token is 401" 401 "$(code $API/leads)"
check "wrong password is 401" 401 "$(code -X POST $API/auth/login -H 'Content-Type: application/json' -d '{"email":"owner@mintleaf.test","password":"wrong-password"}')"
TOKEN=$(curl -s -X POST $API/auth/login -H "Content-Type: application/json" \
  -d '{"email":"owner@mintleaf.test","password":"Demo1234!"}' | js 'd.accessToken')
AUTH="Authorization: Bearer $TOKEN"
[ ${#TOKEN} -gt 100 ] && ok "owner login returns a token" || bad "owner login returns a token"
check "token role is OWNER" OWNER "$(curl -s $API/auth/me -H "$AUTH" | js 'd.role')"

echo "== Approve flow (lead A, with email) =="
A=$(new_lead "Tania Akter" "tania@example.com" "" "Hi, I would like to book a teeth whitening session.")
MSG_A=$(wait_draft "$A")
[ -n "$MSG_A" ] && ok "AI draft created for lead A" || bad "AI draft created for lead A"
check "edit draft is 200" 200 "$(code -X PATCH $API/messages/$MSG_A -H "$AUTH" -H 'Content-Type: application/json' -d '{"body":"Hi Tania, whitening is $180 and takes about 60 minutes. What day and time suit you?"}')"
check "approve is 201" 201 "$(code -X POST $API/messages/$MSG_A/approve -H "$AUTH")"
check "approve again is 409" 409 "$(code -X POST $API/messages/$MSG_A/approve -H "$AUTH")"
DETAIL=$(curl -s $API/leads/$A -H "$AUTH")
check "lead A status is CONTACTED" CONTACTED "$(echo "$DETAIL" | js 'd.status')"
check "3 follow-ups scheduled" 3 "$(echo "$DETAIL" | js 'd.followUps.length')"
check "events MESSAGE_SENT + FOLLOWUPS_SCHEDULED" true "$(echo "$DETAIL" | js "['MESSAGE_SENT','FOLLOWUPS_SCHEDULED'].every(t=>d.events.some(e=>e.type===t))")"

echo "== Phone-only lead cannot be emailed =="
P=$(new_lead "Farhan Hossain" "" "+8801711000000" "Hello, how much is a dental filling?")
MSG_P=$(wait_draft "$P")
[ -n "$MSG_P" ] && ok "AI draft created for phone-only lead" || bad "AI draft created for phone-only lead"
check "approve phone-only draft is 400" 400 "$(code -X POST $API/messages/$MSG_P/approve -H "$AUTH")"

echo "== Patient reply cancels follow-ups (lead C) =="
C=$(new_lead "Rafi Chowdhury" "rafi@example.com" "" "Can I book a check-up and cleaning this week?")
MSG_C=$(wait_draft "$C")
check "approve lead C draft is 201" 201 "$(code -X POST $API/messages/$MSG_C/approve -H "$AUTH")"
check "log patient reply is 201" 201 "$(code -X POST $API/leads/$C/reply -H "$AUTH" -H 'Content-Type: application/json' -d '{"body":"Yes, Saturday 10am please"}')"
DC=$(curl -s $API/leads/$C -H "$AUTH")
check "lead C has 0 pending follow-ups" 0 "$(echo "$DC" | js "d.followUps.filter(f=>f.status==='PENDING').length")"
check "lead C has PATIENT_REPLIED event" true "$(echo "$DC" | js "d.events.some(e=>e.type==='PATIENT_REPLIED')")"

echo "== Follow-up becomes a draft (waiting up to ~3 minutes) =="
N=0
for i in $(seq 1 40); do
  N=$(curl -s "$API/messages?status=DRAFT" -H "$AUTH" | js "d.filter(m=>m.leadId==='$A').length")
  [ "${N:-0}" -ge 1 ] 2>/dev/null && break
  sleep 5
done
[ "${N:-0}" -ge 1 ] 2>/dev/null && ok "follow-up draft appeared for lead A" || bad "follow-up draft appeared for lead A"
FU_MSG=$(curl -s "$API/messages?status=DRAFT" -H "$AUTH" | js "(d.find(m=>m.leadId==='$A')||{}).id||''")
if [ -n "$FU_MSG" ]; then
  check "reject follow-up draft is 201" 201 "$(code -X POST $API/messages/$FU_MSG/reject -H "$AUTH")"
fi

echo "== Booking cancels the rest =="
check "mark lead A BOOKED is 200" 200 "$(code -X PATCH $API/leads/$A/status -H "$AUTH" -H 'Content-Type: application/json' -d '{"status":"BOOKED"}')"
DA=$(curl -s $API/leads/$A -H "$AUTH")
check "lead A has 0 pending follow-ups" 0 "$(echo "$DA" | js "d.followUps.filter(f=>f.status==='PENDING').length")"
check "lead A has FOLLOWUPS_CANCELLED event" true "$(echo "$DA" | js "d.events.some(e=>e.type==='FOLLOWUPS_CANCELLED')")"

echo "== Roles =="
STAFF_EMAIL="staff$(date +%s)@mintleaf.test"
STAFF_BODY=$(node -e 'console.log(JSON.stringify({email:process.argv[1],password:"Reception#2026"}))' "$STAFF_EMAIL")
STAFF_RES=$(curl -s -w "\n%{http_code}" -X POST $API/auth/users -H "$AUTH" -H "Content-Type: application/json" -d "$STAFF_BODY")
STAFF_CODE=$(echo "$STAFF_RES" | tail -n1)
check "owner creates staff user is 201" 201 "$STAFF_CODE"
if [ "$STAFF_CODE" != "201" ]; then
  echo "    email used: $STAFF_EMAIL"
  echo "    response:   $(echo "$STAFF_RES" | sed '$d')"
fi
STAFF_TOKEN=$(curl -s -X POST $API/auth/login -H "Content-Type: application/json" -d "$STAFF_BODY" | js 'd.accessToken')
SAUTH="Authorization: Bearer $STAFF_TOKEN"
check "staff can list leads is 200" 200 "$(code $API/leads -H "$SAUTH")"
check "staff cannot create users (403)" 403 "$(code -X POST $API/auth/users -H "$SAUTH" -H 'Content-Type: application/json' -d '{"email":"x@mintleaf.test","password":"Another#Pass2026"}')"

echo
echo "Result: $PASS passed, $FAIL failed"
[ $FAIL -eq 0 ]