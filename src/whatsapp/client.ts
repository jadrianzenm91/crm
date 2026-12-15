export interface SendResult {
  waMessageId: string;
}

/** Envía un mensaje de texto libre (válido solo dentro de la ventana de 24 h). */
export async function sendText(p: {
  graphVersion: string;
  phoneNumberId: string;
  accessToken: string;
  to: string;
  body: string;
}): Promise<SendResult> {
  const res = await fetch(`https://graph.facebook.com/${p.graphVersion}/${p.phoneNumberId}/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${p.accessToken}` },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: p.to,
      type: 'text',
      text: { body: p.body },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`WhatsApp API respondió ${res.status}`);
  const data = (await res.json()) as { messages?: Array<{ id: string }> };
  const id = data.messages?.[0]?.id;
  if (!id) throw new Error('WhatsApp API no devolvió id de mensaje');
  return { waMessageId: id };
}
