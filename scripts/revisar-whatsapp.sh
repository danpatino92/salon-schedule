#!/bin/bash
# Revisa (solo lectura) cómo está conectado el número de WhatsApp del salón a Meta.
# No envía mensajes, no registra nada y no cambia nada.
# Uso:  copia la llave en Meta y luego:  bash scripts/revisar-whatsapp.sh [ID_cuenta_WhatsApp]
# Toma la llave (token) del portapapeles, no la muestra, no la guarda y borra el portapapeles al final.

G="https://graph.facebook.com/v23.0"
ARG_WABA=$(printf '%s' "$1" | tr -cd '0-9')
TOKEN=$(pbpaste 2>/dev/null | tr -d '[:space:]"'"'")
case "$TOKEN" in
  EAA*) echo "Llave tomada del portapapeles."; printf '' | pbcopy ;;
  *) printf 'Pega la llave (token) y presiona Enter (no se verá): '
     read -rs TOKEN; echo
     TOKEN=$(printf '%s' "$TOKEN" | tr -d '[:space:]"'"'") ;;
esac
[ -z "$TOKEN" ] && { echo "No pegaste nada."; exit 1; }
case "$TOKEN" in EAA*) OK_PREFIX="sí" ;; *) OK_PREFIX="NO (debería empezar con EAA)" ;; esac
echo "  Largo de la llave pegada: ${#TOKEN} caracteres · empieza bien: $OK_PREFIX"

echo
echo "== 1. Permisos de la llave =="
DEBUG=$(curl -s -G "$G/debug_token" --data-urlencode "input_token=$TOKEN" --data-urlencode "access_token=$TOKEN")
echo "$DEBUG" | python3 -c '
import json,sys
try: r=json.load(sys.stdin)
except Exception: print("  Meta no respondió bien (¿hay internet?)."); sys.exit()
d=r.get("data",{})
if not d:
    e=r.get("error",{})
    print("  No se pudo leer la llave.")
    print("  Mensaje de Meta:", e.get("message","(ninguno)"), "· código", e.get("code","?"))
    sys.exit()
if d.get("error"): print("  Aviso de Meta:", d["error"].get("message"))
print("  Válida:", "sí" if d.get("is_valid") else "NO")
print("  Vence:", "nunca" if not d.get("expires_at") else d.get("expires_at"))
print("  Permisos:", ", ".join(d.get("scopes",[])))
print("  Tipo:", d.get("type","?"), "· App:", d.get("application","?"))
print("  Emitida:", d.get("issued_at","?"))
for g in d.get("granular_scopes",[]):
    print("   -", g.get("scope"), "→", ", ".join(g.get("target_ids",[])) or "(sin cuentas)")
'
WABAS=$(echo "$DEBUG" | python3 -c '
import json,sys
d=json.load(sys.stdin).get("data",{})
ids=set()
for g in d.get("granular_scopes",[]):
    if g.get("scope","").startswith("whatsapp_business"): ids.update(g.get("target_ids",[]))
print(" ".join(sorted(ids)))
')
[ -n "$ARG_WABA" ] && WABAS="$ARG_WABA"
if [ -z "$WABAS" ]; then
  echo "  La llave no muestra ninguna cuenta de WhatsApp asignada."
  echo
  printf 'Si tienes el ID de la cuenta de WhatsApp (solo números), escríbelo y Enter; si no, solo Enter: '
  read -r MANUAL
  MANUAL=$(echo "$MANUAL" | tr -cd '0-9')
  [ -z "$MANUAL" ] && { unset TOKEN; exit 1; }
  WABAS="$MANUAL"
fi

ERR='
import json,sys
try: r=json.load(sys.stdin)
except Exception: print("    (respuesta no legible)"); sys.exit()
e=r.get("error")
if e: print("    Error:", e.get("message"), "| código", e.get("code"), "| sub", e.get("error_subcode"), "|", e.get("error_user_msg",""))
else:
    for k,v in r.items():
        if k!="id": print("    %s: %s" % (k, v))
'
q() { curl -s -G "$G/$1" --data-urlencode "fields=$2" --data-urlencode "access_token=$TOKEN"; }

echo
echo "== Quién es la llave =="
q me "id,name" | python3 -c "$ERR"

for W in $WABAS; do
  echo
  echo "== 2. Cuenta de WhatsApp $W =="
  q "$W" "id,name" | python3 -c "$ERR"
  echo "  -- Números de la cuenta --"
  LIST=$(q "$W/phone_numbers" "id,display_phone_number,verified_name")
  echo "$LIST" | python3 -c '
import json,sys
r=json.load(sys.stdin)
e=r.get("error")
if e: print("    Error:", e.get("message"), "| código", e.get("code"), "| sub", e.get("error_subcode"), "|", e.get("error_user_msg",""))
for p in r.get("data",[]): print("    Número:", p.get("display_phone_number"), "·", p.get("verified_name"), "· Phone number ID:", p.get("id"))
'
  PIDS=$(echo "$LIST" | python3 -c 'import json,sys; print(" ".join(p["id"] for p in json.load(sys.stdin).get("data",[])))' 2>/dev/null)
  for P in $PIDS; do
    echo "  -- Detalle del número $P --"
    for F in status platform_type is_on_biz_app code_verification_status quality_rating name_status; do
      printf '    [%s] ' "$F"; q "$P" "$F" | python3 -c "$ERR" | sed 's/^    //' | tr '\n' ' '; echo
    done
  done
done
unset TOKEN
echo
echo "Listo. Copia todo lo de arriba y pégalo en el chat (aquí no aparece la llave)."
