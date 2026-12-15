import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifySignature } from '../src/whatsapp/signature.js';

const secret = 'secreto-de-prueba';
const body = Buffer.from(JSON.stringify({ hola: 'mundo' }));
const sign = (b: Buffer, s = secret) => `sha256=${createHmac('sha256', s).update(b).digest('hex')}`;

describe('verifySignature', () => {
  it('acepta una firma válida', () => {
    expect(verifySignature(body, sign(body), secret)).toBe(true);
  });
  it('rechaza una firma con otro secreto', () => {
    expect(verifySignature(body, sign(body, 'otro'), secret)).toBe(false);
  });
  it('rechaza si el cuerpo fue alterado', () => {
    expect(verifySignature(Buffer.from('{"hola":"alterado"}'), sign(body), secret)).toBe(false);
  });
  it('rechaza cabecera ausente o mal formada', () => {
    expect(verifySignature(body, undefined, secret)).toBe(false);
    expect(verifySignature(body, 'sha256=zzzz', secret)).toBe(false);
    expect(verifySignature(body, 'md5=abc', secret)).toBe(false);
  });
});
