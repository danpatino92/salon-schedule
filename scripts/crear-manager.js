#!/usr/bin/env node
// Crea un manager con el PIN que escribas aquí (no se ve en pantalla mientras lo escribes).
// Uso (desde la carpeta del proyecto):   node scripts/crear-manager.js "Nombre del manager"
// Sirve para el primer manager, o si ningún manager puede entrar. Los demás PINs se crean en la agenda (Equipo).
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const { hashPin, isPin, isWeak } = require('../functions/pins');

const PROJECT = 'salon-schedule-fcff2';
const name = (process.argv[2] || '').trim();
if (!name) { console.error('Escribe el nombre:  node scripts/crear-manager.js "Nombre"'); process.exit(1); }

const fb = args => execFileSync('firebase', [...args, '--project', PROJECT], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });

// Hidden input: nothing is shown while typing.
function ask(question) {
  return new Promise(resolve => {
    const stdin = process.stdin; let val = '';
    process.stdout.write(question);
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
    const onData = chunk => { for (const ch of chunk) { if (handle(ch)) return; } };
    const handle = ch => {
      if (ch === '\r' || ch === '\n') { stdin.setRawMode(false); stdin.pause(); stdin.off('data', onData); process.stdout.write('\n'); resolve(val); return true; }
      else if (ch === '\u0003') { process.stdout.write('\n'); process.exit(1); }
      else if (ch === '\u007f' || ch === '\b') { if (val) { val = val.slice(0, -1); process.stdout.write('\b \b'); } }
      else if (/^[0-9]$/.test(ch)) { val += ch; process.stdout.write('•'); }
    };
    stdin.on('data', onData);
  });
}

(async () => {
let pin, hash;
for (;;) {
  pin = await ask('Escribe el PIN que quieres (6 números): ');
  if (!isPin(pin)) { console.log('  Tiene que ser exactamente 6 números. Otra vez.'); continue; }
  if (isWeak(pin)) { console.log('  Ese es muy fácil de adivinar (repetidos o seguidos). Escoge otro.'); continue; }
  if ((await ask('Escríbelo otra vez para confirmar:       ')) !== pin) { console.log('  No coinciden. Otra vez.'); continue; }
  hash = hashPin(pin);
  if (fb(['database:get', `/pinIndex/${hash}`]).trim().split('\n').pop().trim() !== 'null') { console.log('  Ese PIN no está disponible. Escoge otro.'); continue; }
  break;
}

const uid = 'm_' + crypto.randomBytes(9).toString('base64url');
const update = {
  [`roles/${uid}/role`]: 'manager',
  [`roles/${uid}/name`]: name,
  [`roles/${uid}/pinSetAt`]: Date.now(),
  [`pinIndex/${hash}`]: { uid },
  [`pinOwner/${uid}`]: hash,
};
fb(['database:update', '/', '--data', JSON.stringify(update), '--force']);

console.log(`\n  ✔ Manager creado: ${name}. Ya puedes entrar a la agenda con tu PIN.\n  Desde la agenda (Equipo → Cambiar PIN) puedes cambiarlo cuando quieras.\n`);
})();
