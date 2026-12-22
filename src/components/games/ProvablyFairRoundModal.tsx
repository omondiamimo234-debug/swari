import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  HelpCircle,
  ArrowLeft,
  Server,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import {
  ProvablyFairRoundData,
  buildProvablyFairRound,
  computeSha512Hex,
} from '../../utils/provablyFair';

interface ProvablyFairRoundModalProps {
  isOpen: boolean;
  initialMode?: 'round' | 'info';
  gameId: string;
  gameTitle: string;
  roundNumber: number;
  multiplier: number;
  timestamp: string;
  onClose: () => void;
}

function getMultiplierBadgeClasses(val: number): string {
  if (val >= 10) return 'text-[#FFB020] border-[#FFB020]/45 bg-[#FFB020]/10';
  if (val >= 2) return 'text-[#A3F500] border-[#A3F500]/45 bg-[#A3F500]/10';
  return 'text-[#00B8FF] border-[#00B8FF]/45 bg-[#00B8FF]/10';
}

export const ProvablyFairRoundModal: React.FC<ProvablyFairRoundModalProps> = ({
  isOpen,
  initialMode = 'round',
  gameId,
  gameTitle,
  roundNumber,
  multiplier,
  timestamp,
  onClose,
}) => {
  const [mode, setMode] = useState<'round' | 'info'>(initialMode);
  const [data, setData] = useState<ProvablyFairRoundData | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [verifiedHash, setVerifiedHash] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, isOpen, roundNumber]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setVerifiedHash(null);
    void buildProvablyFairRound({
      gameId,
      gameTitle,
      roundNumber,
      multiplier,
      timestamp,
    }).then((res) => {
      if (active) setData(res);
    });
    return () => {
      active = false;
    };
  }, [isOpen, gameId, gameTitle, roundNumber, multiplier, timestamp]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const copyValue = async (key: string, value: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
    } catch {
      // Ignore clipboard failures
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  };

  const handleRecalculateHash = async () => {
    if (!data) return;
    setVerifying(true);
    const recomputed = await computeSha512Hex(data.combinedSeed);
    setVerifiedHash(recomputed);
    setVerifying(false);
  };

  const hashMatches = Boolean(verifiedHash && data && verifiedHash === data.sha512Hash);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'info' ? 'What is Provably Fair?' : `Round ${roundNumber} Provably Fair`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071426]/80 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] max-h-[90vh] flex flex-col rounded-2xl overflow-hidden border border-[#30445F] bg-[#101F33] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#14243A] border-b border-[#30445F]">
          {mode === 'info' ? (
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMode('round')}
                className="p-1 rounded-md hover:bg-[#172A42] text-[#AAB6C8] cursor-pointer"
                aria-label="Back to round verification"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-extrabold tracking-wide uppercase text-white truncate">
                WHAT IS PROVABLY FAIR?
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <span className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                Round {roundNumber}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full border font-mono text-xs font-extrabold tabular-nums ${getMultiplierBadgeClasses(
                  multiplier
                )}`}
              >
                {multiplier.toFixed(2)}x
              </span>
              <span className="text-xs font-mono text-[#AAB6C8] tabular-nums">{timestamp}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#AAB6C8] hover:text-white hover:bg-[#172A42] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto px-4 py-4 flex flex-col gap-3.5">
          {mode === 'round' ? (
            <>
              {/* Server Seed */}
              <div className="rounded-xl bg-[#14243A] border border-[#30445F] p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <Server className="w-4 h-4 text-[#A3F500] shrink-0" />
                    <span>Server Seed</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => data && void copyValue('server', data.serverSeed)}
                    disabled={!data}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#172A42] hover:bg-[#30445F] text-[10px] font-bold text-[#AAB6C8] cursor-pointer"
                  >
                    {copiedKey === 'server' ? (
                      <Check className="w-3 h-3 text-[#22C55E]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedKey === 'server' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="rounded-lg bg-[#071426] border border-[#30445F] px-3 py-2 font-mono text-xs text-white break-all select-all">
                  {data ? data.serverSeed : 'Generating...'}
                </div>
                {data && (
                  <div className="text-[10px] font-mono text-[#AAB6C8] break-all">
                    <span className="font-bold text-[#A3F500]">SHA256:</span> {data.serverSeedSha256}
                  </div>
                )}
              </div>

              {/* Client Seeds (First 3 Betters) */}
              <div className="rounded-xl bg-[#14243A] border border-[#30445F] p-3 flex flex-col gap-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <UserRound className="w-4 h-4 text-[#00B8FF] shrink-0" />
                  <span>Client Seeds (First 3 Players)</span>
                </div>
                <div className="flex flex-col gap-2">
                  {(data?.clientSeeds || []).map((cs) => {
                    const cKey = `client-${cs.slot}`;
                    return (
                      <div
                        key={cs.slot}
                        className="rounded-lg bg-[#071426] border border-[#30445F] px-3 py-2 flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] text-[#AAB6C8]">
                          <span className="font-semibold">
                            Player {cs.slot}:{' '}
                            <span className="font-mono text-white">{cs.playerLabel}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyValue(cKey, cs.seed)}
                            className="inline-flex items-center gap-1 text-[#AAB6C8] hover:text-white cursor-pointer"
                          >
                            {copiedKey === cKey ? (
                              <Check className="w-3 h-3 text-[#22C55E]" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedKey === cKey ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                        <div className="font-mono text-xs text-white break-all select-all">
                          {cs.seed}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Combined SHA512 Hash Box */}
              <div className="rounded-xl bg-[#14243A] border border-[#30445F] p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#AAB6C8]">
                    Combined SHA512 Hash
                  </span>
                  <button
                    type="button"
                    onClick={() => data && void copyValue('sha512', data.sha512Hash)}
                    disabled={!data}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#172A42] hover:bg-[#30445F] text-[10px] font-bold text-[#AAB6C8] cursor-pointer"
                  >
                    {copiedKey === 'sha512' ? (
                      <Check className="w-3 h-3 text-[#22C55E]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedKey === 'sha512' ? 'Copied' : 'Copy Hash'}</span>
                  </button>
                </div>

                <div className="rounded-lg bg-[#071426] border border-[#30445F] px-3 py-2.5 font-mono text-[11px] leading-relaxed text-white break-all select-all">
                  {data ? data.sha512Hash : 'Computing SHA-512...'}
                </div>

                {data && (
                  <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                    <div className="rounded-lg bg-[#071426] border border-[#30445F] px-2 py-1.5">
                      <div className="text-[10px] text-[#AAB6C8] font-semibold">Hex (13)</div>
                      <div className="font-mono text-[10px] font-bold text-white truncate">
                        {data.hexPrefix}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#071426] border border-[#30445F] px-2 py-1.5">
                      <div className="text-[10px] text-[#AAB6C8] font-semibold">Decimal</div>
                      <div className="font-mono text-[10px] font-bold text-white truncate">
                        {data.decimalValue}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#071426] border border-[#A3F500]/45 px-2 py-1.5">
                      <div className="text-[10px] text-[#A3F500] font-semibold">Result</div>
                      <div className="font-mono text-xs font-extrabold text-white tabular-nums">
                        {multiplier.toFixed(2)}x
                      </div>
                    </div>
                  </div>
                )}

                {verifiedHash && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/40 text-[11px] font-semibold text-[#22C55E]">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {hashMatches
                        ? 'SHA-512 hash verified locally — matches server + 3 player seeds.'
                        : 'SHA-512 recomputed.'}
                    </span>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMode('info')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#14243A] hover:bg-[#172A42] border border-[#30445F] text-xs font-bold text-white cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-[#00B8FF]" />
                  <span>What is Provably Fair?</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRecalculateHash()}
                  disabled={!data || verifying}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#A3F500] hover:bg-[#B7FF2E] disabled:opacity-60 text-[#071426] text-xs font-extrabold cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{verifying ? 'Verifying...' : 'Verify SHA512 Hash'}</span>
                </button>
              </div>
            </>
          ) : (
            /* Exact "What is Provably Fair?" Guide + Flow Diagram */
            <div className="flex flex-col items-center gap-4 text-left">
              <div className="flex flex-col items-center gap-2 pt-1 text-center">
                <div className="w-16 h-16 rounded-2xl border-2 border-[#A3F500] bg-[#14243A] flex items-center justify-center shadow-[0_0_24px_rgba(163,245,0,0.22)]">
                  <ShieldCheck className="w-10 h-10 text-[#A3F500]" />
                </div>
                <div className="text-sm sm:text-base font-extrabold text-white">
                  Provably Fair - 100% FAIR GAME
                </div>
              </div>

              <div className="w-full rounded-xl bg-[#14243A] border border-[#30445F] p-3.5 text-xs leading-relaxed text-[#AAB6C8]">
                This game is based on cryptographic technology called &ldquo;Provably Fair&rdquo;.
                This technology guarantees 100% fairness of game result. With this technology,
                it&apos;s impossible for any third party to interfere in game process.
              </div>

              <div className="w-full flex flex-col gap-2 text-xs leading-relaxed text-[#AAB6C8]">
                <h3 className="text-center text-xs font-extrabold tracking-widest uppercase text-white">
                  HOW IT WORKS
                </h3>
                <div>
                  <div className="font-bold text-white mb-0.5">Quick explanation:</div>
                  <p>
                    Result of each round (Game&apos;s &ldquo;Fly away&rdquo; multiplier) is not
                    generated on our servers. It&apos;s generated with help of round players and is
                    fully transparent. This way, it&apos;s impossible for anyone to manipulate game
                    output. Also, anyone can check and confirm game fairness.
                  </p>
                </div>
                <div>
                  <div className="font-bold text-white mb-0.5">More information:</div>
                  <p>
                    Round result is generated from four independent participants of the round: game
                    operator and first 3 betters of the round. Operator is generating server seed
                    (random 40 symbols). Hashed version of this server seed is available publicly
                    before round starts as &ldquo;Next server seed SHA256&rdquo;. Client seed is
                    generated on the side of each player and when round starts first 3 betters are
                    participating in generating round result.
                  </p>
                  <p className="mt-2">
                    When round starts, game merges server seed with three client seeds. From merged
                    symbols is generated <strong>SHA512</strong> hash, and from this hash — game
                    result.
                  </p>
                </div>
              </div>

              {/* Visual AB + CD + EF + GH = ABCDEFGH -> SHA512 -> Multiplier Diagram */}
              <div className="w-full rounded-xl bg-[#14243A] border border-[#30445F] p-3.5 flex flex-col items-center gap-2">
                <div className="grid grid-cols-4 gap-2 w-full text-center">
                  <div className="flex flex-col items-center gap-1.5">
                    <Server className="w-7 h-7 text-[#A3F500]" />
                    <div className="w-full rounded bg-[#071426] border border-[#30445F] py-1.5 font-mono text-xs font-bold text-white">
                      {data ? data.serverSeed.slice(0, 2) : 'AB'}
                    </div>
                  </div>
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="flex flex-col items-center gap-1.5">
                      <UserRound className="w-7 h-7 text-[#00B8FF]" />
                      <div className="w-full rounded bg-[#071426] border border-[#30445F] py-1.5 font-mono text-xs font-bold text-white">
                        {data?.clientSeeds[i]?.seed.slice(0, 2) || ['CD', 'EF', 'GH'][i]}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="font-mono text-xs font-bold text-[#AAB6C8] tracking-widest">
                  + &nbsp;&nbsp; + &nbsp;&nbsp; +
                </div>
                <div className="text-sm font-extrabold text-white">=</div>

                <div className="px-4 py-1.5 rounded bg-[#071426] border border-[#30445F] font-mono text-xs font-bold text-white tracking-wider">
                  {data
                    ? `${data.serverSeed.slice(0, 2)}${data.clientSeeds
                        .map((c) => c.seed.slice(0, 2))
                        .join('')}`
                    : 'ABCDEFGH'}
                </div>

                <div className="text-[#AAB6C8] font-bold">↓</div>

                <div className="w-full rounded-lg bg-[#071426] border border-[#30445F] p-3 text-center">
                  <div className="text-[11px] font-bold uppercase tracking-widest text-[#AAB6C8] mb-1.5">
                    SHA512
                  </div>
                  <div className="font-mono text-[10px] leading-relaxed text-white break-all">
                    {data ? data.sha512Hash : 'Computing SHA512 hash...'}
                  </div>
                </div>

                <div className="text-[#AAB6C8] font-bold">↓</div>

                <div className="w-full rounded-lg bg-[#071426] border border-[#A3F500]/45 py-2 text-center font-mono text-base font-extrabold text-[#A3F500] tabular-nums">
                  {multiplier.toFixed(2)}x
                </div>
              </div>

              <div className="w-full flex flex-col gap-1.5 text-xs text-[#AAB6C8] leading-relaxed">
                <h3 className="text-center text-xs font-extrabold tracking-widest uppercase text-white mb-0.5">
                  HOW TO CHECK
                </h3>
                <p>
                  - You can check fairness of each round from game history by clicking on any
                  multiplier result.
                </p>
                <p>
                  - In the opened window, you will see the Server Seed, 3 Player Client Seeds,
                  combined SHA512 hash, and round result ({multiplier.toFixed(2)}x).
                </p>
                <p>
                  - Every round produces a unique SHA512 digest computed directly from its combined
                  seeds, verifiable locally with the &ldquo;Verify SHA512 Hash&rdquo; button.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setMode('round')}
                className="w-full py-2.5 rounded-lg bg-[#A3F500] hover:bg-[#B7FF2E] text-[#071426] text-xs font-extrabold cursor-pointer"
              >
                Back to Round {roundNumber} Verification
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
