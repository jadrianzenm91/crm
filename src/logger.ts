import pino from 'pino';

// Logs estructurados. Regla: toda línea relacionada con un cliente lleva tenantId y,
// si existe, conversationId. Nunca registrar teléfonos completos, tokens ni cuerpos de mensaje.
export function createLogger(level = process.env.LOG_LEVEL ?? 'info') {
  const pretty = process.env.NODE_ENV !== 'production';
  return pino({
    level,
    redact: ['req.headers.authorization', 'accessToken', 'password'],
    ...(pretty ? { transport: { target: 'pino-pretty', options: { colorize: true } } } : {}),
  });
}

export type Logger = ReturnType<typeof createLogger>;

/** Enmascara un teléfono para logs: +51987654321 -> +51*****321 */
export function maskPhone(phone: string): string {
  if (phone.length <= 6) return '***';
  return `${phone.slice(0, 3)}${'*'.repeat(phone.length - 6)}${phone.slice(-3)}`;
}
