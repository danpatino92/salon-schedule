# Guía paso a paso: poner la agenda en marcha

Esta guía explica, en orden, todo lo que hay que hacer para que la agenda funcione completa. Marca cada casilla al terminar.

**Quién hace qué**
- 👤 **Tú**: pasos que piden tu cuenta, tu tarjeta o tu teléfono. Claude no puede hacerlos.
- 🤖 **Claude**: pasos que puedo hacer yo desde esta Mac cuando me des el visto bueno. Si prefieres, también los puedes hacer tú con el comando que aparece.

**Tiempo aproximado**
- Partes A, B y C (la agenda funcionando con PIN): unos 45 minutos.
- Parte D (WhatsApp): 1 o 2 horas de trabajo, más la espera de las aprobaciones de Meta, que puede ser de minutos o de 1 a 2 días.

La agenda funciona aunque WhatsApp todavía no esté listo. Los recordatorios se activan al terminar la Parte D.

---

## Parte A: Firebase (👤 tú, unos 20 minutos)

Abre **https://console.firebase.google.com** en la computadora. Entra con la cuenta de Google dueña del proyecto (la de `danpatino92`) y abre el proyecto **salon-schedule**.

### A1. Cambiar al plan Blaze
- [ ] Abajo a la izquierda verás el plan actual, **Spark**. Haz clic en **Actualizar** (o *Upgrade*).
- [ ] Elige **Blaze (pago por uso)**.
- [ ] Crea una cuenta de facturación de Google Cloud o elige una existente, y agrega la tarjeta del salón.
- [ ] Cuando te ofrezca **crear una alerta de presupuesto**, pon **$5**. Si no te lo ofrece, entra a https://console.cloud.google.com/billing, luego **Presupuestos y alertas → Crear presupuesto**, pon $5 y elige avisar por correo al 50 %, 90 % y 100 %.

> Con 50 citas al mes, el costo esperado es de $0 a $2. La alerta es solo para estar tranquilos.

### A2. Activar Authentication
- [ ] En el menú de la izquierda, entra a **Compilación (Build) → Authentication** y haz clic en **Comenzar**.
- [ ] No hace falta activar ningún proveedor (ni teléfono, ni correo). La agenda usa **solo un PIN de 6 dígitos**, que revisa el servidor; Authentication solo mantiene la sesión abierta.

### A3. Permitir que el servidor abra sesiones (👤 tú, 3 minutos)
El servidor necesita un permiso de Google Cloud para crear la sesión cuando alguien escribe un PIN correcto.
- [ ] Entra a **https://console.cloud.google.com/apis/library/iamcredentials.googleapis.com?project=salon-schedule-fcff2** y haz clic en **Habilitar** (*Enable*). Si dice "Administrar", ya está habilitada.
- [ ] Entra a **https://console.cloud.google.com/iam-admin/iam?project=salon-schedule-fcff2**.
- [ ] Busca la fila **firebase-adminsdk-fbsvc@salon-schedule-fcff2.iam.gserviceaccount.com** y confirma que tiene el rol **Service Account Token Creator** (*Creador de tokens de cuentas de servicio*). Si no lo tiene, toca el lápiz ✏️ → **Agregar otro rol** → ese rol → **Guardar**. (El servidor del PIN funciona con esa cuenta.)

### A4. Borrar los datos de la versión vieja (opcional)
La versión anterior guardaba todo en `salon`. Como empezamos desde cero, ya no sirve.
- [ ] 🤖 Puedo borrarlo yo con `firebase database:remove /salon`, o 👤 lo borras tú en **Realtime Database → Datos**: pasa el mouse sobre `salon` y haz clic en la **✕**.

---

## Parte B: Publicar la agenda (👤 tú 1 minuto, luego 🤖 Claude 5 minutos)

### B1. Guardar una llave provisional de WhatsApp (👤 tú, en la Terminal)
El servidor ya incluye los recordatorios, y Firebase no publica nada sin una llave guardada. Por ahora se guarda una provisional; la verdadera se pone en la Parte D. Mientras WhatsApp no esté configurado, los recordatorios no hacen nada.
- [ ] Abre la **Terminal** y ejecuta:
  ```
  cd ~/Desktop/salon-schedule-repo && firebase functions:secrets:set WHATSAPP_TOKEN
  ```
- [ ] Cuando te lo pida, escribe `pendiente` y presiona Enter.

### B2. Publicar (🤖 Claude)
- [ ] Publicar las reglas de seguridad, el servidor del PIN y la página:
  ```
  firebase deploy --only database,functions,hosting
  ```
- [ ] La agenda queda en: **https://salon-schedule-fcff2.web.app**

⚠️ Desde ese momento, la versión vieja de la agenda deja de funcionar, porque las reglas nuevas no dejan entrar a nadie sin iniciar sesión.

### B3. Crear el primer manager y su PIN (👤 tú, en la Terminal)
Este paso lo haces tú para que el PIN solo lo veas tú (ni siquiera yo).
- [ ] En la Terminal ejecuta, cambiando el nombre:
  ```
  cd ~/Desktop/salon-schedule-repo && node scripts/crear-manager.js "Nombre del manager"
  ```
- [ ] Te pide **escribir el PIN que quieres** (6 números) y luego **escribirlo otra vez**. Mientras escribes solo se ven puntos (•).
- [ ] No acepta PINs fáciles como `111111` o `123456`. Si sale un aviso, escoge otro.
- [ ] Al final dice **✔ Manager creado**.

> Este mismo comando sirve si algún día ningún manager puede entrar. Los demás PINs se crean desde la agenda, en **Equipo**.

---

## Parte C: Primera prueba con teléfonos reales (👤 tú y el equipo, unos 20 minutos)

### C1. El manager entra
- [ ] En el teléfono del manager, abre **https://salon-schedule-fcff2.web.app**.
- [ ] Escribe el PIN en el teclado de la pantalla. Al sexto número entra sola.
- [ ] La primera vez se crean solos los 4 trabajadores (Joseling, Leydis, Sandra y Esteban), todavía sin PIN.

### C2. Dar un PIN a cada trabajador
- [ ] Toca **Equipo**.
- [ ] Si falta alguien, toca **+ Agregar trabajador**, escribe nombre y rol, y toca **Guardar equipo**.
- [ ] Junto a cada persona, toca **Cambiar PIN**, escribe los 6 números que tú escojas y toca **Guardar PIN**. (Si prefieres, toca "o crear uno al azar".)
- [ ] Aparece el PIN guardado **una sola vez**: díselo a la persona en persona. Toca **Listo**.
- [ ] Dos personas no pueden tener el mismo PIN, porque el PIN es lo que dice quién eres. Si sale "Ese PIN no está disponible", escoge otro.
- [ ] Debajo del nombre queda "PIN creado el …" para que sepas quién ya tiene el suyo.

### C3. Instalar la agenda como app en cada teléfono
Así se abre a pantalla completa, con su ícono, como una app normal.
- **iPhone:** abre el enlace **en Safari**, toca el botón **Compartir** (el cuadrado con la flecha hacia arriba) y luego **Agregar a inicio** → **Agregar**.
- **Android:** abre el enlace en **Chrome**, toca **⋮** (arriba a la derecha) y luego **Instalar app** o **Agregar a pantalla principal**.

La sesión queda abierta, así que no tienen que escribir el PIN cada vez; solo si tocan **Salir**.

### C4. Lista de pruebas (hazlas todas antes de usarla con clientas)
- [ ] Un trabajador entra con su PIN y **solo ve su columna**.
- [ ] El trabajador agenda una cita de prueba. **El manager la ve al instante** en su teléfono, con nombre y teléfono de la clienta.
- [ ] El manager agenda una cita en la columna de ese trabajador. El trabajador la ve al instante, **con el servicio y la hora, pero sin el nombre ni el teléfono de la clienta**.
- [ ] El trabajador toca una cita y **no aparece** "Editar" ni "Cancelar".
- [ ] El manager edita la hora de una cita y el trabajador ve el cambio al instante.
- [ ] El manager cancela las citas de prueba.
- [ ] En **Equipo**, desmarca **Activo** de un trabajador de prueba y guarda. Esa persona pierde el acceso en ese momento, aunque tenga la sesión abierta. Vuelve a activarlo.
- [ ] El manager toca **Cambiar PIN** para alguien: el PIN anterior deja de funcionar.

Si algo de esta lista falla, avísame y lo reviso.

---

## Parte D: Recordatorios por WhatsApp (👤 tú, con pasos de 🤖 Claude al final)

### Antes de empezar: una decisión importante sobre el número
El salón ya usa su número en la **app de WhatsApp Business** para hablar con las clientas. Para los recordatorios automáticos, ese número tiene que conectarse a la **API de WhatsApp (Cloud API)**. Hay dos caminos:

1. **Usar el mismo número en la app y en la API a la vez** (Meta lo llama *coexistence*). Es lo ideal, porque las clientas reciben el recordatorio del número que ya conocen y pueden contestar en la app. Meta lo está habilitando poco a poco. Al conectar el número en el paso D3, **fíjate si aparece la opción de conectar una cuenta existente de la app WhatsApp Business** (normalmente pide escanear un código QR desde la app). Si aparece, úsala.
2. **Usar un número distinto solo para los recordatorios**, por ejemplo una línea nueva. Elige esta opción si la primera no aparece.

⚠️ **No registres el número del salón en la API si Meta dice que se va a desconectar de la app.** Perderías el WhatsApp del salón en el teléfono. Si ves ese aviso, detente y avísame.

### D1. Portafolio de negocio en Meta
- [ ] Entra a **https://business.facebook.com** con la cuenta de Facebook del salón.
- [ ] Si no tienes un portafolio de negocio, crea uno con el nombre **Beauty by NB**.

### D2. Crear la app de desarrollador
- [ ] Entra a **https://developers.facebook.com** con la misma cuenta y toca **Mis apps → Crear app**.
- [ ] En el caso de uso, elige el de **WhatsApp** (puede decir "Conectarte con clientes a través de WhatsApp"). Si te pide un tipo de app, elige **Negocios**.
- [ ] Nombre: `Agenda Beauty by NB`. Vincúlala al portafolio del paso D1.
- [ ] Dentro de la app, ve a **WhatsApp → Configuración de la API** (*API Setup*).

### D3. Conectar el número
- [ ] En **Configuración de la API**, toca **Agregar número de teléfono**. Revisa primero la decisión de arriba.
- [ ] Escribe el **nombre visible**: `Beauty by NB`. Meta lo revisa.
- [ ] Verifica el número con el código que llega por SMS o llamada.
- [ ] Copia el **Identificador del número de teléfono** (*Phone number ID*), un número largo, y **pásamelo**. No es secreto.

### D4. Agregar un método de pago en WhatsApp
Meta cobra cada recordatorio (menos de 1 centavo) y no envía mensajes sin una tarjeta.
- [ ] Entra a **https://business.facebook.com/wa/manage/** (WhatsApp Manager).
- [ ] Ve a **Configuración de la cuenta → Métodos de pago** y agrega la tarjeta.

### D5. Crear la plantilla del mensaje
- [ ] En **WhatsApp Manager → Administrar plantillas** (*Message templates*), toca **Crear plantilla**.
- [ ] **Categoría:** **Utilidad** (*Utility*). No elijas Marketing, porque cuesta más.
- [ ] **Nombre:** `recordatorio_cita`, exactamente así.
- [ ] **Idioma:** **Español**. Si solo aparecen variantes como "Español (EE. UU.)", elige una y **dime cuál fue**, porque tengo que poner el mismo código en la configuración.
- [ ] **Tipo de variable:** si te lo pregunta, elige **Número** (las variables quedan como `{{1}}`, `{{2}}`…).
- [ ] **Cuerpo del mensaje.** Cópialo tal cual:
  ```
  Hola {{1}}, te recordamos tu cita de {{2}} con {{3}} el {{4}} a las {{5}} en Beauty by NB, 550 North Avenue, Union, NJ 07083. Si necesitas cambiarla, respóndenos por aquí.
  ```
- [ ] **Ejemplos de las variables.** Meta los pide para revisar:
  - {{1}} `María`
  - {{2}} `Manicure`
  - {{3}} `Joseling`
  - {{4}} `martes 15 de diciembre`
  - {{5}} `2:30 PM`
- [ ] Toca **Enviar**. La aprobación suele tardar desde minutos hasta 24 horas. Si Meta la cambia a "Marketing" o la rechaza, avísame y ajustamos el texto.

### D6. Crear el token permanente (la "llave" de la API)
- [ ] En **https://business.facebook.com**, entra a **Configuración (⚙️) → Usuarios → Usuarios del sistema → Agregar**.
- [ ] Nombre: `agenda-recordatorios`. Rol: **Administrador**.
- [ ] Toca **Asignar activos** y dale **control total** sobre:
  - la **app** `Agenda Beauty by NB`;
  - la **cuenta de WhatsApp** del salón.
- [ ] Toca **Generar token**, elige la app y, en vencimiento, elige **Nunca**. Marca estos permisos:
  - `whatsapp_business_messaging`
  - `whatsapp_business_management`
- [ ] Copia el token. **No lo pegues en el chat ni en ningún archivo.** Lo guardas tú en el paso D7.

### D7. Guardar el token en Firebase (👤 tú, en la Terminal)
Esto reemplaza la llave provisional del paso B1.
- [ ] Abre la **Terminal** en la Mac y ejecuta:
  ```
  cd ~/Desktop/salon-schedule-repo && firebase functions:secrets:set WHATSAPP_TOKEN
  ```
- [ ] Cuando te lo pida, pega el token y presiona Enter. Queda guardado cifrado en Google Cloud.

### D8. Publicar los recordatorios (🤖 Claude)
- [ ] Pongo el *Phone number ID* (y el código de idioma, si cambió) en `functions/.env`.
- [ ] Publico el servidor otra vez:
  ```
  firebase deploy --only functions
  ```

### D9. Probar el recordatorio de verdad
- [ ] En la agenda, agenda una cita de prueba **para dentro de 2 o 3 horas**. Pon **tu propio teléfono** como clienta y **marca la casilla** de recordatorio.
- [ ] En menos de 10 minutos te debe llegar el WhatsApp con el servicio, la persona, la fecha, la hora y la dirección.
- [ ] Si no llega, avísame. En **Realtime Database → Datos → reminders** se ve si quedó como `sent` o como `error` con el motivo.
- [ ] Cancela la cita de prueba.

---

## Parte E: Uso diario y mantenimiento

| Situación | Qué hacer |
|---|---|
| **Antes del 8 de febrero de 2027** | La llave de WhatsApp actual es temporal (60 días, creada el 10 dic 2026 con `bash scripts/token-por-api.sh`, a nombre de la cuenta de Facebook de Nora). Cámbiala por la permanente de **agenda-recordatorios → Generar token** cuando lleguen los SMS de Meta, o repite el script. Después: `firebase deploy --only functions:sendReminders --project salon-schedule-fcff2`. |
| Entra un trabajador nuevo | Manager: **Equipo → + Agregar trabajador**, con nombre y rol → **Guardar equipo** → **Cambiar PIN**. |
| Un trabajador se va | Manager: **Equipo**, desmarca **Activo** → **Guardar**. Pierde el acceso al instante y sus citas se conservan. |
| Alguien olvidó su PIN | Manager: **Equipo → Cambiar PIN** junto a su nombre. El anterior deja de funcionar. |
| Alguien vio el PIN de otro, o se pierde un teléfono | Manager: **Equipo → Cambiar PIN** para esa persona. Las sesiones abiertas con el PIN viejo se cierran solas en menos de una hora; si es urgente, desmarca **Activo**, guarda y vuelve a activarlo. |
| Agregar otro manager | **Equipo → + Agregar manager**, escribe el nombre → **Guardar equipo** → **Cambiar PIN**. |
| Ningún manager puede entrar | En la Terminal: `node scripts/crear-manager.js "Nombre"` (paso B3). |
| Una clienta no quiere recordatorios | Al agendar, deja la casilla sin marcar. Si ya está agendada, el manager la edita y la desmarca. |
| Revisar gastos | La alerta de $5 avisa por correo. También se puede ver en https://console.cloud.google.com/billing. |

**Reglas que conviene explicarle al equipo**
- El PIN es **personal**: no se comparte ni se anota a la vista. Quien sabe un PIN ve esa agenda (y el del manager, todo).
- Si alguien cree que otra persona vio su PIN, se le pide uno nuevo al manager.
- Para agendar hay que poner **el teléfono de WhatsApp de la clienta** y **preguntarle si acepta** el recordatorio antes de marcar la casilla.
- Solo el manager puede cambiar o cancelar citas: si una clienta pide un cambio, se le avisa al manager.

---

## Sobre la seguridad del PIN
- El PIN nunca se guarda tal cual: el servidor guarda solo una huella cifrada, y la página nunca lo ve.
- Después de **5 PINs equivocados** desde una misma conexión, esa conexión queda bloqueada **15 minutos**. Si en todo el salón hay más de 100 intentos fallidos en 15 minutos, se pausan los inicios de sesión nuevos (quien ya está dentro no se ve afectado).
- Se descartan PINs fáciles como `111111` o `123456`.
- Es más simple que un código por SMS, pero menos fuerte: lo que lo protege es que cada PIN sea personal y se cambie si alguien más lo vio.

## Qué ya está probado
- Las reglas de seguridad pasan 12 pruebas automáticas: nadie ve la agenda de otro, los trabajadores no pueden editar ni cancelar, nadie puede darse permisos y nadie puede leer los PINs.
- El servidor del PIN y los recordatorios pasan 9 pruebas automáticas, y 11 pruebas más en el emulador: PIN correcto e incorrecto, el PIN nuevo anula al viejo, un trabajador no puede crear PINs y el bloqueo tras 5 intentos.
- La agenda completa se probó en un emulador local en tamaño de iPhone (375 px): teclado del PIN, vista del manager, vista del trabajador, la ventana de Equipo con "Cambiar PIN", agendar, editar, cancelar y la vista de semana.

## Qué falta probar (solo se puede después de publicar)
- El inicio de sesión con PIN en el servidor real (depende del paso A3).
- El envío real por WhatsApp (depende de la aprobación de Meta).
- La agenda en un iPhone y un Android de verdad (C3 y C4).
