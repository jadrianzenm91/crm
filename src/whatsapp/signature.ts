import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Valida la cabecera X-Hub-Signature-256 de Meta contra el cuerpo CRUDO de la petición.
 * Sin firma válida, el mensaje se rechaza antes de tocar cualquier otra cosa.
 */
export function verifySignature(rawBody: Buffer, header: string | undefined, appSecret: string): boolean {
  if (!header || !header.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest();
  let received: Buffer;
  try {
    received = Buffer.from(header.slice('sha256='.length), 'hex');
  } catch {
    return false;
  }
  return received.length === expected.length && timingSafeEqual(received, expected);
}
