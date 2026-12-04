import { GoogleGenAI, type Schema } from '@google/genai';
import type { LLMModelOption, LLMProviderId } from '../src/types/mentor.ts';

export interface LLMSelection {
  provider: LLMProviderId;
  model: string;
}

const MODEL_CATALOG: Array<Omit<LLMModelOption, 'available'>> = [
  {
    provider: 'gemini',
    model: 'gemini-4-hydrogen',
    label: 'Gemini 4 Flash',
    description: 'Fast, structured curriculum design, code lessons, and interviews',
  },
  {
    provider: 'gemini',
    model: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    description: 'Ultra-low latency for rapid Q&A evaluations and topic discovery',
  },
  {
    provider: 'openai',
    model: 'gpt-4o-mini',
    label: 'OpenAI GPT-4o Mini',
    description: 'Requires OPENAI_API_KEY configured in server environment',
  },
  {
    provider: 'openai',
    model: 'gpt-4o',
    label: 'OpenAI GPT-4o',
    description: 'Requires OPENAI_API_KEY configured in server environment',
  },
  {
    provider: 'anthropic',
    model: 'claude-3-5-sonnet-latest',
    label: 'Claude 3.5 Sonnet',
    description: 'Requires ANTHROPIC_API_KEY configured in server environment',
  },
  {
    provider: 'anthropic',
    model: 'claude-3-5-haiku-latest',
    label: 'Claude 3.5 Haiku',
    description: 'Requires ANTHROPIC_API_KEY configured in server environment',
  },
];

function isProviderConfigured(provider: LLMProviderId): boolean {
  if (provider === 'gemini') {
    return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  }
  if (provider === 'openai') {
    return Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 0);
  }
  if (provider === 'anthropic') {
    return Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim().length > 0);
  }
  return false;
}

export function getAvailableModels(): LLMModelOption[] {
  return MODEL_CATALOG.map((item) => ({
    ...item,
    available: isProviderConfigured(item.provider),
  }));
}

export function resolveLLMSelection(provider?: string, model?: string): LLMSelection {
  const validProviders: LLMProviderId[] = ['gemini', 'openai', 'anthropic'];
  const chosenProvider: LLMProviderId = validProviders.includes(provider as LLMProviderId)
    ? (provider as LLMProviderId)
    : 'gemini';

  const matchingModels = MODEL_CATALOG.filter((m) => m.provider === chosenProvider);
  const chosenModel =
    model && matchingModels.some((m) => m.model === model)
      ? model
      : matchingModels[0]?.model || 'gemini-4-hydrogen';

  return { provider: chosenProvider, model: chosenModel };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('ETIMEDOUT') ||
        msg.includes('fetch failed');
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function formatProviderError(provider: LLMProviderId, err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('401')) {
    return new Error(
      `${provider.toUpperCase()} authentication failed. Please verify the API key in Settings > Secrets.`
    );
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return new Error(
      `${provider.toUpperCase()} rate limit or quota exceeded. Try switching to Gemini 3.1 Flash Lite or check your billing tier in Settings > Secrets.`
    );
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return new Error(
      `Selected model is unavailable for ${provider.toUpperCase()}. Please choose another model from the selector.`
    );
  }
  return new Error(raw);
}

function extractJsonString(text: string): string {
  const cleaned = text.trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

export async function generateText(params: {
  selection: LLMSelection;
  systemInstruction: string;
  userPrompt: string;
}): Promise<string> {
  const { selection, systemInstruction, userPrompt } = params;

  try {
    return await withRetry(async () => {
      if (selection.provider === 'gemini') {
        const ai = getGeminiClient();
        const response = await ai.models.generateContent({
          model: selection.model,
          contents: userPrompt,
          config: {
            systemInstruction,
          },
        });
        const text = response.text?.trim();
        if (!text) {
          throw new Error('Model returned an empty response.');
        }
        return text;
      }

      if (selection.provider === 'openai') {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) {
          throw new Error(
            'OPENAI_API_KEY is not configured in server secrets. Switch to Gemini 4 Flash or configure OPENAI_API_KEY in Settings > Secrets.'
          );
        }
        const resp = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: selection.model,
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: userPrompt },
            ],
          }),
        });
        if (!resp.ok) {
          const errText = await resp.text();
          throw new Error(`OpenAI HTTP ${resp.status}: ${errText}`);
        }
        const data = (await resp.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (!text) throw new Error('OpenAI returned an empty response.');
        return text;
      }

      if (selection.provider === 'anthropic') {
        const apiKey = process.env.ANTHROPIC_API_KEY;
        if (!apiKey) {
          throw new Error(
            'ANTHROPIC_API_KEY is not configured in server secrets. Switch to Gemini 4 Flash or configure ANTHROPIC_API_KEY in Settings > Secrets.'
          );
        }
        const resp = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: selection.model,
            max_tokens: 4096,
            system: systemInstruction,
            messages: [{ role: 'user', content: userPrompt }],
          }),
        });
        if (!resp.ok) {
          const errText = await resp.text();
          throw new Error(`Anthropic HTTP ${resp.status}: ${errText}`);
        }
        const data = (await resp.json()) as {
          content?: Array<{ text?: string }>;
        };
        const text = data.content?.[0]?.text?.trim();
        if (!text) throw new Error('Anthropic returned an empty response.');
        return text;
      }

      throw new Error(`Unsupported provider: ${selection.provider}`);
    });
  } catch (err) {
    throw formatProviderError(selection.provider, err);
  }
}

export async function generateStructuredJSON<T>(params: {
  selection: LLMSelection;
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Schema;
}): Promise<T> {
  const { selection, systemInstruction, userPrompt, responseSchema } = params;

  try {
    return await withRetry(async () => {
      if (selection.provider === 'gemini') {
        const ai = getGeminiClient();
        const response = await ai.models.generateContent({
          model: selection.model,
          contents: userPrompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema,
          },
        });
        const raw = response.text?.trim();
        if (!raw) {
          throw new Error('Model returned an empty JSON response.');
        }
        return JSON.parse(extractJsonString(raw)) as T;
      }

      const raw = await generateText({
        selection,
        systemInstruction: `${systemInstruction} Return strictly valid JSON only with no extra commentary.`,
        userPrompt,
      });
      return JSON.parse(extractJsonString(raw)) as T;
    });
  } catch (err) {
    throw formatProviderError(selection.provider, err);
  }
}
