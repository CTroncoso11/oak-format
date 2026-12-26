import { describe, expect, it } from 'vitest';
import { isPrivateName } from './private.js';

describe('isPrivateName', () => {
  it.each([
    'correo', 'Correo', 'CORREOS', 'correos_enviados', 'correoElectronico', 'mail', 'email', 'e-mail', 'userEmail', 'token', 'apiToken', 'access_token',
    'clave', 'claveUnica', 'password', 'passwordHint', 'PASSWORD2', 'contraseña', 'Contraseña', 'contrasena', 'contraseñas', 'tarjeta', 'tarjetaCredito',
    'secret', 'client-secret', 'rut', 'RUTCliente', '@rut', 'cliente.rut', 'pass', 'user[pass]', 'cvv', 'card_cvv', 'CVV', 'card', 'cardNumber',
  ])('hides %s', (name) => expect(isPrivateName(name)).toBe(true));

  it.each(['passenger', 'clavel', 'ruta', 'brutto', 'passport', 'cardinality', 'discard', 'compass', 'secretaria', 'tokenizer', 'mailing', 'nombre', '', '__proto__', 'constructor'])(
    'shows %s',
    (name) => expect(isPrivateName(name)).toBe(false),
  );
});
