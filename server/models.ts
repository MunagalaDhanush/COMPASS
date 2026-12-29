import { createGoogle } from '@ai-sdk/google';
import type { LanguageModel } from 'ai';

/** `free` marks a plan where the service may use and read what it is sent. The app then warns before sending. */
export type Model = { name: string; language: LanguageModel; free: boolean };
/** Returns null when no key is set, and the app then works without AI. */
export function model(env: NodeJS.ProcessEnv = process.env): Model | null {
  if (!env.GEMINI_API_KEY) return null;
  const id = env.ANSWER_MODEL || 'gemini-3.5-flash-lite';
  return { name: `${id} on Google Gemini`, language: createGoogle({ apiKey: env.GEMINI_API_KEY })(id), free: env.GEMINI_PAID !== 'true' };
}
