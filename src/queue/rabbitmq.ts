import amqp from 'amqplib';
import type { Logger } from '../logger.js';
import { QUEUES, type MessageQueue } from './queue.js';

export async function connectRabbit(url: string, log: Logger): Promise<MessageQueue> {
  const conn = await amqp.connect(url);
  const ch = await conn.createChannel();
  await ch.prefetch(10);

  // Cola de errores: lo que el worker rechaza (nack sin reencolar) termina aquí para inspección.
  await ch.assertQueue(QUEUES.inboundDead, { durable: true });
  await ch.assertQueue(QUEUES.inbound, {
    durable: true,
    deadLetterExchange: '',
    deadLetterRoutingKey: QUEUES.inboundDead,
  });

  conn.on('error', (err) => log.error({ err }, 'Conexión RabbitMQ con error'));
  conn.on('close', () => log.warn('Conexión RabbitMQ cerrada'));

  return {
    async publish(queue, payload) {
      const ok = ch.sendToQueue(queue, Buffer.from(JSON.stringify(payload)), {
        persistent: true,
        contentType: 'application/json',
      });
      if (!ok) await new Promise<void>((r) => ch.once('drain', () => r()));
    },

    async consume(queue, handler) {
      await ch.consume(queue, async (msg) => {
        if (!msg) return;
        try {
          await handler(JSON.parse(msg.content.toString('utf8')));
          ch.ack(msg);
        } catch (err) {
          log.error({ err, queue }, 'Falló el procesamiento; enviado a la cola de errores');
          ch.nack(msg, false, false);
        }
      });
    },

    async close() {
      await ch.close();
      await conn.close();
    },
  };
}
