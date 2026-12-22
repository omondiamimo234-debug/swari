import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

export type FreeAiProviderId = 'gemini-3.5-flash-lite' | 'groq' | 'openrouter';

export type ConfigurableFreeAiProvider = 'groq' | 'openrouter';

interface StoredFreeAiConfig {
  groqApiKey?: string;
  groqModel?: string;
  openrouterApiKey?: string;
  openrouterModel?: string;
  updatedAtIso?: string;
}

export interface FreeAiAttempt {
  provider: FreeAiProviderId;
  model: string;
  ok: boolean;
  error?: string;
}

export interface FreeAiGenerateParams {
  geminiApiKey?: string;
  prompt: string;
  systemInstruction?: string;
  requireJson?: boolean;
  jsonSchema?: Record<string, unknown>;
  enableGoogleSearch?: boolean;
  maxTokens?: number;
  onlyProvider?: FreeAiProviderId;
}

export interface FreeAiGenerateResult {
  ok: boolean;
  text: string;
  provider?: FreeAiProviderId;
  model?: string;
  citations?: Array<{ title: string; url: string }>;
  attempts: FreeAiAttempt[];
  error?: string;
}

export const GEMINI_PRIMARY_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';
const GROQ_FALLBACK_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
export const DEFAULT_OPENROUTER_MODEL = 'openrouter/free';

const CONFIG_DIR = path.resolve(process.cwd(), 'private');
const CONFIG_FILE = path.join(CONFIG_DIR, 'free-ai-config.json');
const REQUEST_TIMEOUT_MS = 18000;

let cachedConfig: StoredFreeAiConfig | null = null;

function ensurePrivateDir(): void {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  }
}

function readStoredConfig(): StoredFreeAiConfig {
  if (cachedConfig) return cachedConfig;
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        cachedConfig = {
          groqApiKey: typeof parsed.groqApiKey === 'string' ? parsed.groqApiKey : undefined,
          groqModel: typeof parsed.groqModel === 'string' ? parsed.groqModel : undefined,
          openrouterApiKey: typeof parsed.openrouterApiKey === 'string' ? parsed.openrouterApiKey : undefined,
          openrouterModel: typeof parsed.openrouterModel === 'string' ? parsed.openrouterModel : undefined,
          updatedAtIso: typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : undefined,
        };
        return cachedConfig;
      }
    }
  } catch {
    // Ignore corrupt/unreadable file and fall back to env vars
  }
  cachedConfig = {};
  return cachedConfig;
}

function writeStoredConfig(next: StoredFreeAiConfig): void {
  ensurePrivateDir();
  const clean: StoredFreeAiConfig = {
    ...(next.groqApiKey ? { groqApiKey: next.groqApiKey } : {}),
    ...(next.groqModel ? { groqModel: next.groqModel } : {}),
    ...(next.openrouterApiKey ? { openrouterApiKey: next.openrouterApiKey } : {}),
    ...(next.openrouterModel ? { openrouterModel: next.openrouterModel } : {}),
    updatedAtIso: new Date().toISOString(),
  };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(clean, null, 2), { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(CONFIG_FILE, 0o600);
  } catch {
    // Best-effort on non-POSIX filesystems
  }
  cachedConfig = clean;
}

function maskSecret(val: string): string {
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return `${trimmed.slice(0, 2)}***`;
  return `${trimmed.slice(0, 4)}***${trimmed.slice(-4)}`;
}

function sanitizeModelId(raw: string, fallback: string): string {
  const cleaned = raw.trim().slice(0, 120);
  if (!cleaned) return fallback;
  if (!/^[a-zA-Z0-9._:@/-]+$/.test(cleaned)) return fallback;
  return cleaned;
}

function resolveEffectiveConfig() {
  const stored = readStoredConfig();
  return {
    groqApiKey: (stored.groqApiKey || process.env.GROQ_API_KEY || '').trim(),
    groqModel: sanitizeModelId(stored.groqModel || process.env.GROQ_MODEL || '', DEFAULT_GROQ_MODEL),
    openrouterApiKey: (stored.openrouterApiKey || process.env.OPENROUTER_API_KEY || '').trim(),
    openrouterModel: sanitizeModelId(
      stored.openrouterModel || process.env.OPENROUTER_MODEL || '',
      DEFAULT_OPENROUTER_MODEL
    ),
    updatedAtIso: stored.updatedAtIso || '',
  };
}

export function getFreeAiStatus(geminiConfigured: boolean) {
  const cfg = resolveEffectiveConfig();
  const groqReady = Boolean(cfg.groqApiKey);
  const openrouterReady = Boolean(cfg.openrouterApiKey);

  const activeChain: Array<{ id: FreeAiProviderId; label: string; model: string }> = [];
  if (geminiConfigured) {
    activeChain.push({
      id: 'gemini-3.5-flash-lite',
      label: 'Gemini 3.5 Flash-Lite',
      model: GEMINI_PRIMARY_MODEL,
    });
  }
  if (groqReady) {
    activeChain.push({ id: 'groq', label: 'Groq Free', model: cfg.groqModel });
  }
  if (openrouterReady) {
    activeChain.push({ id: 'openrouter', label: 'OpenRouter Free', model: cfg.openrouterModel });
  }

  return {
    anyConfigured: activeChain.length > 0,
    gemini: {
      configured: geminiConfigured,
      primaryModel: GEMINI_PRIMARY_MODEL,
    },
    groq: {
      configured: groqReady,
      model: cfg.groqModel,
      maskedKey: maskSecret(cfg.groqApiKey),
    },
    openrouter: {
      configured: openrouterReady,
      model: cfg.openrouterModel,
      maskedKey: maskSecret(cfg.openrouterApiKey),
    },
    activeChain,
    updatedAtIso: cfg.updatedAtIso,
  };
}

export function saveFreeAiConfig(patch: {
  groqApiKey?: string;
  groqModel?: string;
  openrouterApiKey?: string;
  openrouterModel?: string;
}): { ok: true; updated: string[] } | { ok: false; error: string } {
  const current = { ...readStoredConfig() };
  const updated: string[] = [];

  if (patch.groqApiKey !== undefined && patch.groqApiKey.trim()) {
    const val = patch.groqApiKey.trim().replace(/^['"]+|['"]+$/g, '');
    if (val.length < 16 || val.length > 260) {
      return { ok: false, error: 'Groq API key looks invalid (expected at least 16 characters).' };
    }
    current.groqApiKey = val;
    if (!updated.includes('Groq')) updated.push('Groq');
  }
  if (patch.groqModel !== undefined && patch.groqModel.trim()) {
    current.groqModel = sanitizeModelId(patch.groqModel, DEFAULT_GROQ_MODEL);
    if (!updated.includes('Groq')) updated.push('Groq');
  }

  if (patch.openrouterApiKey !== undefined && patch.openrouterApiKey.trim()) {
    const val = patch.openrouterApiKey.trim().replace(/^['"]+|['"]+$/g, '');
    if (val.length < 16 || val.length > 260) {
      return { ok: false, error: 'OpenRouter API key looks invalid (expected at least 16 characters).' };
    }
    current.openrouterApiKey = val;
    if (!updated.includes('OpenRouter')) updated.push('OpenRouter');
  }
  if (patch.openrouterModel !== undefined && patch.openrouterModel.trim()) {
    current.openrouterModel = sanitizeModelId(patch.openrouterModel, DEFAULT_OPENROUTER_MODEL);
    if (!updated.includes('OpenRouter')) updated.push('OpenRouter');
  }

  if (updated.length === 0) {
    return { ok: false, error: 'Enter a Groq or OpenRouter key/model to save.' };
  }

  writeStoredConfig(current);
  return { ok: true, updated };
}

export function clearFreeAiProvider(provider: ConfigurableFreeAiProvider): void {
  const current = { ...readStoredConfig() };
  if (provider === 'groq') {
    delete current.groqApiKey;
    delete current.groqModel;
  } else if (provider === 'openrouter') {
    delete current.openrouterApiKey;
    delete current.openrouterModel;
  }
  writeStoredConfig(current);
}

function summarizeErr(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Request failed');
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  const compact = raw.replace(/\s+/g, ' ').trim().slice(0, 140);
  if (statusMatch) {
    if (statusMatch[1] === '429') return '429 rate limit exceeded';
    if (statusMatch[1] === '503') return '503 high demand / temporarily unavailable';
    return `${statusMatch[1]}: ${compact}`;
  }
  return compact;
}

export function extractJsonObjectText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return candidate.slice(start, end + 1);
  }
  return candidate;
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<{ status: number; ok: boolean; json: unknown; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, ok: res.ok, json, text };
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(
  apiKey: string,
  params: FreeAiGenerateParams
): Promise<{ text: string; citations?: Array<{ title: string; url: string }> }> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const payload: Record<string, unknown> = {
    model: GEMINI_PRIMARY_MODEL,
    input: params.prompt,
    store: false,
    stream: false,
  };
  if (params.systemInstruction) {
    payload.system_instruction = params.systemInstruction;
  }
  if (params.enableGoogleSearch) {
    payload.tools = [{ type: 'google_search' }];
  } else if (params.requireJson) {
    payload.response_format = params.jsonSchema
      ? { type: 'text', mime_type: 'application/json', schema: params.jsonSchema }
      : { type: 'text', mime_type: 'application/json' };
  }

  const interaction = (await ai.interactions.create(
    payload as Parameters<typeof ai.interactions.create>[0]
  )) as {
    output_text?: string;
    steps?: Array<{
      content?: Array<{
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    }>;
  };

  const text = String(interaction.output_text || '').trim();
  if (!text) {
    throw new Error('Empty response from Gemini');
  }

  const citations: Array<{ title: string; url: string }> = [];
  const seen = new Set<string>();
  if (Array.isArray(interaction.steps)) {
    for (const step of interaction.steps) {
      for (const part of step.content || []) {
        for (const ann of part.annotations || []) {
          if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
            seen.add(ann.url);
            citations.push({ title: String(ann.title || ann.url).slice(0, 80), url: ann.url });
          }
        }
      }
    }
  }

  return { text, citations: citations.length ? citations : undefined };
}

function buildMessages(params: FreeAiGenerateParams) {
  const sysParts: string[] = [];
  if (params.systemInstruction) sysParts.push(params.systemInstruction);
  if (params.requireJson) {
    sysParts.push('IMPORTANT: Respond ONLY with a single valid JSON object. No markdown fences or extra prose.');
  }
  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (sysParts.length) {
    messages.push({ role: 'system', content: sysParts.join('\n\n') });
  }
  messages.push({ role: 'user', content: params.prompt });
  return messages;
}

async function callOpenAiCompatible(
  url: string,
  headers: Record<string, string>,
  model: string,
  params: FreeAiGenerateParams,
  allowJsonMode: boolean
): Promise<string> {
  const body: Record<string, unknown> = {
    model,
    messages: buildMessages(params),
    max_tokens: params.maxTokens || 700,
    temperature: params.requireJson ? 0.2 : 0.7,
  };
  if (allowJsonMode && params.requireJson) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetchJsonWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errObj = res.json as { error?: { message?: string } | string } | null;
    const msg =
      typeof errObj?.error === 'string'
        ? errObj.error
        : errObj?.error?.message || res.text.slice(0, 140);
    throw new Error(`${res.status} ${msg}`);
  }

  const data = res.json as {
    choices?: Array<{ message?: { content?: string } }>;
  } | null;
  const content = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!content) throw new Error('Empty completion response');
  return content;
}

export async function generateFreeAiText(
  params: FreeAiGenerateParams
): Promise<FreeAiGenerateResult> {
  const cfg = resolveEffectiveConfig();
  const attempts: FreeAiAttempt[] = [];
  const geminiKey = String(params.geminiApiKey || '').trim();
  const shouldTry = (id: FreeAiProviderId) => !params.onlyProvider || params.onlyProvider === id;

  // 1. Gemini 3.5 Flash-Lite (Primary)
  if (shouldTry('gemini-3.5-flash-lite') && geminiKey) {
    try {
      const result = await callGemini(geminiKey, params);
      attempts.push({ provider: 'gemini-3.5-flash-lite', model: GEMINI_PRIMARY_MODEL, ok: true });
      return {
        ok: true,
        text: params.requireJson ? extractJsonObjectText(result.text) : result.text,
        provider: 'gemini-3.5-flash-lite',
        model: GEMINI_PRIMARY_MODEL,
        citations: result.citations,
        attempts,
      };
    } catch (err) {
      attempts.push({
        provider: 'gemini-3.5-flash-lite',
        model: GEMINI_PRIMARY_MODEL,
        ok: false,
        error: summarizeErr(err),
      });
    }
  }

  // 2. Groq Free Tier
  if (shouldTry('groq') && cfg.groqApiKey) {
    const modelsToTry = [cfg.groqModel];
    for (const candidate of GROQ_FALLBACK_MODELS) {
      if (!modelsToTry.includes(candidate) && modelsToTry.length < 2) {
        modelsToTry.push(candidate);
      }
    }
    for (const m of modelsToTry) {
      try {
        const text = await callOpenAiCompatible(
          'https://api.groq.com/openai/v1/chat/completions',
          { Authorization: `Bearer ${cfg.groqApiKey}` },
          m,
          params,
          Boolean(params.requireJson)
        );
        attempts.push({ provider: 'groq', model: m, ok: true });
        return {
          ok: true,
          text: params.requireJson ? extractJsonObjectText(text) : text,
          provider: 'groq',
          model: m,
          attempts,
        };
      } catch (err) {
        attempts.push({ provider: 'groq', model: m, ok: false, error: summarizeErr(err) });
      }
    }
  }

  // 3. OpenRouter Free (:free auto router)
  if (shouldTry('openrouter') && cfg.openrouterApiKey) {
    try {
      const text = await callOpenAiCompatible(
        'https://openrouter.ai/api/v1/chat/completions',
        {
          Authorization: `Bearer ${cfg.openrouterApiKey}`,
          'HTTP-Referer': process.env.APP_URL || 'https://swaribet.com',
          'X-Title': 'SwariBet',
        },
        cfg.openrouterModel,
        params,
        false
      );
      attempts.push({ provider: 'openrouter', model: cfg.openrouterModel, ok: true });
      return {
        ok: true,
        text: params.requireJson ? extractJsonObjectText(text) : text,
        provider: 'openrouter',
        model: cfg.openrouterModel,
        attempts,
      };
    } catch (err) {
      attempts.push({
        provider: 'openrouter',
        model: cfg.openrouterModel,
        ok: false,
        error: summarizeErr(err),
      });
    }
  }

  if (attempts.length === 0) {
    return {
      ok: false,
      text: '',
      attempts,
      error: params.onlyProvider
        ? `${params.onlyProvider} is not configured yet.`
        : 'No AI provider is configured. Add a Groq or OpenRouter free key in Admin AI Providers, or set GEMINI_API_KEY on the server.',
    };
  }

  const summary = attempts
    .map((a) => `${a.provider}: ${a.error || 'failed'}`)
    .join(' | ')
    .slice(0, 320);

  return {
    ok: false,
    text: '',
    attempts,
    error: `All configured AI providers failed (${summary})`,
  };
}
