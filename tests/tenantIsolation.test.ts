import 'dotenv/config';
import type { ResultSetHeader } from 'mysql2/promise';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../src/db/pool.js';
import { TenantDb } from '../src/db/tenantDb.js';

// Prueba de integración: requiere MySQL levantado y migrado. Ejecutar con RUN_DB_TESTS=1.
// Debe pasar SIEMPRE antes de cualquier cambio que toque la capa de datos.
const enabled = process.env.RUN_DB_TESTS === '1' && !!process.env.DATABASE_URL;

describe.skipIf(!enabled)('aislamiento entre tenants (MySQL)', () => {
  const pool = createPool(process.env.DATABASE_URL ?? '');
  const ids: number[] = [];
  let a: TenantDb;
  let b: TenantDb;
  let channelA = 0;

  beforeAll(async () => {
    for (const name of ['test-A', 'test-B']) {
      const [r] = await pool.execute<ResultSetHeader>('INSERT INTO tenants (name) VALUES (?)', [name]);
      ids.push(r.insertId);
    }
    const [c] = await pool.execute<ResultSetHeader>(
      "INSERT INTO channels (tenant_id, type, external_id) VALUES (?, 'whatsapp', ?)",
      [ids[0]!, `test-${Date.now()}`],
    );
    channelA = c.insertId;
    a = new TenantDb(pool, ids[0]!);
    b = new TenantDb(pool, ids[1]!);
  });

  afterAll(async () => {
    for (const t of ids) {
      for (const table of ['messages', 'conversations', 'leads', 'channels', 'tenants']) {
        const col = table === 'tenants' ? 'id' : 'tenant_id';
        await pool.execute(`DELETE FROM ${table} WHERE ${col} = ?`, [t]);
      }
    }
    await pool.end();
  });

  it('un tenant no puede leer leads de otro', async () => {
    const leadA = await a.upsertLead('51900000001', 'Cliente A');
    expect(await a.getLead(leadA)).not.toBeNull();
    expect(await b.getLead(leadA)).toBeNull();
  });

  it('el mismo teléfono en dos tenants son leads distintos', async () => {
    const la = await a.upsertLead('51900000002');
    const lb = await b.upsertLead('51900000002');
    expect(la).not.toBe(lb);
  });

  it('la base de datos impide una conversación que cruce tenants', async () => {
    const leadB = await b.upsertLead('51900000003');
    await expect(
      pool.execute('INSERT INTO conversations (tenant_id, lead_id, channel_id) VALUES (?, ?, ?)', [
        ids[0]!,
        leadB,
        channelA,
      ]),
    ).rejects.toThrow();
  });

  it('un mensaje entrante repetido no se guarda dos veces (idempotencia)', async () => {
    const lead = await a.upsertLead('51900000004');
    const conv = await a.getOrCreateOpenConversation(lead, channelA);
    expect(await a.insertInboundMessage({ conversationId: conv, waMessageId: 'wamid.X', body: 'hola' })).toBe(true);
    expect(await a.insertInboundMessage({ conversationId: conv, waMessageId: 'wamid.X', body: 'hola' })).toBe(false);
    expect(await a.listMessages(conv)).toHaveLength(1);
  });
});
