import 'dotenv/config';
import type { ResultSetHeader } from 'mysql2/promise';
import { createPool } from './pool.js';

// Crea el tenant de desarrollo y enlaza su número de pruebas de Meta.
// Solo datos ficticios. Ejecutar: npm run seed
async function main() {
  const url = process.env.DATABASE_URL;
  const phoneId = process.env.DEV_WHATSAPP_PHONE_NUMBER_ID;
  const token = process.env.DEV_WHATSAPP_ACCESS_TOKEN;
  if (!url) throw new Error('Falta DATABASE_URL');
  if (!phoneId) throw new Error('Falta DEV_WHATSAPP_PHONE_NUMBER_ID (número de pruebas de Meta)');

  const pool = createPool(url);
  const [existing] = await pool.query('SELECT id FROM channels WHERE type = ? AND external_id = ?', [
    'whatsapp',
    phoneId,
  ]);
  if ((existing as unknown[]).length > 0) {
    console.log('El canal de desarrollo ya existe. Nada que hacer.');
    await pool.end();
    return;
  }
  const [t] = await pool.execute<ResultSetHeader>(
    "INSERT INTO tenants (name, status) VALUES ('Tenant de desarrollo', 'incomplete')",
  );
  // PENDIENTE (D12): el token debe guardarse cifrado. En desarrollo local queda en claro.
  await pool.execute(
    "INSERT INTO channels (tenant_id, type, external_id, access_token) VALUES (?, 'whatsapp', ?, ?)",
    [t.insertId, phoneId, token ? Buffer.from(token, 'utf8') : null],
  );
  console.log(`Tenant ${t.insertId} creado con el canal ${phoneId}.`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
