/**
 * Interfaz propia de la cola. El motor solo conoce esto; hoy lo implementa RabbitMQ (local)
 * y mañana puede implementarlo SQS u otra sin tocar el motor (decisión D2).
 */
export interface MessageQueue {
  publish(queue: string, payload: unknown): Promise<void>;
  /** El handler que lanza una excepción envía el mensaje a la cola de errores (no se reintenta en bucle). */
  consume(queue: string, handler: (payload: unknown) => Promise<void>): Promise<void>;
  close(): Promise<void>;
}

export const QUEUES = {
  inbound: 'inbound',
  inboundDead: 'inbound.dead',
} as const;
