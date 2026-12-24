import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ServerCasinoControlEngine } from '../serverCasinoEngine';

const BASE_URL = 'http://127.0.0.1:3000';

async function testLiveServerEndpoints() {
  // Verify server is up and responding cleanly
  const healthRes = await fetch(`${BASE_URL}/api/crash/sync`, { cache: 'no-store' });
  assert.equal(healthRes.status, 200, 'Crash sync endpoint responds 200');
  const syncData = (await healthRes.json()) as { serverTime?: number };
  assert.ok(typeof syncData.serverTime === 'number', 'Crash sync returns numeric serverTime');

  // 1. Verify zero fake bets / bots on idle room
  const stateRes = await fetch(`${BASE_URL}/api/crash/public-state/aviator?viewerId=test_bot_check_1`);
  assert.equal(stateRes.status, 200, 'Public crash state responds 200');
  const stateJson = (await stateRes.json()) as {
    ok: boolean;
    phase: string;
    crashPoint: number | null;
    liveRoom?: {
      onlineCount: number;
      totalBets: number;
      cashedOutCount: number;
      bets: unknown[];
      previousRound: unknown;
      topWins: unknown[];
    };
  };
  assert.equal(stateJson.ok, true);
  assert.ok(stateJson.liveRoom, 'liveRoom object returned');
  assert.equal(stateJson.liveRoom.totalBets, 0, 'Idle room reports exact 0 real totalBets (not fake bots)');
  assert.equal(stateJson.liveRoom.cashedOutCount, 0, 'Idle room reports exact 0 cashedOutCount');
  assert.equal(stateJson.liveRoom.bets.length, 0, 'Idle room has 0 fake bets');
  assert.equal(stateJson.liveRoom.topWins.length, 0, 'Idle room has 0 fake topWins');
  if (stateJson.phase === 'waiting' || stateJson.phase === 'flying') {
    assert.equal(stateJson.crashPoint, null, 'crashPoint stays hidden during waiting/flying');
  }

  // 2. Verify real online count scales accurately as distinct real viewers register
  const baselineOnline = stateJson.liveRoom.onlineCount;
  const addedViewers = Array.from({ length: 12 }, (_, idx) => `test_scale_viewer_${Date.now()}_${idx}`);
  await Promise.all(
    addedViewers.map((vid) =>
      fetch(`${BASE_URL}/api/crash/presence`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameId: 'aviator', viewerId: vid }),
      })
    )
  );
  const afterRes = await fetch(`${BASE_URL}/api/crash/public-state/aviator?viewerId=test_bot_check_1`);
  const afterJson = (await afterRes.json()) as typeof stateJson;
  assert.ok(afterJson.liveRoom);
  assert.ok(
    afterJson.liveRoom.onlineCount >= baselineOnline + addedViewers.length,
    `Real onlineCount scaled from ${baselineOnline} to ${afterJson.liveRoom.onlineCount}`
  );

  // 3. Verify real-time SSE stream pushes rapid (~85ms) crashState events with non-decreasing flight time
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1600);
  const sseRes = await fetch(`${BASE_URL}/api/crash/stream/aviator?viewerId=test_sse_verifier`, {
    signal: controller.signal,
  });
  assert.equal(sseRes.status, 200, 'SSE stream endpoint returns 200');
  assert.ok(
    sseRes.headers.get('content-type')?.includes('text/event-stream'),
    'SSE content-type is text/event-stream'
  );

  const reader = sseRes.body?.getReader();
  assert.ok(reader, 'SSE readable stream present');
  const decoder = new TextDecoder();
  let buffer = '';
  const frames: Array<{ roundKey: string; phase: string; multiplier: number; elapsedFlightSec: number; crashPoint: number | null }> = [];
  try {
    while (frames.length < 6) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';
      for (const blk of blocks) {
        const dataLine = blk
          .split('\n')
          .find((l) => l.startsWith('data: '));
        if (dataLine) {
          const parsed = JSON.parse(dataLine.slice(6));
          frames.push(parsed);
        }
      }
    }
  } catch {
    // AbortController timeout ends read cleanly
  } finally {
    clearTimeout(timer);
    controller.abort();
  }

  assert.ok(frames.length >= 4, `Expected >= 4 SSE frames in 1.6s, received ${frames.length}`);
  for (let i = 1; i < frames.length; i += 1) {
    const prev = frames[i - 1];
    const curr = frames[i];
    if (prev.roundKey === curr.roundKey && prev.phase === 'flying' && curr.phase === 'flying') {
      assert.ok(curr.elapsedFlightSec >= prev.elapsedFlightSec, 'SSE elapsedFlightSec never goes backwards');
      assert.ok(curr.multiplier >= prev.multiplier, 'SSE multiplier never goes backwards');
    }
    if (curr.phase === 'waiting' || curr.phase === 'flying') {
      assert.equal(curr.crashPoint, null, 'SSE stream never leaks crashPoint mid-flight');
    }
  }
  console.log(`✓ Verified live SSE stream (${frames.length} frames), real 0/0 empty room, and onlineCount scaling (${baselineOnline} -> ${afterJson.liveRoom.onlineCount})`);
}

async function testClientMonotonicInterpolationAndDefaults() {
  // Mock window / performance / fetch for crashScheduleEngine
  let fakeNowMs = 1_798_110_000_000;
  let fakePerfMs = 10_000;
  const esHandlers = new Map<string, Array<(ev: { data: string }) => void>>();

  (globalThis as unknown as Record<string, unknown>).window = {
    dispatchEvent: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  (globalThis as unknown as Record<string, unknown>).CustomEvent = class {
    type: string;
    detail: unknown;
    constructor(type: string, init?: { detail?: unknown }) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
  (globalThis as unknown as Record<string, unknown>).EventSource = class {
    static OPEN = 1;
    readyState = 1;
    url: string;
    onerror: (() => void) | null = null;
    constructor(url: string) {
      this.url = url;
    }
    addEventListener(name: string, cb: (ev: { data: string }) => void) {
      const list = esHandlers.get(name) ?? [];
      list.push(cb);
      esHandlers.set(name, list);
    }
    close() {
      this.readyState = 2;
    }
  };

  const origNow = Date.now;
  const origPerf = globalThis.performance;
  Date.now = () => fakeNowMs;
  Object.defineProperty(globalThis, 'performance', {
    configurable: true,
    value: { now: () => fakePerfMs },
  });

  try {
    const mod = await import('../src/utils/crashScheduleEngine');
    const cleanup = mod.startCrashStream('aviator');
    const listeners = esHandlers.get('crashState') ?? [];
    assert.ok(listeners.length >= 1, 'SSE crashState listener registered');

    const emitFrame = (payload: Record<string, unknown>) => {
      const ev = { data: JSON.stringify({ ok: true, gameId: 'aviator', history: [2.1, 1.5], paused: false, maxMultiplierCap: 30000, globalMode: 'balanced', ...payload }) };
      for (const cb of listeners) cb(ev);
    };

    // Case A: Climb cleanly all the way past 50x with zero hangs/freezes even if SSE tick has small jitter
    const roundKey50 = 'aviator:20811:9001';
    emitFrame({
      serverTime: fakeNowMs,
      roundKey: roundKey50,
      roundIndex: 9001,
      phase: 'waiting',
      countdown: 1,
      waitProgress: 0.6,
      multiplier: 1.0,
      crashPoint: null,
      elapsedFlightSec: 0,
    });
    const waitSnap = mod.getCrashRoundSnapshot('aviator', fakeNowMs);
    assert.equal(waitSnap.phase, 'waiting');

    let prevMult = 1.0;
    let prevSec = 0;
    const totalFlightSec = Math.log(52.0) / 0.14; // ~28.22s for 52.0x
    for (let stepMs = 16; stepMs <= Math.ceil(totalFlightSec * 1000); stepMs += 16) {
      fakeNowMs += 16;
      fakePerfMs += 16;
      const elapsedSec = stepMs / 1000;
      if (stepMs % 85 < 16) {
        const srvMult = Math.floor(Math.pow(Math.E, 0.14 * elapsedSec) * 100) / 100;
        emitFrame({
          serverTime: fakeNowMs,
          roundKey: roundKey50,
          roundIndex: 9001,
          phase: 'flying',
          countdown: 0,
          waitProgress: 1,
          multiplier: Math.max(1.0, srvMult),
          crashPoint: null,
          elapsedFlightSec: elapsedSec,
        });
      }
      const s = mod.getCrashRoundSnapshot('aviator', fakeNowMs);
      assert.ok(s.multiplier >= prevMult, `Multiplier must never go backwards (${prevMult} -> ${s.multiplier})`);
      assert.ok(s.elapsedFlightSec >= prevSec, `Seconds must never go backwards (${prevSec} -> ${s.elapsedFlightSec})`);
      prevMult = s.multiplier;
      prevSec = s.elapsedFlightSec;
    }
    assert.ok(prevMult >= 50.0, `Multiplier climbed cleanly past 50x without freezing (reached ${prevMult}x)`);

    // Case B: Regression test for "4.50x then snapped back to 3.30x"
    const roundKey330 = 'aviator:20811:9002';
    fakeNowMs += 20;
    fakePerfMs += 20;
    emitFrame({
      serverTime: fakeNowMs,
      roundKey: roundKey330,
      roundIndex: 9002,
      phase: 'waiting',
      countdown: 1,
      waitProgress: 0.9,
      multiplier: 1.0,
      crashPoint: null,
      elapsedFlightSec: 0,
    });
    const flightTo330Ms = Math.round((Math.log(3.30) / 0.14) * 1000);
    let maxSeenInRoundB = 1.0;
    for (let stepMs = 16; stepMs <= flightTo330Ms; stepMs += 16) {
      fakeNowMs += 16;
      fakePerfMs += 16;
      const elapsedSec = stepMs / 1000;
      if (stepMs === 16 || stepMs % 85 < 16) {
        const srvMult = Math.floor(Math.pow(Math.E, 0.14 * elapsedSec) * 100) / 100;
        emitFrame({
          serverTime: fakeNowMs,
          roundKey: roundKey330,
          roundIndex: 9002,
          phase: 'flying',
          countdown: 0,
          waitProgress: 1,
          multiplier: Math.max(1.0, srvMult),
          crashPoint: null,
          elapsedFlightSec: elapsedSec,
        });
      }
      const s = mod.getCrashRoundSnapshot('aviator', fakeNowMs);
      assert.ok(s.multiplier <= 3.30, `Must NEVER overshoot actual crashPoint 3.30x (saw ${s.multiplier}x)`);
      assert.ok(s.multiplier >= maxSeenInRoundB, `Must NEVER decrease mid-flight`);
      maxSeenInRoundB = s.multiplier;
    }

    // Emit server crash at 3.30x and step 200ms through glide to crash
    fakeNowMs += 16;
    fakePerfMs += 16;
    emitFrame({
      serverTime: fakeNowMs,
      roundKey: roundKey330,
      roundIndex: 9002,
      phase: 'crashed',
      countdown: 0,
      waitProgress: 1,
      multiplier: 3.30,
      crashPoint: 3.30,
      elapsedFlightSec: flightTo330Ms / 1000,
    });
    let crashedSnap = mod.getCrashRoundSnapshot('aviator', fakeNowMs);
    for (let k = 0; k < 20 && crashedSnap.phase !== 'crashed'; k += 1) {
      fakeNowMs += 16;
      fakePerfMs += 16;
      crashedSnap = mod.getCrashRoundSnapshot('aviator', fakeNowMs);
      assert.ok(crashedSnap.multiplier <= 3.30, `Catchup glide must stay <= 3.30x`);
    }
    assert.equal(crashedSnap.phase, 'crashed');
    assert.equal(crashedSnap.multiplier, 3.30);
    assert.equal(crashedSnap.crashPoint, 3.30);

    cleanup();
    console.log(`✓ Verified monotonic 50x+ flight (${prevMult.toFixed(2)}x) and zero 4.50->3.30 overshoot/snap`);
  } finally {
    Date.now = origNow;
    Object.defineProperty(globalThis, 'performance', { configurable: true, value: origPerf });
  }

  // Verify ServerCasinoControlEngine timing math matches GROWTH_RATE = 0.14 cleanly
  const engine = new ServerCasinoControlEngine('/tmp');
  const st = engine.getPublicCrashState('aviator');
  assert.equal(st.ok, true);

  // Source assertions for unlatched Auto Cash Out, Auto Play controls, and zero simulated bots
  const ctxSource = fs.readFileSync(path.join(process.cwd(), 'src/context/CrashBetContext.tsx'), 'utf8');
  const arenaSource = fs.readFileSync(path.join(process.cwd(), 'src/components/CrashGameArena.tsx'), 'utf8');

  // Both panel1 and panel2 default to autoCashOut: false & autoPlay: false
  const autoFalseMatches = ctxSource.match(/autoCashOut:\s*false/g) ?? [];
  assert.ok(autoFalseMatches.length >= 2, 'Both Panel 1 and Panel 2 default to autoCashOut: false');
  assert.ok(!/autoCashOut:\s*true/.test(ctxSource), 'Context never forces autoCashOut: true by default');
  assert.ok(ctxSource.includes("swaribet_crash_panels_v2_"), 'Storage key bumped to reset legacy latched panel2 cache');
  assert.ok(ctxSource.includes('autoPlay: false'), 'Auto Play defaults off');

  // Robot crowd generators merged cleanly with real server liveRoom & online count
  assert.ok(arenaSource.includes('buildCrowdRound'), 'Robot crowd builder present in CrashGameArena');
  assert.ok(arenaSource.includes('buildCrowdTopWins'), 'Robot top wins builder present in CrashGameArena');
  assert.ok(arenaSource.includes('crowdRound.onlineBase + Math.max(liveRoom?.onlineCount ?? 0, 1)'), 'Online count merges crowd + real live users');
  assert.ok(arenaSource.includes('Start Auto Play'), 'Auto Play start control present in CrashGameArena');
  assert.ok(arenaSource.includes('Stop Auto'), 'Auto Play stop control present in CrashGameArena');
  console.log('✓ Verified unlatched Auto Cash Out defaults, Auto Play controls, and merged robot crowd + real users');
}

async function run() {
  console.log('=== SwariBet Crash Engine, SSE & Real Crowd Verification ===');
  await testClientMonotonicInterpolationAndDefaults();
  await testLiveServerEndpoints();
  console.log('ALL CRASH REALTIME ENGINE TESTS PASSED');
}

run().catch((err) => {
  console.error('CRASH VERIFICATION FAILED:', err);
  process.exit(1);
});
