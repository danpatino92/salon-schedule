#!/bin/bash
# Crea la llave permanente de "agenda-recordatorios" por la API de Meta (sin la pantalla de "Generar token")
# y la guarda directo como secreto WHATSAPP_TOKEN en Firebase. La llave nunca se muestra ni se guarda en archivos.
# Uso:  bash scripts/token-por-api.sh
# Lee del portapapeles: 1) la clave secreta de la app, 2) el token de usuario del Explorador de la API Graph.

G="https://graph.facebook.com/v23.0"
SYSTEM_USER=61597203399834      # agenda-recordatorios
APP_ID=987115030865095          # Agenda Beauty by NB
PHONE_ID=926130357258642        # +1 908-324-8096
PROJECT=salon-schedule-fcff2

grab() { # $1 = descripción; lee del portapapeles y lo borra
  printf '\n%s\nCópialo y luego presiona Enter aquí... ' "$1" >&2
  read -rs _ </dev/tty; echo >&2
  local v; v=$(pbpaste 2>/dev/null | tr -d '[:space:]"'"'"); printf '' | pbcopy
  printf '  (recibido: %s caracteres)\n' "${#v}" >&2
  printf '%s' "$v"
}

# Acepta los dos datos en cualquier orden: el que empieza con EAA es el token; el de 32 caracteres es la clave secreta.
SECRET=""; USER_TOKEN=""
for i in 1 2 3 4; do
  if [ -z "$SECRET" ] && [ -z "$USER_TOKEN" ]; then MSG="Copia la CLAVE SECRETA de la app o el TOKEN del Explorador (cualquiera de los dos primero)."
  elif [ -z "$SECRET" ]; then MSG="Token recibido ✓. Ahora copia la CLAVE SECRETA de la app (Configuración → Básica → Clave secreta → Mostrar)."
  else MSG="Clave secreta recibida ✓. Ahora copia el TOKEN del Explorador de la API Graph (empieza con EAA)."; fi
  V=$(grab "$MSG")
  case "$V" in
    EAA*) USER_TOKEN="$V" ;;
    *) if [ ${#V} -eq 32 ]; then SECRET="$V"; else echo "  Eso no parece ni la clave secreta (32 caracteres) ni el token (empieza con EAA). Inténtalo otra vez." >&2; fi ;;
  esac
  [ -n "$SECRET" ] && [ -n "$USER_TOKEN" ] && break
done
[ -z "$SECRET" ] || [ -z "$USER_TOKEN" ] && { echo "  Faltó uno de los dos datos. Corre el script otra vez."; exit 1; }

PROOF=$(printf '%s' "$USER_TOKEN" | openssl dgst -sha256 -hmac "$SECRET" | sed 's/^.*= //')

ERRPY='
import json,sys
try: r=json.load(sys.stdin)
except Exception: print("respuesta no legible"); sys.exit()
e=r.get("error")
if e: print("ERROR:", e.get("message"), "| código", e.get("code"), "| sub", e.get("error_subcode"), "|", e.get("error_user_msg",""))
else: print(json.dumps(r, ensure_ascii=False)[:400])
'
echo
echo "== Revisando el token del Explorador =="
printf '  Usuario: '; curl -s -G "$G/me" --data-urlencode "fields=id,name" --data-urlencode "access_token=$USER_TOKEN" | python3 -c "$ERRPY"
printf '  Permisos concedidos: '; curl -s -G "$G/me/permissions" --data-urlencode "access_token=$USER_TOKEN" | python3 -c '
import json,sys
r=json.load(sys.stdin)
print(", ".join(p["permission"] for p in r.get("data",[]) if p.get("status")=="granted") or r)'
printf '  Usuario del sistema visible: '; curl -s -G "$G/$SYSTEM_USER" --data-urlencode "fields=id,name" --data-urlencode "appsecret_proof=$PROOF" --data-urlencode "access_token=$USER_TOKEN" | python3 -c "$ERRPY"

echo
echo "== Creando la llave de agenda-recordatorios =="
NEW=""
for V in "v23.0|business_app=$APP_ID|set_token_expires_in_60_days=false" "v23.0|business_app=$APP_ID|" "v21.0|business_app=$APP_ID|set_token_expires_in_60_days=false"; do
  VER=${V%%|*}; REST=${V#*|}; P1=${REST%%|*}; P2=${REST#*|}
  ARGS=(--data-urlencode "$P1" --data-urlencode "scope=whatsapp_business_messaging,whatsapp_business_management" --data-urlencode "appsecret_proof=$PROOF" --data-urlencode "access_token=$USER_TOKEN")
  [ -n "$P2" ] && ARGS+=(--data-urlencode "$P2")
  RESP=$(curl -s -X POST "https://graph.facebook.com/$VER/$SYSTEM_USER/access_tokens" "${ARGS[@]}")
  NEW=$(printf '%s' "$RESP" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("access_token",""))' 2>/dev/null)
  if [ -n "$NEW" ]; then echo "  Intento $VER ${P2:-(sin extra)}: OK"; break; fi
  printf '  Intento %s %s: ' "$VER" "${P2:-(sin extra)}"; printf '%s' "$RESP" | python3 -c "$ERRPY"
  sleep 2
done
if [ -z "$NEW" ]; then
  echo
  echo "Meta no deja crear la llave permanente por este camino."
  echo "Plan B: una llave TEMPORAL de 60 días, a nombre de la cuenta de Facebook del token del Explorador."
  echo "  - Sirve para que los recordatorios funcionen ya."
  echo "  - Hay que reemplazarla antes de 60 días (por la permanente cuando lleguen los SMS)."
  echo "  - Deja de servir si esa cuenta cambia la contraseña o pierde acceso al portafolio."
  printf '¿Crear la llave temporal de 60 días? Escribe s y Enter (o solo Enter para salir): '
  read -r ANS </dev/tty
  case "$ANS" in s|S|si|sí|SI) ;; *) unset USER_TOKEN PROOF ARGS SECRET; exit 1 ;; esac
  RESP=$(curl -s -G "$G/oauth/access_token" --data-urlencode "grant_type=fb_exchange_token" \
    --data-urlencode "client_id=$APP_ID" --data-urlencode "client_secret=$SECRET" --data-urlencode "fb_exchange_token=$USER_TOKEN")
  NEW=$(printf '%s' "$RESP" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("access_token",""))' 2>/dev/null)
  if [ -z "$NEW" ]; then printf '  Plan B: '; printf '%s' "$RESP" | python3 -c "$ERRPY"; unset USER_TOKEN PROOF ARGS SECRET; exit 1; fi
  DAYS=$(printf '%s' "$RESP" | python3 -c 'import json,sys; e=json.load(sys.stdin).get("expires_in"); print(round(e/86400) if e else "?")' 2>/dev/null)
  echo "  Llave temporal creada. Vence en unos $DAYS días (anota la fecha)."
fi
unset USER_TOKEN PROOF ARGS SECRET
echo "  Llave lista (${#NEW} caracteres)."

echo
echo "== Probando la llave con el número del salón =="
CHECK=$(curl -s -G "$G/$PHONE_ID" --data-urlencode "fields=display_phone_number,status" --data-urlencode "access_token=$NEW")
OK=$(printf '%s' "$CHECK" | python3 -c '
import json,sys
r=json.load(sys.stdin)
if "error" in r: print("ERR", r["error"].get("message"))
else: print("OK", r.get("display_phone_number"), r.get("status"))')
echo "  $OK"
case "$OK" in OK*) ;; *) echo "  La llave no puede ver el número. No la guardo."; unset NEW; exit 1 ;; esac

echo
echo "== Guardando la llave en Firebase (secreto WHATSAPP_TOKEN) =="
echo "  (Si pregunta si quieres volver a subir las funciones, responde n.)"
TMP=$(mktemp); chmod 600 "$TMP"; trap 'rm -f "$TMP"' EXIT
printf '%s' "$NEW" > "$TMP"; unset NEW
firebase functions:secrets:set WHATSAPP_TOKEN --data-file="$TMP" --project "$PROJECT"
STATUS=$?
rm -f "$TMP"
[ $STATUS -eq 0 ] && echo "Listo. Copia todo lo de arriba y pégalo en el chat (aquí no aparece ninguna llave)."
