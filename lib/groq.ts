import { generateText } from 'ai';
import { createGroq } from '@ai-sdk/groq';

/**
 * Current active, non-deprecated Groq production text models (Dec 2026).
 * Note: llama-3.3-70b-versatile and llama-3.1-8b-instant were deprecated/shut down
 * on August 16, 2026 for Free & Developer tiers in favor of OpenAI GPT-OSS models.
 */
export const GROQ_DEFAULT_MODEL = 'openai/gpt-oss-120b';
export const GROQ_FALLBACK_MODEL = 'openai/gpt-oss-20b';

export function getGroqModelCandidates(): string[] {
  const configured = process.env.GROQ_MODEL?.trim();
  const candidates = [configured, GROQ_DEFAULT_MODEL, GROQ_FALLBACK_MODEL].filter(
    (id): id is string => Boolean(id)
  );
  return Array.from(new Set(candidates));
}

export function extractJsonObject(text: string): unknown {
  const withoutThink = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const cleaned = withoutThink
    .replace(/^```(?:json)?[\s\n]*/i, '')
    .replace(/[\s\n]*```$/, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const candidate = cleaned.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(candidate);
      } catch (innerError) {
        const message = innerError instanceof Error ? innerError.message : 'Unknown parse error';
        throw new Error(`Failed to parse AI response as JSON: ${message}`);
      }
    }
    throw new Error('Failed to parse AI response as JSON: no JSON object found');
  }
}

interface GenerateGroqJsonOptions {
  apiKey: string;
  prompt: string;
  temperature?: number;
}

export async function generateGroqJsonText({
  apiKey,
  prompt,
  temperature = 0.7,
}: GenerateGroqJsonOptions): Promise<{ text: string; model: string }> {
  const groq = createGroq({ apiKey });
  const models = getGroqModelCandidates();
  let lastError: unknown;

  for (const modelId of models) {
    try {
      const isGptOss = modelId.startsWith('openai/gpt-oss');
      const { text } = await generateText({
        model: groq(modelId),
        prompt,
        temperature,
        ...(isGptOss
          ? {
              providerOptions: {
                groq: {
                  reasoningEffort: 'low',
                },
              },
            }
          : {}),
      });

      if (text && text.trim().length > 0) {
        return { text, model: modelId };
      }
      lastError = new Error(`Model ${modelId} returned an empty response`);
    } catch (error) {
      lastError = error;
      console.warn(`[freeplix] Groq model "${modelId}" failed, trying fallback if available:`, error);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('All configured Groq models failed to generate a response');
}
