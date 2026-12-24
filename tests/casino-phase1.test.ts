import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ServerCasinoControlEngine } from '../serverCasinoEngine';
import {
  applyDemoRoundSettlement,
  getOrCreateDemoWallet,
  getPlayerCasinoHistory,
  refillDemoWallet,
} from '../serverCasinoNeon';

async function runPhase1Tests() {
  console.log('=== SwariBet Casino Phase 1 Integration Tests (First 5 Games) ===');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swaribet-phase1-'));
  const engine = new ServerCasinoControlEngine(tmpDir);
  const phase1Games = [
    'lucky-777-fruit',
    'plinko',
    'mega-wheel',
    'keno-80',
    'safari-scratch',
  ];

  // 1. Verify all 5 Phase 1 games generate CSPRNG outcomes + SHA-256 rngProofHash
  for (const gameId of phase1Games) {
    const betParams =
      gameId === 'keno-80'
        ? { spots: [3, 14, 27, 42, 65] }
        : gameId === 'plinko'
        ? { risk: 'medium' }
        : gameId === 'mega-wheel'
        ? { bets: { '1.1': 50, '2': 50 } }
        : {};
    const stake = gameId === 'mega-wheel' ? 100 : 50;
    const res = engine.evaluateAuthoritativeSingleRound(gameId, stake, betParams);
    assert.equal(res.ok, true, `${gameId} should succeed`);
    assert.ok(res.rngProofHash && res.rngProofHash.length >= 16, `${gameId} has SHA-256 proof hash`);
    assert.ok(res.payout >= 0, `${gameId} payout is non-negative`);

    if (gameId === 'keno-80') {
      const drawn = res.outcome.drawn as number[];
      assert.equal(drawn.length, 20, 'Keno draws exactly 20 unique balls');
      assert.equal(new Set(drawn).size, 20, 'Keno drawn balls have zero duplicates');
      assert.ok(drawn.every((n) => n >= 1 && n <= 80), 'Keno numbers in 1..80');
    }
    if (gameId === 'safari-scratch') {
      const cells = res.outcome.cells as Array<{ id: string }>;
      assert.equal(cells.length, 9, 'Scratch card grid has 9 cells');
    }
    if (gameId === 'plinko') {
      const bucket = Number(res.outcome.bucketIndex);
      assert.ok(bucket >= 0 && bucket <= 10, 'Plinko bucket index in 0..10');
    }
    if (gameId === 'mega-wheel') {
      const seg = Number(res.outcome.segmentIndex);
      assert.ok(seg >= 0 && seg < 24, 'Mega wheel segment in 0..23');
    }
  }
  console.log('✓ CSPRNG evaluation passed for Lucky 777 Fruit, Plinko, Mega Wheel, Neon Keno 80, Safari Gold Scratch');

  // 2. Admin Disable / Enable enforcement check
  engine.updateSettings({ pausedGames: ['keno-80'] });
  const pausedRes = engine.evaluateAuthoritativeSingleRound('keno-80', 50, { spots: [1, 2, 3] });
  assert.equal(pausedRes.ok, false, 'Disabled game must be rejected');
  assert.equal('paused' in pausedRes ? pausedRes.paused : false, true, 'Disabled game reports paused=true');

  engine.updateSettings({ pausedGames: [] });
  const reenabledRes = engine.evaluateAuthoritativeSingleRound('keno-80', 50, { spots: [1, 2, 3] });
  assert.equal(reenabledRes.ok, true, 'Re-enabled game accepts rounds again');
  console.log('✓ Admin game enable/disable enforcement verified');

  // 3. Demo Wallet & History persistence lifecycle
  const testPlayerKey = `test_phase1_${Date.now()}`;
  const wallet0 = await getOrCreateDemoWallet(testPlayerKey, 'Phase1Tester');
  assert.equal(wallet0.balance, 10000, 'New demo wallet starts at 10,000 DEMO');

  const settled = await applyDemoRoundSettlement({
    playerKey: testPlayerKey,
    displayName: 'Phase1Tester',
    gameId: 'keno-80',
    gameTitle: 'Neon Keno 80',
    engine: 'keno',
    stake: 100,
    payout: 250,
    multiplier: 2.5,
    outcomeSummary: 'Matched 3/5 balls',
    rngProofHash: 'abc123def456',
  });
  assert.equal(settled.ok, true);
  assert.equal(settled.wallet?.balance, 10150, 'Balance adjusted accurately (+150 net)');

  const history = await getPlayerCasinoHistory(testPlayerKey, 10);
  assert.ok(history.length >= 1, 'History record stored');
  assert.equal(history[0].gameId, 'keno-80');

  // Drain & Refill check
  await applyDemoRoundSettlement({
    playerKey: testPlayerKey,
    gameId: 'safari-scratch',
    gameTitle: 'Safari Gold Scratch',
    engine: 'scratch',
    stake: 5000,
    payout: 0,
    multiplier: 0,
    outcomeSummary: 'No 3-of-a-kind match',
    rngProofHash: 'feedbeef',
  });
  const refilled = await refillDemoWallet(testPlayerKey, 'Phase1Tester');
  assert.equal(refilled.balance, 10000, 'Refill restores demo balance to 10,000 DEMO');
  console.log('✓ Demo wallet settlement, history logging & refill lifecycle verified');
}

runPhase1Tests()
  .then(() => {
    console.log('ALL PHASE 1 TESTS PASSED');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Phase 1 test failed:', err);
    process.exit(1);
  });
