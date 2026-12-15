import { describe, expect, it } from 'vitest';
import { extractInboundJobs } from '../src/whatsapp/payload.js';

const sample = {
  object: 'whatsapp_business_account',
  entry: [
    {
      changes: [
        {
          value: {
            metadata: { phone_number_id: '111' },
            contacts: [{ profile: { name: 'Ana' } }],
            messages: [
              { id: 'wamid.1', from: '51999111222', type: 'text', text: { body: 'Hola' } },
              { id: 'wamid.2', from: '51999111222', type: 'image' },
            ],
          },
        },
      ],
    },
  ],
};

describe('extractInboundJobs', () => {
  it('extrae solo mensajes de texto', () => {
    const jobs = extractInboundJobs(sample);
    expect(jobs).toEqual([
      { phoneNumberId: '111', waMessageId: 'wamid.1', from: '51999111222', profileName: 'Ana', text: 'Hola' },
    ]);
  });
  it('ignora estados de entrega y cuerpos inválidos', () => {
    expect(extractInboundJobs({ object: 'x', entry: [{ changes: [{ value: { metadata: { phone_number_id: '1' } } }] }] })).toEqual([]);
    expect(extractInboundJobs('basura')).toEqual([]);
    expect(extractInboundJobs(undefined)).toEqual([]);
  });
});
