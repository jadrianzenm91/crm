import { z } from 'zod';

const webhookSchema = z.object({
  object: z.string(),
  entry: z
    .array(
      z.object({
        changes: z
          .array(
            z.object({
              value: z.object({
                metadata: z.object({ phone_number_id: z.string() }).optional(),
                contacts: z.array(z.object({ profile: z.object({ name: z.string() }).optional() })).optional(),
                messages: z
                  .array(
                    z.object({
                      id: z.string(),
                      from: z.string(),
                      type: z.string(),
                      text: z.object({ body: z.string() }).optional(),
                    }),
                  )
                  .optional(),
              }),
            }),
          )
          .default([]),
      }),
    )
    .default([]),
});

/** Trabajo que viaja por la cola: un mensaje entrante de texto. */
export interface InboundJob {
  phoneNumberId: string;
  waMessageId: string;
  from: string;
  profileName?: string;
  text: string;
}

/** Extrae los mensajes de texto de un webhook. Estados de entrega y otros tipos se ignoran por ahora. */
export function extractInboundJobs(body: unknown): InboundJob[] {
  const parsed = webhookSchema.safeParse(body);
  if (!parsed.success) return [];
  const jobs: InboundJob[] = [];
  for (const entry of parsed.data.entry) {
    for (const change of entry.changes) {
      const phoneNumberId = change.value.metadata?.phone_number_id;
      if (!phoneNumberId) continue;
      const profileName = change.value.contacts?.[0]?.profile?.name;
      for (const m of change.value.messages ?? []) {
        if (m.type !== 'text' || !m.text) continue;
        jobs.push({
          phoneNumberId,
          waMessageId: m.id,
          from: m.from,
          ...(profileName ? { profileName } : {}),
          text: m.text.body,
        });
      }
    }
  }
  return jobs;
}
