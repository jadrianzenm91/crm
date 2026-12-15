import { loadConfig } from './config.js';
import { createPool } from './db/pool.js';
import { TenantDb, resolveChannel } from './db/tenantDb.js';
import { createLogger, maskPhone } from './logger.js';
import { connectRabbit } from './queue/rabbitmq.js';
import { QUEUES } from './queue/queue.js';
import type { InboundJob } from './whatsapp/payload.js';
import { sendText } from './whatsapp/client.js';

const cfg = loadConfig();
const log = createLogger(cfg.LOG_LEVEL);
const pool = createPool(cfg.DATABASE_URL);
const queue = await connectRabbit(cfg.AMQP_URL, log);

// El worker no guarda estado en memoria: cualquier instancia puede procesar cualquier mensaje.
async function handleInbound(job: InboundJob): Promise<void> {
  const channel = await resolveChannel(pool, 'whatsapp', job.phoneNumberId);
  if (!channel) {
    log.warn({ phoneNumberId: job.phoneNumberId }, 'Mensaje para un canal desconocido; descartado');
    return;
  }
  const db = new TenantDb(pool, channel.tenantId);
  const lead = await db.upsertLead(job.from, job.profileName);
  const conversationId = await db.getOrCreateOpenConversation(lead, channel.channelId);
  const l = log.child({ tenantId: channel.tenantId, conversationId });

  const isNew = await db.insertInboundMessage({
    conversationId,
    waMessageId: job.waMessageId,
    body: job.text,
  });
  if (!isNew) {
    l.info('Mensaje duplicado (reintento de Meta); ignorado');
    return;
  }
  await db.touchWindow(conversationId);
  l.info({ from: maskPhone(job.from) }, 'Mensaje entrante guardado');

  // Esqueleto: aquí se conectará el motor conversacional (RAG, catálogo, intención, derivación).
  if (!cfg.ENGINE_ECHO) return;
  if (!channel.accessToken) {
    l.warn('El canal no tiene token; no se puede responder');
    return;
  }
  const reply = `Recibido: ${job.text}`;
  try {
    const sent = await sendText({
      graphVersion: cfg.GRAPH_API_VERSION,
      phoneNumberId: job.phoneNumberId,
      accessToken: channel.accessToken,
      to: job.from,
      body: reply,
    });
    await db.insertOutboundMessage({
      conversationId,
      sender: 'ai',
      body: reply,
      status: 'sent',
      waMessageId: sent.waMessageId,
    });
  } catch (err) {
    // Se registra el estado REAL (failed). No se reintenta a ciegas: evitaría duplicados.
    l.error({ err }, 'No se pudo enviar la respuesta');
    await db.insertOutboundMessage({
      conversationId,
      sender: 'ai',
      body: reply,
      status: 'failed',
      error: 'Fallo al enviar por WhatsApp',
    });
  }
}

await queue.consume(QUEUES.inbound, (payload) => handleInbound(payload as InboundJob));
log.info('Worker escuchando la cola "inbound"');

const shutdown = async () => {
  await queue.close();
  await pool.end();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
