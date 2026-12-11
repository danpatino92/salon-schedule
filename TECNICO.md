# Agenda Beauty by NB — Guía técnica de traspaso

**Para qué es esta guía:** saber exactamente cómo está construida la agenda, dónde vive cada pieza, qué servicios usa y qué hacer si dentro de unos meses hay que cambiar algo, arreglar algo o renovar una conexión.

**Estado al 11 de diciembre de 2026:**
- La agenda está publicada y funcionando.
- Los recordatorios por WhatsApp funcionan. El 11 de diciembre llegó el primer mensaje real.
- El diseño nuevo (semana, día y mes) está publicado.

> ⚠️ **Lo único con fecha de vencimiento:** la llave de WhatsApp (`WHATSAPP_TOKEN`) **vence alrededor del 8 de febrero de 2027**. Si no se cambia antes, **los recordatorios dejan de salir** (la agenda sigue funcionando). Ver la [sección 9](#9-la-llave-de-whatsapp-y-su-vencimiento).

> 🔒 **Este repositorio es público.** Aquí no hay contraseñas, PINs, llaves ni teléfonos personales, y nunca deben ponerse. Las llaves viven solo en Firebase (Secret Manager).

---

## Índice
1. [Resumen en una página](#1-resumen-en-una-página)
2. [Dónde vive cada cosa (hosting, cuentas y enlaces)](#2-dónde-vive-cada-cosa)
3. [Programas que necesitas en la Mac](#3-programas-que-necesitas-en-la-mac)
4. [Archivos del proyecto, uno por uno](#4-archivos-del-proyecto)
5. [La base de datos: qué se guarda y dónde](#5-la-base-de-datos)
6. [Quién puede ver y hacer qué (reglas de seguridad)](#6-quién-puede-ver-y-hacer-qué)
7. [Cómo funciona el inicio de sesión con PIN](#7-inicio-de-sesión-con-pin)
8. [Cómo funcionan los recordatorios por WhatsApp](#8-recordatorios-por-whatsapp)
9. [La llave de WhatsApp y su vencimiento](#9-la-llave-de-whatsapp-y-su-vencimiento)
10. [Meta / WhatsApp: cuentas, número y plantilla](#10-meta--whatsapp)
11. [La página (la app que usan en el teléfono)](#11-la-página)
12. [Cómo hacer un cambio de forma segura](#12-cómo-hacer-un-cambio)
13. [Pruebas automáticas](#13-pruebas-automáticas)
14. [Revisar si algo falla (diagnóstico)](#14-diagnóstico)
15. [Volver a una versión anterior](#15-volver-atrás)
16. [Costos](#16-costos)
17. [Calendario de mantenimiento](#17-calendario-de-mantenimiento)
18. [Cosas que NUNCA hay que hacer](#18-cosas-que-nunca-hay-que-hacer)
19. [Preguntas rápidas: "quiero cambiar X, ¿dónde?"](#19-quiero-cambiar-x)

---

## 1. Resumen en una página

```
 Teléfonos del equipo (app instalada desde el navegador)
        │  abre  https://salon-schedule-fcff2.web.app
        ▼
 ┌────────────────────────────── Google Firebase (proyecto salon-schedule-fcff2) ──────────────────────────────┐
 │                                                                                                              │
 │  Hosting ── sirve la página (salon-schedule/index.html)                                                       │
 │                                                                                                              │
 │  Cloud Functions (servidor, Node 22, us-central1)                                                            │
 │     • login          → recibe el PIN y devuelve una sesión                                                   │
 │     • setPin         → el manager crea o cambia el PIN de alguien                                            │
 │     • sendReminders  → cada 10 minutos busca citas y manda el WhatsApp ───────────┐                           │
 │                                                                                    │                          │
 │  Authentication ── guarda quién tiene sesión abierta (sin contraseñas)             │                          │
 │  Realtime Database ── citas, clientas, equipo, roles, estado de recordatorios     │                          │
 │  Secret Manager ── guarda la llave de WhatsApp (WHATSAPP_TOKEN)                    │                          │
 │  Cloud Scheduler ── el "reloj" que dispara sendReminders cada 10 min               │                          │
 └────────────────────────────────────────────────────────────────────────────────────┼──────────────────────────┘
                                                                                      ▼
                                              Meta WhatsApp Cloud API (graph.facebook.com)
                                                      │ plantilla "recordatorio_cita"
                                                      ▼
                                      WhatsApp de la clienta, enviado desde +1 908-324-8096
```

**En palabras:**
- La agenda es **una sola página web** (`index.html`) que se instala en el teléfono como app.
- Todo lo demás lo pone **Firebase** (de Google): la publicación de la página, la base de datos, las sesiones, el servidor y la llave guardada.
- Para WhatsApp se usa la **API oficial de Meta** (WhatsApp Cloud API) con el **mismo número del salón** que ya usa la app WhatsApp Business. A esto se le llama "coexistencia".
- El código está guardado en **GitHub**.

---

## 2. Dónde vive cada cosa

### 2.1 Enlaces principales

| Qué | Dónde |
|---|---|
| **La agenda (lo que usa el equipo)** | https://salon-schedule-fcff2.web.app (también responde en https://salon-schedule-fcff2.firebaseapp.com) |
| **Consola de Firebase** | https://console.firebase.google.com/project/salon-schedule-fcff2 |
| Base de datos (ver y editar datos) | https://console.firebase.google.com/project/salon-schedule-fcff2/database/salon-schedule-fcff2-default-rtdb/data |
| Funciones (servidor) | https://console.firebase.google.com/project/salon-schedule-fcff2/functions |
| Registros del servidor (logs) | https://console.cloud.google.com/logs/query?project=salon-schedule-fcff2 |
| Reloj de recordatorios (Cloud Scheduler) | https://console.cloud.google.com/cloudscheduler?project=salon-schedule-fcff2 |
| Llaves guardadas (Secret Manager) | https://console.cloud.google.com/security/secret-manager?project=salon-schedule-fcff2 |
| Historial de publicaciones de la página | https://console.firebase.google.com/project/salon-schedule-fcff2/hosting |
| Facturación de Google | https://console.cloud.google.com/billing |
| **Código (GitHub)** | https://github.com/danpatino92/salon-schedule (público) |
| Código en la Mac | `~/Desktop/salon-schedule-repo` |
| **Meta Business (portafolio "Nora")** | https://business.facebook.com |
| WhatsApp Manager (plantillas, número, pagos) | https://business.facebook.com/wa/manage/ |
| App de Meta para desarrolladores | https://developers.facebook.com/apps (app **"Agenda Beauty by NB"**) |
| Explorador de la API Graph (para renovar la llave) | https://developers.facebook.com/tools/explorer |

### 2.2 Cuentas y quién es dueño de qué

| Servicio | Cuenta | Notas |
|---|---|---|
| Google / Firebase | La cuenta de Google con la que se creó el proyecto (la misma con la que está hecho `firebase login` en la Mac de Daniela). | Plan **Blaze** (pago por uso) con alerta de presupuesto de **$5**. Blaze es obligatorio porque las funciones programadas y las llamadas a Meta no funcionan en el plan gratis. |
| GitHub | Usuario **danpatino92** | El repositorio es **público**. La Mac está conectada con `gh auth login`. |
| Meta Business | Portafolio **"Nora"** (ID 111730478126285), administrado desde el perfil de Facebook de Nora. | Ahí están la app, la cuenta de WhatsApp, el usuario del sistema y el método de pago de WhatsApp. |
| WhatsApp Business (app del teléfono) | Número del salón **+1 908-324-8096** | Sigue funcionando normal en el teléfono. La API lo usa a la vez (coexistencia). |

### 2.3 Datos técnicos fijos

| Dato | Valor |
|---|---|
| Proyecto de Firebase | `salon-schedule-fcff2` |
| Región del servidor | `us-central1` (Iowa, EE. UU.) |
| Base de datos | `https://salon-schedule-fcff2-default-rtdb.firebaseio.com` |
| Zona horaria de todo el sistema | `America/New_York` (cambia sola con el horario de verano) |
| Node.js del servidor | 22 |
| Librerías del servidor | `firebase-admin` 12.x, `firebase-functions` 6.x |
| Librería de la página | Firebase JS SDK 10.11.0 (se carga desde `gstatic.com`, no hay que instalar nada) |
| Versión de la API de Meta | `v23.0` (en `functions/index.js`, se puede cambiar en `functions/.env` con `WHATSAPP_GRAPH_VERSION`) |
| Punto de restauración | Etiqueta de git **`v1-funcional`**: la versión con todo funcionando antes del diseño nuevo. |

---

## 3. Programas que necesitas en la Mac

Ya están instalados en la Mac de Daniela. Si algún día se usa otra computadora:

| Programa | Para qué | Cómo instalarlo |
|---|---|---|
| **Homebrew** | Instalar lo demás | https://brew.sh |
| **Node.js 22** | Correr el servidor y las pruebas | `brew install node@22` |
| **Firebase CLI** (`firebase`) | Publicar, ver datos, guardar llaves | `npm install -g firebase-tools` y luego `firebase login` |
| **git** y **GitHub CLI** (`gh`) | Guardar el código en GitHub | `brew install git gh` y luego `gh auth login` |
| **Java 21** | Solo para los emuladores (pruebas locales) | `brew install openjdk@21`. Antes de usar emuladores: `export JAVA_HOME=/opt/homebrew/opt/openjdk@21` |
| **python3** y **curl** | Los usan los scripts de WhatsApp | Vienen con la Mac |

Después de copiar el proyecto en otra computadora, instala las dependencias:

```bash
cd ~/Desktop/salon-schedule-repo/functions && npm install
```

```bash
cd ~/Desktop/salon-schedule-repo/test && npm install
```

---

## 4. Archivos del proyecto

```
salon-schedule-repo/
├── salon-schedule/            ← LA PÁGINA (lo que Firebase Hosting publica)
│   ├── index.html             ← toda la app: diseño, pantallas y lógica (un solo archivo)
│   ├── manifest.json          ← nombre "Agenda", colores e íconos para instalarla como app
│   └── icon-180/192/512.png   ← íconos de la app
├── functions/                 ← EL SERVIDOR (Cloud Functions)
│   ├── index.js               ← las 3 funciones: login, setPin, sendReminders + envío a Meta
│   ├── pins.js                ← lógica de PIN: huella cifrada, PINs débiles, bloqueo por intentos
│   ├── reminders.js           ← qué citas tocan recordatorio, fechas en español, reglas anti-duplicado
│   ├── sender.js              ← el envío con todos los candados (anti-duplicado y límites)
│   ├── .env                   ← configuración no secreta (ID del número de WhatsApp)
│   ├── package.json           ← versión de Node y librerías
│   └── test/                  ← pruebas del servidor
├── test/rules.test.mjs        ← pruebas de las reglas de seguridad
├── database.rules.json        ← REGLAS: quién puede leer o escribir cada parte de la base de datos
├── firebase.json              ← qué carpeta se publica, caché, puertos de los emuladores
├── .firebaserc                ← proyecto por defecto: salon-schedule-fcff2
├── scripts/
│   ├── crear-manager.js       ← crear un manager con PIN desde la Terminal (emergencias)
│   ├── token-por-api.sh       ← renovar la llave de WhatsApp (ver sección 9)
│   └── revisar-whatsapp.sh    ← diagnóstico de solo lectura de la conexión con Meta
├── GUIA.md                    ← guía de instalación paso a paso y uso diario
└── TECNICO.md                 ← esta guía
```

**Archivos que existen solo en la Mac y NO van a GitHub** (están en `.gitignore`):
- `functions/.secret.local`: llave falsa para los emuladores.
- `node_modules/`: librerías descargadas.
- `.firebase/`: caché de Firebase.
- Archivos `*.log`.

---

## 5. La base de datos

Es una **Firebase Realtime Database**: un solo árbol JSON. La página escucha los cambios en vivo, así que cuando el manager agenda algo, el teléfono de la trabajadora lo ve al instante.

```
/
├── roles/{uid}              quién es quién
│     manager:  { role: "manager", name: "Nora", pinSetAt }
│     staff:    { role: "staff", staffId: "<igual al uid>", pinSetAt }
├── staff/{staffId}          el equipo
│     { name, role (ej. "Nail Technician"), color, active, order }
├── agenda/{staffId}/{citaId}   las citas, separadas por trabajadora
│     { date: "2026-12-15", start: "14:30", dur: 60 (minutos), service,
│       client (solo el nombre), createdBy, createdByRole, createdAt, updatedAt }
├── clients/{citaId}         datos privados de la clienta de cada cita (mismo ID que la cita)
│     { name, phone: "+19085550101", consent: true/false, staffId, createdBy, createdAt }
├── reminders/{citaId}       qué pasó con el recordatorio de esa cita
│     { status: "sent" | "sending" | "error" | "skipped", at, messageId | error | reason }
├── reminderGuard/{teléfono} candado anti-duplicado por número (solo el servidor escribe)
│     { last: hora del último envío, days: { "2026-12-15": hora } }
├── reminderCount/{día}      cuántos recordatorios salieron ese día (límite 40)
├── pinIndex/{huella}        { uid }   ← de qué persona es cada PIN (solo el servidor)
├── pinOwner/{uid}           huella del PIN actual de esa persona (solo el servidor)
└── loginFails/{conexión}    intentos fallidos de PIN (solo el servidor)
```

**Decisiones importantes del diseño de datos:**
- **El teléfono de la clienta está separado de la cita** (`clients/` aparte de `agenda/`). Así la trabajadora ve la cita y el nombre, pero no el teléfono. La excepción es una cita que ella misma agendó.
- **Las citas se guardan con fecha y hora "de pared" del salón** (`"2026-12-15"` + `"14:30"`), no en UTC. El servidor las convierte a la hora real de Nueva York teniendo en cuenta el horario de verano.
- **Los PINs nunca se guardan.** Solo se guarda una huella cifrada (scrypt), y esa huella sirve para buscar a quién pertenece el PIN.
- Si `reminders/{citaId}` existe, esa cita **nunca** vuelve a recibir recordatorio, aunque se edite.

**Ver o descargar los datos desde la Terminal** (solo lectura):

```bash
firebase database:get /agenda --project salon-schedule-fcff2
```

```bash
firebase database:get /reminders --project salon-schedule-fcff2
```

**Copia de seguridad completa** (guárdala en un lugar privado, porque tiene teléfonos de clientas):

```bash
firebase database:get / --project salon-schedule-fcff2 > ~/Desktop/respaldo-agenda-$(date +%F).json
```

---

## 6. Quién puede ver y hacer qué

Las reglas están en `database.rules.json`. **Lo que protege los datos es el servidor de Firebase, no la página:** aunque alguien modificara la página, la base de datos rechaza lo que las reglas no permiten.

| | Manager (Nora) | Trabajadora |
|---|---|---|
| Ver citas | Todas | Solo las suyas |
| Ver teléfono de la clienta | Todos | Solo de citas que ella misma creó |
| Crear cita | Para cualquiera | Solo en su propia agenda |
| Editar o cancelar cita | ✅ | ❌ |
| Ver equipo, roles y estado de los recordatorios | ✅ | ❌ |
| Crear o cambiar PINs | ✅ (por la función `setPin`) | ❌ |
| Ver PINs | ❌ Nadie, ni el manager | ❌ |
| Escribir candados o contadores de recordatorios | ❌ Solo el servidor | ❌ |

**Además, en la página** (esto es solo visual, la seguridad real son las reglas de arriba):
- La trabajadora solo ve la pestaña **Calendario**.
- Nora ve **Calendario, Clientes, Mensajes y Más**.

**Publicar las reglas después de cambiarlas:**

```bash
cd ~/Desktop/salon-schedule-repo && firebase deploy --only database --project salon-schedule-fcff2
```

Corre siempre las pruebas de reglas antes de publicarlas (ver la [sección 13](#13-pruebas-automáticas)).

---

## 7. Inicio de sesión con PIN

**Flujo paso a paso:**
1. La persona escribe un PIN de 6 dígitos en la página.
2. La página llama a la función **`login`** (`functions/index.js`).
3. El servidor revisa si esa conexión está bloqueada. Hay dos barreras:
   - **5 PINs incorrectos** desde una misma conexión la bloquean **15 minutos**.
   - **100 intentos fallidos** en todo el salón en 15 minutos pausan todos los inicios de sesión nuevos. Quien ya está dentro no se ve afectado.
4. El servidor calcula la huella del PIN y la busca en `pinIndex/`.
5. Si la encuentra y esa persona tiene rol en `roles/`, el servidor crea una sesión de Firebase (*custom token*) y se la devuelve a la página.
6. La página inicia sesión con ese token. Desde ese momento las reglas saben quién es (`auth.uid`).

**Cambiar un PIN (función `setPin`):**
- Solo la puede usar un manager.
- El manager escoge el PIN, o lo deja vacío y el sistema crea uno al azar.
- Se rechazan PINs débiles como `111111`, `123456` o `654321`.
- Dos personas no pueden tener el mismo PIN, porque el PIN es lo que identifica a cada una.
- El PIN viejo deja de funcionar de inmediato, y las sesiones abiertas con el PIN viejo se cierran en menos de una hora.

**La cuenta del servidor:**
- Las funciones de PIN corren con la cuenta de servicio `firebase-adminsdk-fbsvc@salon-schedule-fcff2.iam.gserviceaccount.com`.
- Esa cuenta necesita el permiso **"Service Account Token Creator"** para poder crear sesiones. Ya lo tiene. Si algún día `login` falla con un error de permisos (`iam.serviceAccounts.signBlob`), es eso: revisa el paso **A3** de `GUIA.md`.

**Emergencia: ningún manager puede entrar.** Corre esto en la Terminal. El PIN se escribe sin que se vea en pantalla.

```bash
cd ~/Desktop/salon-schedule-repo && node scripts/crear-manager.js "Nora"
```

---

## 8. Recordatorios por WhatsApp

### 8.1 Cuándo sale un recordatorio

La función **`sendReminders`** corre **cada 10 minutos**, las 24 horas, con la hora de Nueva York. En cada vuelta:

1. Lee `agenda`, `clients`, `staff` y `reminders`.
2. Elige las citas que cumplen **todo** esto (`findDue` en `functions/reminders.js`):
   - la clienta **aceptó** recordatorios (`consent: true`) y tiene teléfono;
   - la cita **no** tiene nada en `reminders/` (nunca se le mandó ni se intentó);
   - la cita es en **menos de 24 horas y más de 60 minutos**.
3. Manda cada una con todos los candados de la sección 8.3.

**En la práctica:**
- Una cita agendada con días de anticipación recibe el mensaje **unas 24 horas antes**, dentro de una ventana de 10 minutos.
- Una cita agendada para dentro de 3 horas lo recibe en los siguientes 10 minutos.
- Una cita para dentro de 45 minutos **no** recibe recordatorio, porque ya es tarde para que sirva.

Para cambiar estas reglas:
- `LEAD_HOURS = 24` y `MIN_LEAD_MINUTES = 60` están en `functions/reminders.js`.
- La frecuencia (`'every 10 minutes'`) está en `functions/index.js`.

### 8.2 El mensaje

El servidor llama a la API de Meta:

```
POST https://graph.facebook.com/v23.0/926130357258642/messages
Authorization: Bearer <WHATSAPP_TOKEN>
{ messaging_product: "whatsapp", to: "<teléfono sin +>", type: "template",
  template: { name: "recordatorio_cita", language: { code: "es" }, components: [ body con 5 variables ] } }
```

Las 5 variables van **en este orden exacto**, que tiene que coincidir con la plantilla aprobada en Meta:

| Variable | Qué lleva | Ejemplo |
|---|---|---|
| `{{1}}` | Nombre de la clienta | María |
| `{{2}}` | Servicio | Manicure |
| `{{3}}` | Quién atiende | Nayla |
| `{{4}}` | Fecha en español | martes 15 de diciembre |
| `{{5}}` | Hora | 2:30 PM |

Texto de la plantilla:

> Hola {{1}}, te recordamos tu cita de {{2}} con {{3}} el {{4}} a las {{5}} en Beauty by NB, 550 North Avenue, Union, NJ 07083. Si necesitas cambiarla, respóndenos por aquí.

**Las respuestas de las clientas** llegan a la app de WhatsApp Business del teléfono del salón, como cualquier chat. El servidor no lee respuestas.

### 8.3 Candados contra mensajes repetidos (`functions/sender.js`)

Se pusieron porque mandar mensajes repetidos a una clienta sería un error grave. Cada recordatorio pasa por **todos** estos controles, en este orden:

| # | Candado | Qué evita |
|---|---|---|
| 1 | **Límite por vuelta: 10 mensajes** (`MAX_PER_RUN`) | Si algo sale mal, se frena en 10. Las demás citas esperan a la siguiente vuelta. |
| 2 | **Reserva de la cita** en `reminders/{citaId}` con una transacción. Si ya existe, no se envía. | Que dos vueltas al mismo tiempo manden la misma cita. |
| 3 | **Candado por teléfono** en `reminderGuard/{teléfono}`: máximo **1 recordatorio por teléfono por día de cita** y nunca 2 mensajes al mismo número con menos de **6 horas** de diferencia (`MIN_GAP_HOURS`). | Duplicados si la cita se edita, se borra y se vuelve a crear, o si se agendó dos veces. Queda como `skipped / duplicate-phone`. |
| 4 | **Límite diario: 40 mensajes** en todo el salón (`MAX_PER_DAY`, contador en `reminderCount/{día}`). | Una inundación por un error. Queda como `skipped / daily-limit` y se detiene hasta el día siguiente. |
| 5 | **Sin reintentos.** Si Meta da error, queda como `error` y **nunca** se vuelve a intentar. La función también tiene `retryCount: 0`. | Que un fallo a medias termine en mensajes repetidos. |

> Si el salón llega a tener **más de 40 citas con recordatorio en un día**, sube `MAX_PER_DAY` en `functions/reminders.js` y vuelve a publicar el servidor.

**Estados que se ven en la pestaña Mensajes (solo Nora):**

| Estado | Significa |
|---|---|
| Enviado | Meta lo aceptó (`status: sent`, con `messageId`). |
| Programado | Saldrá solo cuando falten 24 horas. |
| Sale en minutos | Ya está dentro de la ventana; sale en la siguiente vuelta. |
| Error | Meta lo rechazó. El motivo se ve en la cita. No se reintenta. |
| Sin permiso | La clienta no aceptó recordatorios. |
| No enviado | La cita se agendó con menos de 1 hora, o se saltó por un candado. |

Además, la pestaña **Más** avisa:
- si hubo recordatorios con error en los últimos 7 días;
- cuando faltan 21 días o menos para que venza la llave. La fecha está en `index.html` como `WA_KEY_EXPIRES='2027-02-08'`. **Actualízala cada vez que cambies la llave.**

### 8.4 Configuración del envío

| Dónde | Variable | Valor actual |
|---|---|---|
| `functions/.env` | `WHATSAPP_PHONE_NUMBER_ID` | `926130357258642` (el número del salón en la API) |
| `functions/.env` | `WHATSAPP_MESSAGING_ACCOUNT_ID` | `857360713846002` (solo de referencia) |
| por defecto en el código | `WHATSAPP_TEMPLATE` | `recordatorio_cita` |
| por defecto en el código | `WHATSAPP_TEMPLATE_LANG` | `es` |
| por defecto en el código | `WHATSAPP_GRAPH_VERSION` | `v23.0` |
| **Secret Manager** | `WHATSAPP_TOKEN` | La llave. **Nunca** en archivos. Versión activa: 4. |

> Si `WHATSAPP_PHONE_NUMBER_ID` no es un número, la función no hace nada. Lo hace a propósito, para que ninguna cita quede marcada como fallida mientras WhatsApp no está configurado.

---

## 9. La llave de WhatsApp y su vencimiento

### 9.1 Qué es y por qué vence

- El servidor necesita una **llave** (*access token*) para que Meta lo deje mandar mensajes desde el número del salón.
- Lo ideal es una **llave permanente de "usuario del sistema"**: la del usuario del sistema **`agenda-recordatorios`** (ID 61597203399834) en el portafolio "Nora". **Esa llave nunca vence.**
- **No se pudo crear** porque el botón "Generar token" de Meta pide verificar con un **código por SMS que nunca llegó** (se reenvió unas 10 veces). La API de Meta tampoco permite crearla por otro camino: responde *"Unsupported request - method type: post"*.
- **Solución temporal usada el 10 de diciembre de 2026:** una **llave de usuario de larga duración (60 días)** a nombre de la cuenta de Facebook de **Nora**. Se creó con `scripts/token-por-api.sh` y se guardó en Firebase como `WHATSAPP_TOKEN` (versión 4).
- **Vence alrededor del 8 de febrero de 2027.** También deja de servir antes si:
  - Nora **cambia la contraseña** de Facebook;
  - Nora **cierra todas sus sesiones**;
  - Nora pierde acceso al portafolio.

**Qué pasa si vence:** la agenda sigue funcionando normal, pero cada recordatorio queda como **Error** (algo como *"Error validating access token: Session has expired"*) y **no se reintenta**. Las clientas de esos días no reciben su mensaje.

### 9.2 Cuándo hacerlo

**Entre el 15 y el 31 de enero de 2027**, para tener margen. La pestaña **Más** empieza a avisar el 18 de enero.

### 9.3 Opción A (la mejor): llave permanente

Úsala si el SMS de Meta ya llega. Para que llegue, prueba:
- desbloquear mensajes de códigos cortos en el teléfono (Meta usa el **32665**);
- o cambiar el teléfono de la cuenta de Facebook de Nora a otro número.

1. Entra a https://business.facebook.com → **Configuración (⚙️)** → **Usuarios** → **Usuarios del sistema** → **agenda-recordatorios**.
2. Revisa en **Activos asignados** que tenga **control total** sobre:
   - la app **Agenda Beauty by NB**;
   - la cuenta de WhatsApp **Beauty by NB** (la de mensajería, ID **857360713846002**).
3. Toca **Generar token**:
   - elige la app **Agenda Beauty by NB**;
   - en vencimiento elige **Nunca**;
   - marca `whatsapp_business_messaging` y `whatsapp_business_management`.
4. **Copia** la llave. No la pegues en ningún chat ni archivo.
5. En la Terminal, guárdala. Te pide pegarla; pégala y presiona Enter. Si pregunta si quieres volver a subir las funciones, responde **n**.

   ```bash
   cd ~/Desktop/salon-schedule-repo && firebase functions:secrets:set WHATSAPP_TOKEN --project salon-schedule-fcff2
   ```

6. Publica la función para que use la llave nueva:

   ```bash
   cd ~/Desktop/salon-schedule-repo && firebase deploy --only functions:sendReminders --project salon-schedule-fcff2
   ```

7. Con la llave permanente, la fecha de vencimiento ya no aplica. En `salon-schedule/index.html` cambia `WA_KEY_EXPIRES='2027-02-08'` por `WA_KEY_EXPIRES=''` para quitar el aviso, y publica la página (sección 12).
8. Haz una prueba (sección 9.5).

### 9.4 Opción B (la que se usó): renovar otros 60 días con el script

Necesitas dos datos y la Terminal:

1. **La clave secreta de la app** (32 caracteres):
   - Entra a https://developers.facebook.com/apps → **Agenda Beauty by NB** → **Configuración de la app** → **Básica** → **Clave secreta de la app** → **Mostrar**.
   - ⚠️ La clave secreta se mostró una vez en un chat el 10 de diciembre. Si todavía no se ha **restablecido**, hazlo primero desde esa misma pantalla, con el botón **Restablecer**.
2. **Un token del Explorador** (empieza con `EAA`):
   - Entra a https://developers.facebook.com/tools/explorer.
   - Arriba a la derecha elige la app **Agenda Beauty by NB**.
   - En **Usuario o página** elige **Token de usuario**.
   - En **Permisos** agrega `whatsapp_business_messaging`, `whatsapp_business_management` y `business_management`.
   - Toca **Generate Access Token** con el perfil de **Nora** y acepta.
3. Corre el script:

   ```bash
   cd ~/Desktop/salon-schedule-repo && bash scripts/token-por-api.sh
   ```

   - Te pide copiar los dos datos **al portapapeles, uno a la vez**, en cualquier orden. No se escriben ni se muestran en pantalla.
   - El script revisa el token y primero intenta crear la llave permanente. Hoy Meta no lo permite, así que ofrece el **Plan B**: escribe **s**.
   - Crea la llave de 60 días, **prueba que pueda ver el número del salón** y la guarda en Firebase como una versión nueva de `WHATSAPP_TOKEN`. Si te pregunta por volver a subir funciones, responde **n**.
   - Al final dice cuántos días dura. **Anota la nueva fecha.**
4. Publica la función:

   ```bash
   cd ~/Desktop/salon-schedule-repo && firebase deploy --only functions:sendReminders --project salon-schedule-fcff2
   ```

5. Actualiza la fecha `WA_KEY_EXPIRES` en `salon-schedule/index.html` (por ejemplo, de `'2027-02-08'` a la nueva fecha) y publica la página (sección 12).
6. Actualiza la fecha en la sección 17 de esta guía y en la Parte E de `GUIA.md`.
7. Haz una prueba (sección 9.5).

### 9.5 Probar después de cambiar la llave

1. Agenda una cita de prueba **para dentro de 2 o 3 horas**. Pon **tu propio teléfono** como clienta y marca la casilla de recordatorio.
2. En menos de 10 minutos debe llegar el WhatsApp. En la pestaña **Mensajes** debe verse como **Enviado**.
3. Si sale **Error**, toca la cita para ver el motivo y revisa la [sección 14](#14-diagnóstico).
4. Cancela la cita de prueba.

> Nota: tu teléfono ya recibió un recordatorio de prueba. El candado por teléfono no deja mandar dos el mismo día de cita ni dos con menos de 6 horas de diferencia. Para la prueba usa un día distinto, o el teléfono de otra persona que esté de acuerdo.

### 9.6 Limpieza opcional de llaves viejas

Secret Manager guarda las versiones anteriores de la llave (1, 2 y 3), que ya no sirven. Se pueden desactivar desde https://console.cloud.google.com/security/secret-manager?project=salon-schedule-fcff2 → `WHATSAPP_TOKEN` → cada versión vieja → **Desactivar**. Así se evita pagar por versiones guardadas (son centavos). **No toques la versión más nueva.**

---

## 10. Meta / WhatsApp

### 10.1 Cómo está armado en Meta

| Pieza | Nombre / ID | Para qué |
|---|---|---|
| Portafolio de negocio | **Nora** — 111730478126285 | Contiene todo lo de abajo. |
| App de desarrollador | **Agenda Beauty by NB** — 987115030865095 | La "puerta" por la que el servidor habla con WhatsApp. Tiene el caso de uso de WhatsApp con los permisos `whatsapp_business_messaging`, `whatsapp_business_management` y `business_management`. |
| Cuenta de WhatsApp (mensajería) | **Beauty by NB** — **857360713846002** | **Esta es la que se usa.** |
| Cuenta de WhatsApp (gestión) | 1148202274472807 | En noviembre de 2026 Meta separó las cuentas en dos. Con este ID la API da error 100/2388339. **No usar.** |
| Número | **+1 908-324-8096** — Phone number ID **926130357258642** | Modo `CLOUD_API` con `is_on_biz_app: true` (coexistencia: funciona en la API y en la app del teléfono a la vez). |
| Plantilla | **`recordatorio_cita`** — español (`es`), categoría **Utilidad**, ID 1107459495657770 | El mensaje del recordatorio. Estado: "Activa". |
| Usuario del sistema | **agenda-recordatorios** — 61597203399834 | Para la llave permanente (pendiente, sección 9.3). |
| Método de pago | Tarjeta Visa en WhatsApp Manager, en USD | Meta cobra cada mensaje de plantilla. |

### 10.2 Sobre la coexistencia

- El número del salón **sigue funcionando en la app WhatsApp Business del teléfono**. Los chats con las clientas siguen ahí, y las respuestas a los recordatorios llegan ahí.
- **Nunca registres, migres ni verifiques el número en la API** (botones como "Registrar", "Migrar número" o "Verificar"). **Desconectaría la app del teléfono.**
- Meta pide que el teléfono con WhatsApp Business **abra la app al menos una vez cada 14 días** para mantener la coexistencia activa. En un salón que lo usa a diario esto pasa solo.

### 10.3 Si hay que cambiar el texto del mensaje

1. En WhatsApp Manager → **Plantillas**, crea una plantilla **nueva**, por ejemplo `recordatorio_cita_v2`. Las aprobadas no conviene editarlas. Ponla en español, categoría **Utilidad**, con variables numéricas.
2. Si cambias **el orden o la cantidad** de variables, cambia también la lista `params` en `findDue` (`functions/reminders.js`) y las pruebas.
3. Cuando Meta la apruebe, agrega en `functions/.env`:

   ```
   WHATSAPP_TEMPLATE=recordatorio_cita_v2
   ```

4. Publica el servidor:

   ```bash
   cd ~/Desktop/salon-schedule-repo && firebase deploy --only functions --project salon-schedule-fcff2
   ```

5. Prueba como en la sección 9.5.

### 10.4 Si Meta saca una versión nueva de la API

- Meta retira cada versión de la Graph API unos 2 años después de lanzarla. `v23.0` es de 2025, así que se va a retirar alrededor de 2027.
- Meta avisa por correo y en la app de desarrollador. Cuando pase, agrega en `functions/.env` por ejemplo `WHATSAPP_GRAPH_VERSION=v25.0` y publica el servidor.
- La llamada que usamos (`/messages` con plantilla) casi nunca cambia.

### 10.5 Diagnóstico de la conexión con Meta (solo lectura)

1. Copia una llave válida al portapapeles.
2. Corre:

   ```bash
   cd ~/Desktop/salon-schedule-repo && bash scripts/revisar-whatsapp.sh 857360713846002
   ```

El script muestra:
- si la llave es válida y cuándo vence;
- qué cuentas ve;
- el estado del número (`CLOUD_API`, coexistencia, calidad).

No envía ni cambia nada, y borra el portapapeles al terminar.

---

## 11. La página

`salon-schedule/index.html` es **un solo archivo** con todo: estilos (CSS), pantallas (HTML generado) y lógica (JavaScript, módulo ES). **No necesita compilarse.** Lo que está en el archivo es exactamente lo que se publica.

### 11.1 Cómo está organizado el archivo

| Parte | Qué hay |
|---|---|
| `<style>` al principio | Todos los estilos. **Colores de la marca:** `#1E1612` (café oscuro, texto y botones), `#F2E8D5` (crema), `#F8F5F0` (fondo), `#C07845` (acento cobre), `#B85C5C` (rojo, línea de "ahora" y errores), `#EBE6DF` (líneas). |
| `FIREBASE_CONFIG` | Conexión al proyecto. La `apiKey` de Firebase **no es secreta**: es pública por diseño, y lo que protege los datos son las reglas. |
| `?emu=1` | Si la dirección termina en `?emu=1`, la página usa los **emuladores locales** en vez de los datos reales (para pruebas). |
| `state` | Lo que la página tiene en memoria: sesión, rol, equipo, citas, clientas, recordatorios, vista (`week`, `day` o `month`), pestaña, zoom, búsqueda. |
| `A.*` | Las acciones de los botones, por ejemplo `A.view('day')`, `A.today()`, `A.newBooking()`, `A.submitForm()`, `A.tab('msg')`, `A.client(tel)`, `A.zoomBy(1.25)`. |
| `L.*` | El teclado del PIN. |
| `render()` | Dibuja la pantalla completa según `state`. Se llama cada vez que algo cambia. |
| `calendarPage`, `timeline`, `monthView` | El calendario: semana, día y mes. |
| `clientsPage`, `messagesPage`, `morePage` | Las pestañas de Nora. |
| `reminderInfo` | Calcula qué estado mostrar en Mensajes. **Copia las reglas del servidor** (24 h, 60 min, consentimiento). Si cambias esas reglas en `functions/reminders.js`, cámbialas también aquí. |
| `WA_KEY_EXPIRES` | Fecha de vencimiento de la llave de WhatsApp, para el aviso en Más. |
| `attachGestures` | Zoom con dos dedos, zoom con trackpad y deslizar entre semanas o meses. |

### 11.2 Qué ve cada quien

- **Trabajadora:**
  - solo la pestaña **Calendario**, con vistas Día, Semana y Mes;
  - **solo sus citas**;
  - puede **agendar** en su propia agenda;
  - al tocar una cita ve los detalles, pero **no puede editar ni cancelar**.
- **Nora (manager):**
  - **Calendario**: todas las trabajadoras, con filtros por persona y una columna por trabajadora en la vista Día;
  - **Clientes**: buscador, llamar, WhatsApp, agendar;
  - **Mensajes**: estado de cada recordatorio;
  - **Más**: Equipo y PINs, resumen de la semana, avisos y Salir.
  - Al agendar con **+** escoge quién atiende.

### 11.3 Instalación en los teléfonos

- En **iPhone**: abrir la dirección en **Safari** → **Compartir** → **Agregar a inicio**.
- En **Android**: abrirla en **Chrome** → menú → **Instalar app**.

`manifest.json` le da el nombre "Agenda", los colores y el ícono.

La página **no** se guarda en caché (`firebase.json` pone `Cache-Control: no-cache`). Así, al publicar un cambio, los teléfonos lo ven al cerrar y volver a abrir la app.

---

## 12. Cómo hacer un cambio

**Regla de oro:** primero prueba en local con datos de prueba, después publica, y al final guarda en GitHub.

### 12.1 Probar en local (emuladores, sin tocar datos reales ni mandar WhatsApp)

```bash
cd ~/Desktop/salon-schedule-repo && export JAVA_HOME=/opt/homebrew/opt/openjdk@21 PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH && firebase emulators:start --only auth,database,functions,hosting --project salon-schedule-fcff2
```

- Abre http://127.0.0.1:5050/?emu=1.
- La base de datos local empieza **vacía**. Pídele a Claude que siembre datos de prueba: un manager, trabajadoras y citas con PINs de prueba. **No uses** `crear-manager.js` para esto: ese script escribe en la base de datos **real**.
- En local, los recordatorios usan una llave falsa (`functions/.secret.local`), así que **no sale ningún WhatsApp real**.
- Para cerrar los emuladores: `Ctrl + C`.

### 12.2 Publicar

Publica solo la parte que cambiaste:

| Cambiaste | Comando |
|---|---|
| La página (`salon-schedule/`) | `firebase deploy --only hosting --project salon-schedule-fcff2` |
| Reglas (`database.rules.json`) | `firebase deploy --only database --project salon-schedule-fcff2` |
| El servidor (`functions/`) | `firebase deploy --only functions --project salon-schedule-fcff2` |
| Solo los recordatorios | `firebase deploy --only functions:sendReminders --project salon-schedule-fcff2` |

Todos se corren dentro de `~/Desktop/salon-schedule-repo`.

> Publicar el servidor no borra datos ni manda mensajes repetidos: los candados viven en la base de datos, no en el código.

### 12.3 Guardar en GitHub

```bash
cd ~/Desktop/salon-schedule-repo && git checkout -b nombre-del-cambio && git add -A && git commit -m "Qué cambió" && git push -u origin nombre-del-cambio
```

Cuando esté probado, únelo a `main`:

```bash
cd ~/Desktop/salon-schedule-repo && git checkout main && git merge nombre-del-cambio && git push origin main
```

Antes de cada `git add`, revisa con `git status` que **no** vayan llaves, respaldos de la base de datos ni teléfonos reales. El repositorio es público.

---

## 13. Pruebas automáticas

| Prueba | Comando | Resultado esperado |
|---|---|---|
| Servidor: PIN y recordatorios (lógica) | `cd ~/Desktop/salon-schedule-repo/functions && npm test` | 15 aprobadas, 0 fallidas |
| Reglas de seguridad (necesita Java) | `cd ~/Desktop/salon-schedule-repo/test && npm test` | 12 aprobadas |
| Candados anti-duplicado contra una base de datos de prueba (necesita Java) | `cd ~/Desktop/salon-schedule-repo && firebase emulators:exec --only database --project demo-test "node functions/test/sender.emu.js"` | 6 verificaciones OK |

**Qué cubren:**
- Nadie ve la agenda de otra persona.
- Las trabajadoras no pueden editar ni cancelar, y nadie puede darse permisos ni leer PINs.
- PINs débiles y bloqueo por intentos.
- Cálculo de fechas con horario de verano y la ventana de 1 a 24 horas.
- Mismo teléfono el mismo día: 1 solo mensaje.
- Dos vueltas al mismo tiempo: 1 solo mensaje.
- Cita editada o re-creada: 1 solo mensaje.
- Límite de 10 por vuelta y de 40 por día.
- Un fallo no se reintenta.

**Corre las tres antes de publicar cualquier cambio del servidor o de las reglas.**

---

## 14. Diagnóstico

### 14.1 Ver los registros del servidor

```bash
cd ~/Desktop/salon-schedule-repo && firebase functions:log --only sendReminders --project salon-schedule-fcff2
```

En cada vuelta (cada 10 minutos) aparece `Reminders due: N`. Si no aparece nada en la última media hora, el reloj no está corriendo.

### 14.2 Tabla de problemas comunes

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| Todos los recordatorios salen con **Error** y dicen *"Session has expired"*, *"Error validating access token"* o *"Invalid OAuth access token"* | **La llave venció** o Nora cambió su contraseña de Facebook | Sección 9 |
| Error *"(#132001) Template name does not exist in the translation"* | La plantilla se borró, o cambió de nombre o de idioma | Revisa en WhatsApp Manager que `recordatorio_cita` esté activa en `es` |
| Error *"Template not approved"* o *"paused"* | Meta pausó la plantilla por mala calidad (muchas clientas la bloquearon) | Revisa en WhatsApp Manager → Plantillas; corrige el texto o crea una nueva (10.3) |
| Error de pago o *"(#131042) Business eligibility payment issue"* | La tarjeta en WhatsApp Manager venció o fue rechazada | WhatsApp Manager → **Configuración de pagos** |
| Error *"(#131030) Recipient phone number not in allowed list"* | El número quedó en modo de prueba | Revisa el estado del número con `revisar-whatsapp.sh` |
| Error *"(#100) ... 2388339"* | Se usó el ID de la cuenta de gestión en vez del de mensajería | Usa 857360713846002 |
| La cita no recibió recordatorio y sale **No enviado** | Se agendó con menos de 1 hora, o se saltó por un candado (mismo teléfono el mismo día, o el límite de 40) | Normal, por diseño. En la base de datos, `reminders/{citaId}/reason` dice cuál fue |
| Ninguna cita recibe recordatorio y no hay errores | La clienta no tiene la casilla marcada, o la función no corre | Revisa `consent` en la cita y los registros (14.1) |
| Nadie puede entrar con su PIN | Bloqueo por demasiados intentos (espera 15 min), o problema de permisos del servidor | Registros de `login`: `firebase functions:log --only login --project salon-schedule-fcff2` |
| "Sin permiso para leer…" en la página | La persona fue desactivada o su rol no existe | Nora: **Más → Equipo y PINs** |
| Un cambio publicado no se ve en el teléfono | La app quedó abierta con la versión vieja | Cerrar la app por completo y volver a abrirla |
| La app de WhatsApp Business del teléfono dejó de recibir mensajes | Alguien registró o migró el número en la API | **No intentar arreglarlo solo.** Contactar al soporte de Meta Business |

### 14.3 Ver el estado de un recordatorio concreto

1. En la consola de la base de datos (sección 2.1), entra a `agenda` → trabajadora → la cita, y copia su ID.
2. Busca ese ID en `reminders/`.

---

## 15. Volver atrás

| Qué | Cómo |
|---|---|
| **La página** (si un cambio de diseño salió mal) | Consola de Firebase → **Hosting** → **Historial de versiones** → en la versión buena, menú **⋮** → **Restaurar**. Toma segundos y no toca datos. |
| **El código** completo a la versión con todo funcionando antes del diseño nuevo | `git checkout v1-funcional`, luego publica lo que corresponda (12.2) y vuelve con `git checkout main`. |
| Un cambio concreto en GitHub | `git log --oneline` para ver la lista y `git revert <id>` para deshacer ese cambio. |
| **Datos borrados por error** | Realtime Database no guarda versiones. Solo se recupera desde un respaldo hecho con `firebase database:get /` (sección 5). **Haz un respaldo una vez al mes.** |

---

## 16. Costos

| Servicio | Costo esperado para este salón |
|---|---|
| Firebase Hosting, Database, Authentication | Gratis (muy por debajo de los límites gratuitos del plan Blaze) |
| Cloud Functions + Cloud Scheduler | Prácticamente gratis. Unas 4,300 ejecuciones al mes, frente a 2 millones gratis. Scheduler da 3 tareas gratis y se usa 1. |
| Secret Manager | Centavos al mes |
| **WhatsApp (Meta)** | **Se cobra por cada mensaje de plantilla de Utilidad que se entrega**, a la tarjeta de WhatsApp Manager. Para EE. UU. es una fracción de centavo a pocos centavos por mensaje; Meta cambia las tarifas. Revisa en WhatsApp Manager → **Información** / **Facturación**. |

- Hay una **alerta de presupuesto de $5** en Google Cloud que avisa por correo.
- Si llega una alerta, revisa https://console.cloud.google.com/billing.

---

## 17. Calendario de mantenimiento

| Cuándo | Qué | Sección |
|---|---|---|
| **15–31 de enero de 2027** | **Renovar la llave de WhatsApp** (vence ~8 de febrero de 2027) | 9 |
| Cada mes | Respaldo de la base de datos | 5 |
| Cada mes | Revisar la pestaña **Mensajes** por errores, y la pestaña **Más** | 8.3 |
| Cada mes | Revisar la calidad de la plantilla y el método de pago en WhatsApp Manager | 10 |
| Cuando alguien entra o sale del equipo | Más → Equipo y PINs | `GUIA.md` Parte E |
| Cuando Meta avise de una versión de API vieja | Subir `WHATSAPP_GRAPH_VERSION` | 10.4 |
| Cuando Google avise del fin de Node 22 (~2027) | Cambiar `"node": "22"` por la versión nueva en `functions/package.json`, correr las pruebas y publicar el servidor | 12–13 |
| Una vez al año | Actualizar librerías: `cd functions && npm update`, correr las pruebas y publicar | 13 |

**Pendientes del arranque (diciembre de 2026):**
- [ ] Restablecer la **clave secreta de la app** de Meta (se mostró en un chat). Ver 9.4, punto 1.
- [ ] Conseguir la **llave permanente** cuando lleguen los SMS de Meta. Ver 9.3.
- [ ] Dar su PIN a Nayla, Leydis y Celinda, en persona.
- [ ] Desactivar el usuario de prueba **"Daniela (Test)"** en Equipo.
- [ ] Cancelar las citas de prueba que queden.

---

## 18. Cosas que NUNCA hay que hacer

1. **Nunca** registrar, migrar ni verificar el número +1 908-324-8096 en Meta (API / WhatsApp Manager). Desconecta la app WhatsApp Business del teléfono.
2. **Nunca** pegar la llave de WhatsApp, la clave secreta de la app ni PINs en chats, correos, archivos o en GitHub. La llave va solo a Firebase con `firebase functions:secrets:set`.
3. **Nunca** subir a GitHub un respaldo de la base de datos ni teléfonos reales de clientas. El repositorio es público.
4. **Nunca** borrar `reminders/`, `reminderGuard/` ni `reminderCount/` en la base de datos. Son la memoria de qué ya se envió. Si se borran, **las citas de las próximas 24 horas podrían recibir el recordatorio otra vez.**
5. **Nunca** cambiar la regla "sin reintentos" (`retryCount: 0` y el `catch` en `sender.js`) sin entender los candados.
6. **Nunca** bajar al plan gratis (Spark) de Firebase: el servidor y los recordatorios dejan de funcionar.
7. **Nunca** cambiar la contraseña de Facebook de Nora sin renovar la llave de WhatsApp justo después (mientras se use la llave temporal).
8. **Nunca** editar la plantilla aprobada de WhatsApp en Meta. Crea una nueva (10.3).

---

## 19. Quiero cambiar X

| Quiero… | Dónde | Publicar |
|---|---|---|
| Cambiar colores, tamaños o textos de la app | `salon-schedule/index.html` (bloque `<style>` y funciones `*Page`) | hosting |
| Cambiar el horario visible del calendario (hoy de 8 AM a 9 PM) | `index.html`, línea `const OPEN = 8 * 60, CLOSE = 21 * 60` (minutos desde medianoche) | hosting |
| Agregar una pestaña para Nora | `index.html`, en la barra de pestañas de `render()` y `A.tab` | hosting |
| Que el recordatorio salga 48 h antes en vez de 24 | `LEAD_HOURS` en `functions/reminders.js`, y el mismo número en `reminderInfo` de `index.html` | functions + hosting |
| Que revise cada 5 minutos | `schedule: 'every 10 minutes'` en `functions/index.js` | functions |
| Subir el límite diario de mensajes | `MAX_PER_DAY` en `functions/reminders.js` | functions |
| Cambiar el texto del WhatsApp | Plantilla nueva en Meta + `WHATSAPP_TEMPLATE` en `functions/.env` (10.3) | functions |
| Cambiar la dirección del salón en el mensaje | Es parte del texto de la plantilla de Meta (10.3). También está en `ADDRESS` en `reminders.js`, solo como referencia. | functions |
| Dar más permisos a las trabajadoras | `database.rules.json` + `test/rules.test.mjs` + la página | database + hosting |
| Cambiar el largo del PIN o el bloqueo | `PIN_LENGTH`, `MAX_FAILS` y `BLOCK_MS` en `functions/pins.js` (si cambias el largo, cambia también el teclado en `index.html`) | functions + hosting |
| Usar un dominio propio (ej. agenda.beautybynb.com) | Consola de Firebase → Hosting → **Agregar dominio personalizado** y seguir las instrucciones de DNS | — |
| Cambiar la zona horaria | `TZ` en `functions/reminders.js` | functions |

---

*Última actualización: 11 de diciembre de 2026. Si cambias algo importante (llave, IDs, límites), actualiza esta guía en el mismo cambio.*
