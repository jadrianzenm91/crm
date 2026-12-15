import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { Pool } from './pool.js';

/**
 * ÚNICA puerta de acceso a datos de un tenant.
 *
 * Regla del proyecto: el resto del código NO recibe el pool crudo ni escribe SQL.
 * Toda consulta de negocio pasa por TenantDb, que agrega `tenant_id` a cada sentencia.
 * Si una consulta nueva no cabe aquí, se agrega un método aquí (con su prueba de aislamiento).
 */
export class TenantDb {
  constructor(
    private readonly pool: Pool,
    readonly tenantId: number,
  ) {
    if (!Number.isSafeInteger(tenantId) || tenantId <= 0) {
      throw new Error('tenantId inválido');
    }
  }

  /** Crea el lead si no existe y devuelve su id (idempotente por teléfono). */
  async upsertLead(phone: string, name?: string): Promise<number> {
    await this.pool.execute(
      `INSERT INTO leads (tenant_id, phone, name) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE name = COALESCE(leads.name, VALUES(name))`,
      [this.tenantId, phone, name ?? null],
    );
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT id FROM leads WHERE tenant_id = ? AND phone = ?',
      [this.tenantId, phone],
    );
    return Number(rows[0]!.id);
  }

  async getLead(leadId: number): Promise<{ id: number; phone: string } | null> {
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT id, phone FROM leads WHERE tenant_id = ? AND id = ?',
      [this.tenantId, leadId],
    );
    const r = rows[0];
    return r ? { id: Number(r.id), phone: String(r.phone) } : null;
  }

  /** Conversación abierta del lead en ese canal; si no hay, crea una. */
  async getOrCreateOpenConversation(leadId: number, channelId: number): Promise<number> {
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      `SELECT id FROM conversations
       WHERE tenant_id = ? AND lead_id = ? AND channel_id = ? AND status NOT IN ('won','lost')
       ORDER BY id DESC LIMIT 1`,
      [this.tenantId, leadId, channelId],
    );
    if (rows[0]) return Number(rows[0].id);
    const [res] = await this.pool.execute<ResultSetHeader>(
      'INSERT INTO conversations (tenant_id, lead_id, channel_id) VALUES (?, ?, ?)',
      [this.tenantId, leadId, channelId],
    );
    return res.insertId;
  }

  /** Abre/renueva la ventana de 24 h tras un mensaje entrante del cliente. */
  async touchWindow(conversationId: number): Promise<void> {
    await this.pool.execute(
      `UPDATE conversations SET window_expires_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 24 HOUR)
       WHERE tenant_id = ? AND id = ?`,
      [this.tenantId, conversationId],
    );
  }

  /**
   * Guarda un mensaje entrante. Devuelve false si ya existía (reintento de Meta):
   * es lo que hace idempotente al worker.
   */
  async insertInboundMessage(p: {
    conversationId: number;
    waMessageId: string;
    body: string;
  }): Promise<boolean> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      `INSERT IGNORE INTO messages
         (tenant_id, conversation_id, direction, sender, body, wa_message_id, delivery_status)
       VALUES (?, ?, 'in', 'lead', ?, ?, 'received')`,
      [this.tenantId, p.conversationId, p.body, p.waMessageId],
    );
    return res.affectedRows === 1;
  }

  /** Registra un mensaje saliente con su estado real (nunca "enviado" sin confirmación). */
  async insertOutboundMessage(p: {
    conversationId: number;
    sender: 'ai' | 'agent';
    body: string;
    status: 'pending' | 'sent' | 'failed';
    waMessageId?: string;
    error?: string;
  }): Promise<number> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      `INSERT INTO messages
         (tenant_id, conversation_id, direction, sender, body, wa_message_id, delivery_status, error)
       VALUES (?, ?, 'out', ?, ?, ?, ?, ?)`,
      [this.tenantId, p.conversationId, p.sender, p.body, p.waMessageId ?? null, p.status, p.error ?? null],
    );
    return res.insertId;
  }

  async listMessages(conversationId: number): Promise<Array<{ direction: string; body: string | null }>> {
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      `SELECT direction, body FROM messages
       WHERE tenant_id = ? AND conversation_id = ? ORDER BY id`,
      [this.tenantId, conversationId],
    );
    return rows.map((r) => ({ direction: String(r.direction), body: r.body as string | null }));
  }
}

export interface ResolvedChannel {
  channelId: number;
  tenantId: number;
  accessToken: string | null;
}

/**
 * ÚNICA consulta que cruza tenants a propósito: dado el phone_number_id que llega en un
 * webhook, descubre a qué tenant pertenece. Solo devuelve ese tenant y sus credenciales.
 */
export async function resolveChannel(
  pool: Pool,
  type: 'whatsapp',
  externalId: string,
): Promise<ResolvedChannel | null> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT id, tenant_id, access_token FROM channels WHERE type = ? AND external_id = ?',
    [type, externalId],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    channelId: Number(r.id),
    tenantId: Number(r.tenant_id),
    accessToken: r.access_token ? Buffer.from(r.access_token as Buffer).toString('utf8') : null,
  };
}
