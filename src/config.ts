import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  APP_PORT: z.coerce.number().int().default(3000),
  LOG_LEVEL: z.string().default('info'),
  DATABASE_URL: z.string().min(1),
  QDRANT_URL: z.string().default('http://127.0.0.1:6333'),
  AMQP_URL: z.string().min(1),
  WHATSAPP_VERIFY_TOKEN: z.string().min(1),
  WHATSAPP_APP_SECRET: z.string().min(1),
  GRAPH_API_VERSION: z.string().default('v21.0'),
  DEV_WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  DEV_WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  LLM_PROVIDER: z.enum(['deepseek']).default('deepseek'),
  DEEPSEEK_API_KEY: z.string().optional(),
  DEEPSEEK_BASE_URL: z.string().default('https://api.deepseek.com'),
  DEEPSEEK_MODEL: z.string().default('deepseek-chat'),
  ENGINE_ECHO: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Configuración inválida (revise su .env):\n${issues}`);
  }
  return parsed.data;
}
