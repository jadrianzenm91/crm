import type { LlmClient, LlmMessage, LlmResult } from './llm.js';

// DeepSeek expone una API compatible con el formato de chat completions.
export function createDeepseekClient(cfg: { apiKey: string; baseUrl: string; model: string }): LlmClient {
  return {
    async complete(messages: LlmMessage[], opts = {}): Promise<LlmResult> {
      const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({
          model: cfg.model,
          messages,
          temperature: opts.temperature ?? 0.2,
          max_tokens: opts.maxTokens ?? 512,
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) {
        // No se propaga el cuerpo de la respuesta: nunca debe llegar al cliente final.
        throw new Error(`LLM respondió ${res.status}`);
      }
      const data = (await res.json()) as {
        choices: Array<{ message: { content: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      return {
        text: data.choices[0]?.message.content ?? '',
        tokensIn: data.usage?.prompt_tokens ?? 0,
        tokensOut: data.usage?.completion_tokens ?? 0,
      };
    },
  };
}
