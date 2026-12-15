import { timingSafeEqual } from 'node:crypto';
import Fastify from 'fastify';
import { loadConfig } from './config.js';
import { createLogger } from './logger.js';
import { connectRabbit } from './queue/rabbitmq.js';
import { QUEUES } from './queue/queue.js';
import { extractInboundJobs } from './whatsapp/payload.js';
import { verifySignature } from './whatsapp/signature.js';

const cfg = loadConfig();
const log = createLogger(cfg.LOG_LEVEL);
const queue = await connectRabbit(cfg.AMQP_URL, log);

const app = Fastify({ loggerInstance: log, bodyLimit: 1_000_000 });

// Necesitamos el cuerpo CRUDO para validar la firma HMAC: lo guardamos y luego lo parseamos.
app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (req, body, done) => {
  (req as unknown as { rawBody: Buffer }).rawBody = body as Buffer;
  try {
    done(null, JSON.parse((body as Buffer).toString('utf8')));
  } catch {
    done(null, undefined);
  }
});

app.get('/health', async () => ({ ok: true }));

// Verificación inicial del webhook (Meta llama a este GET al registrar la URL).
app.get('/webhooks/whatsapp', async (req, reply) => {
  const q = req.query as Record<string, string | undefined>;
  const token = q['hub.verify_token'] ?? '';
  const a = Buffer.from(token);
  const b = Buffer.from(cfg.WHATSAPP_VERIFY_TOKEN);
  const ok = q['hub.mode'] === 'subscribe' && a.length === b.length && timingSafeEqual(a, b);
  if (!ok) return reply.code(403).send();
  return reply.type('text/plain').send(q['hub.challenge'] ?? '');
});

// Recepción: validar firma -> encolar -> responder 200 de inmediato. Nada pesado aquí.
app.post('/webhooks/whatsapp', async (req, reply) => {
  const raw = (req as unknown as { rawBody?: Buffer }).rawBody;
  const signature = req.headers['x-hub-signature-256'];
  if (!raw || !verifySignature(raw, typeof signature === 'string' ? signature : undefined, cfg.WHATSAPP_APP_SECRET)) {
    req.log.warn('Webhook rechazado: firma inválida');
    return reply.code(401).send();
  }
  const jobs = extractInboundJobs(req.body);
  for (const job of jobs) await queue.publish(QUEUES.inbound, job);
  req.log.info({ count: jobs.length }, 'Webhook encolado');
  return reply.code(200).send();
});

const shutdown = async () => {
  await app.close();
  await queue.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: cfg.APP_PORT, host: '127.0.0.1' });
