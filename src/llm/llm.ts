/** Abstracción del proveedor de LLM (hoy DeepSeek). El motor no importa nada específico de un proveedor. */
export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmResult {
  text: string;
  tokensIn: number;
  tokensOut: number;
}

export interface LlmClient {
  complete(messages: LlmMessage[], opts?: { temperature?: number; maxTokens?: number }): Promise<LlmResult>;
}
