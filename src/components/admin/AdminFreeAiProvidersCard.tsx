import React, { useState } from 'react';
import {
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Save,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import { auth } from '../../firebase';
import { safeParseJson } from '../../utils/safeFetch';

export interface FreeAiStatus {
  anyConfigured: boolean;
  gemini: {
    configured: boolean;
    primaryModel: string;
  };
  groq: {
    configured: boolean;
    model: string;
    maskedKey: string;
  };
  openrouter: {
    configured: boolean;
    model: string;
    maskedKey: string;
  };
  activeChain: Array<{ id: string; label: string; model: string }>;
  updatedAtIso?: string;
}

type ClearableProvider = 'groq' | 'openrouter';

export const AdminFreeAiProvidersCard: React.FC<{
  freeAi?: FreeAiStatus | null;
  onUpdated: (next: FreeAiStatus) => void;
  onNotify: (ok: boolean, text: string) => void;
}> = ({ freeAi, onUpdated, onNotify }) => {
  const [groqKey, setGroqKey] = useState('');
  const [groqModel, setGroqModel] = useState('');
  const [showGroqKey, setShowGroqKey] = useState(false);

  const [openrouterKey, setOpenrouterKey] = useState('');
  const [openrouterModel, setOpenrouterModel] = useState('');
  const [showOrKey, setShowOrKey] = useState(false);

  const [saving, setSaving] = useState(false);
  const [testingTarget, setTestingTarget] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState<ClearableProvider | null>(null);
  const [clearing, setClearing] = useState<ClearableProvider | null>(null);

  const hasDraft = Boolean(
    groqKey.trim() || groqModel.trim() || openrouterKey.trim() || openrouterModel.trim()
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasDraft) {
      onNotify(false, 'Enter a Groq or OpenRouter key/model to save.');
      return;
    }
    setSaving(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const payload: Record<string, string> = {};
      if (groqKey.trim()) payload.groqApiKey = groqKey.trim();
      if (groqModel.trim()) payload.groqModel = groqModel.trim();
      if (openrouterKey.trim()) payload.openrouterApiKey = openrouterKey.trim();
      if (openrouterModel.trim()) payload.openrouterModel = openrouterModel.trim();

      const res = await fetch('/api/admin/ai-providers/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        updated?: string[];
        freeAi?: FreeAiStatus;
        error?: string;
      }>(res);
      if (!res.ok || !json?.ok) {
        onNotify(false, json?.error || 'Could not save free AI provider settings.');
        return;
      }
      setGroqKey('');
      setGroqModel('');
      setShowGroqKey(false);
      setOpenrouterKey('');
      setOpenrouterModel('');
      setShowOrKey(false);
      if (json.freeAi) onUpdated(json.freeAi);
      onNotify(
        true,
        `Saved ${json.updated?.join(', ') || 'AI provider'} securely on the server. Fallback chain updated.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async (provider: ClearableProvider) => {
    setClearing(provider);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch(`/api/admin/ai-providers/${provider}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await safeParseJson<{ ok?: boolean; freeAi?: FreeAiStatus; error?: string }>(res);
      if (!res.ok || !json?.ok) {
        onNotify(false, json?.error || `Could not clear ${provider}.`);
        return;
      }
      setConfirmClear(null);
      if (json.freeAi) onUpdated(json.freeAi);
      onNotify(true, `Cleared saved ${provider} settings.`);
    } finally {
      setClearing(null);
    }
  };

  const handleTest = async (provider?: string) => {
    const key = provider || 'chain';
    setTestingTarget(key);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/ai-providers/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(provider ? { provider } : {}),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        provider?: string;
        model?: string;
        reply?: string;
        error?: string;
      }>(res);
      if (!res.ok || !json?.ok) {
        onNotify(false, json?.error || 'AI provider test failed.');
        return;
      }
      onNotify(
        true,
        `AI test passed via ${json.provider} (${json.model}) — replied: "${json.reply || 'OK'}"`
      );
    } finally {
      setTestingTarget(null);
    }
  };

  const chainCount = freeAi?.activeChain.length ?? 0;

  return (
    <div className="rounded-xl border border-[#00B8FF]/30 bg-sky-50/70 dark:bg-[#14243A] p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
          <Cpu className="w-4 h-4 text-[#00B8FF] shrink-0" />
          <span>Gemini 3.5 Flash-Lite + Free AI Fallback (Groq &amp; OpenRouter)</span>
        </div>
        <span
          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
            chainCount > 0
              ? 'bg-[#22C55E]/15 text-[#22C55E]'
              : 'bg-[#FFB020]/15 text-[#FFB020]'
          }`}
        >
          {chainCount > 0 ? `${chainCount} Active in Chain` : 'Setup Needed'}
        </span>
      </div>

      <p className="text-[11px] text-slate-600 dark:text-[#AAB6C8] leading-relaxed">
        Autonomous notifications and all AI features use <strong>Gemini 3.5 Flash-Lite</strong> first (via your existing server key automatically), then fall back cleanly to <strong>Groq Free</strong> and <strong>OpenRouter Free</strong> if a rate limit is hit. Keys are stored privately server-side and never sent back raw.
      </p>

      {/* Active Ordered Chain */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className="font-bold text-slate-500 dark:text-[#AAB6C8] mr-1">Order:</span>
        {(freeAi?.activeChain || []).length === 0 ? (
          <span className="text-[#FFB020] font-semibold">No providers active yet</span>
        ) : (
          freeAi?.activeChain.map((step, idx) => (
            <span
              key={step.id}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] font-semibold text-slate-800 dark:text-white"
            >
              <span className="font-mono text-[#A3F500]">{idx + 1}.</span>
              <span>{step.label}</span>
              <span className="text-[#64748B] font-mono">({step.model})</span>
            </span>
          ))
        )}
      </div>

      {/* Official Free Provider Quick Links */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        {[
          {
            title: 'Groq Free API',
            sub: 'No card · Fast 100–1K/day',
            href: 'https://console.groq.com/keys',
            ready: Boolean(freeAi?.groq.configured),
          },
          {
            title: 'OpenRouter Free',
            sub: 'No card · openrouter/free',
            href: 'https://openrouter.ai/keys',
            ready: Boolean(freeAi?.openrouter.configured),
          },
        ].map((link) => (
          <a
            key={link.title}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] hover:border-[#00B8FF] transition-colors"
          >
            <div className="min-w-0">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <span className="truncate">{link.title}</span>
                {link.ready && <span className="text-[9px] font-bold uppercase text-[#22C55E]">On</span>}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-[#AAB6C8] truncate">{link.sub}</div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-[#00B8FF] shrink-0" />
          </a>
        ))}
      </div>

      {/* Write-Only Free Provider Inputs */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-900 dark:text-white">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00B8FF]" />
            Add Optional Free AI Keys (Write-Only Server Storage)
          </span>
          <span className="text-[10px] text-slate-500 dark:text-[#AAB6C8]">
            Leave any field blank to keep its saved value
          </span>
        </div>

        {/* Row 1: Groq */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
          <label className="sm:col-span-2 flex flex-col gap-1">
            <span className="font-mono text-[10px] font-bold text-slate-600 dark:text-[#AAB6C8] flex items-center justify-between gap-2">
              <span>
                GROQ_API_KEY
                {freeAi?.groq.maskedKey ? (
                  <span className="ml-1.5 text-[#22C55E]">({freeAi.groq.maskedKey})</span>
                ) : null}
              </span>
              {freeAi?.groq.configured && (
                <span className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={testingTarget !== null}
                    onClick={() => void handleTest('groq')}
                    className="text-[#00B8FF] hover:underline cursor-pointer"
                  >
                    {testingTarget === 'groq' ? 'Testing…' : 'Test'}
                  </button>
                  {confirmClear === 'groq' ? (
                    <>
                      <button
                        type="button"
                        disabled={clearing === 'groq'}
                        onClick={() => void handleClear('groq')}
                        className="text-[#EF4444] font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(null)}
                        className="text-[#AAB6C8] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear('groq')}
                      className="text-[#EF4444] hover:opacity-80 cursor-pointer"
                      title="Clear Groq"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </span>
              )}
            </span>
            <div className="relative flex items-center">
              <input
                type={showGroqKey ? 'text' : 'password'}
                autoComplete="new-password"
                value={groqKey}
                onChange={(e) => setGroqKey(e.target.value)}
                placeholder={freeAi?.groq.configured ? 'Saved — paste new Groq key to replace' : 'gsk_...'}
                className="w-full pl-3 pr-9 py-2 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
              <button
                type="button"
                onClick={() => setShowGroqKey((v) => !v)}
                aria-label="Toggle Groq key visibility"
                className="absolute right-2.5 text-[#64748B] hover:text-white cursor-pointer"
              >
                {showGroqKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-[#AAB6C8]">Groq Model</span>
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={groqModel}
              onChange={(e) => setGroqModel(e.target.value)}
              placeholder={freeAi?.groq.model || 'openai/gpt-oss-120b'}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>
        </div>

        {/* Row 2: OpenRouter Free */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
          <label className="sm:col-span-2 flex flex-col gap-1">
            <span className="font-mono text-[10px] font-bold text-slate-600 dark:text-[#AAB6C8] flex items-center justify-between gap-2">
              <span>
                OPENROUTER_API_KEY
                {freeAi?.openrouter.maskedKey ? (
                  <span className="ml-1.5 text-[#22C55E]">({freeAi.openrouter.maskedKey})</span>
                ) : null}
              </span>
              {freeAi?.openrouter.configured && (
                <span className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={testingTarget !== null}
                    onClick={() => void handleTest('openrouter')}
                    className="text-[#00B8FF] hover:underline cursor-pointer"
                  >
                    {testingTarget === 'openrouter' ? 'Testing…' : 'Test'}
                  </button>
                  {confirmClear === 'openrouter' ? (
                    <>
                      <button
                        type="button"
                        disabled={clearing === 'openrouter'}
                        onClick={() => void handleClear('openrouter')}
                        className="text-[#EF4444] font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(null)}
                        className="text-[#AAB6C8] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear('openrouter')}
                      className="text-[#EF4444] hover:opacity-80 cursor-pointer"
                      title="Clear OpenRouter"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </span>
              )}
            </span>
            <div className="relative flex items-center">
              <input
                type={showOrKey ? 'text' : 'password'}
                autoComplete="new-password"
                value={openrouterKey}
                onChange={(e) => setOpenrouterKey(e.target.value)}
                placeholder={freeAi?.openrouter.configured ? 'Saved — paste new OpenRouter key to replace' : 'sk-or-v1-...'}
                className="w-full pl-3 pr-9 py-2 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
              <button
                type="button"
                onClick={() => setShowOrKey((v) => !v)}
                aria-label="Toggle OpenRouter key visibility"
                className="absolute right-2.5 text-[#64748B] hover:text-white cursor-pointer"
              >
                {showOrKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-[#AAB6C8]">OpenRouter Model</span>
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={openrouterModel}
              onChange={(e) => setOpenrouterModel(e.target.value)}
              placeholder={freeAi?.openrouter.model || 'openrouter/free'}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <button
            type="submit"
            disabled={saving || !hasDraft}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer min-h-[36px]"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Free AI Providers</span>
          </button>

          <button
            type="button"
            disabled={testingTarget !== null || chainCount === 0}
            onClick={() => void handleTest()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00B8FF] hover:bg-[#2cc6ff] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer min-h-[36px]"
          >
            {testingTarget === 'chain' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
            <span>Test Fallback Chain</span>
          </button>
        </div>
      </form>
    </div>
  );
};
