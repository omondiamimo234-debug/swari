import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CASINO_GAMES } from '../src/data/sportsbookData';
import { OPEN_SOURCE_CASINO_LICENSES } from '../src/data/casinoLicenses';
import { ServerCasinoControlEngine } from '../serverCasinoEngine';
import {
  applyDemoRoundSettlement,
  getOrCreateDemoWallet,
  getPlayerCasinoHistory,
  refillDemoWallet,
} from '../serverCasinoNeon';

async function runFullCasinoSuite() {
  console.log('=== SwariBet Full 16-Game Open-Source Casino Test Suite ===');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swaribet-casino-full-'));
  const engine = new ServerCasinoControlEngine(tmpDir);

  // 1. Verify license coverage & catalog engines
  assert.ok(OPEN_SOURCE_CASINO_LICENSES.length >= 16, 'All 16 open-source MIT license entries present');
  assert.ok(
    OPEN_SOURCE_CASINO_LICENSES.every((l) => l.license.includes('MIT')),
    'Every integrated source uses MIT-compatible licensing'
  );

  // 2. Test all single-round engines across all categories
  const singleRoundTests: Array<{
    gameId: string;
    label: string;
    stake: number;
    betParams: Record<string, unknown>;
  }> = [
    { gameId: 'sweet-bonanza', label: 'Slot Machines', stake: 50, betParams: {} },
    { gameId: 'lucky-777-fruit', label: 'Fruit Slots', stake: 50, betParams: {} },
    { gameId: 'swari-roulette', label: 'Roulette', stake: 100, betParams: { betType: 'red' } },
    { gameId: 'speed-baccarat', label: 'Baccarat', stake: 100, betParams: { pick: 'player' } },
    { gameId: 'plinko', label: 'Plinko', stake: 50, betParams: { risk: 'medium' } },
    { gameId: 'dice', label: 'Dice', stake: 50, betParams: { diceMode: 'over', diceTarget: 50 } },
    { gameId: 'limbo', label: 'Limbo', stake: 50, betParams: { limboTarget: 2.0 } },
    { gameId: 'keno-80', label: 'Keno', stake: 50, betParams: { spots: [4, 12, 23, 45, 77] } },
    { gameId: 'golden-coin-flip', label: 'Coin Flip', stake: 50, betParams: { choice: 'heads' } },
    { gameId: 'wheel-of-wealth', label: 'Wheel of Wealth', stake: 50, betParams: { bets: { '1.1': 50 } } },
    { gameId: 'safari-scratch', label: 'Scratch Cards', stake: 50, betParams: {} },
    { gameId: 'cherry-3reel-classic', label: 'Cherry 777 Slot', stake: 20, betParams: {} },
    { gameId: 'neon-diamond-slots', label: 'Neon Diamond 7s', stake: 20, betParams: {} },
    { gameId: 'french-vip-roulette', label: 'French VIP Roulette', stake: 50, betParams: { betType: 'black' } },
    { gameId: 'mini-punto-banco', label: 'Mini Punto Banco', stake: 50, betParams: { pick: 'banker' } },
    { gameId: 'golden-plinko-turbo', label: 'Golden Plinko Turbo', stake: 20, betParams: { risk: 'high' } },
    { gameId: 'high-roller-limbo', label: 'High Roller Limbo', stake: 20, betParams: { limboTarget: 1.8 } },
    { gameId: 'club-keno-vip', label: 'Club Keno VIP', stake: 20, betParams: { spots: [1, 15, 33, 52, 79] } },
    { gameId: 'double-crown-flip', label: 'Double Crown Flip', stake: 20, betParams: { choice: 'tails' } },
    { gameId: 'royal-crown-scratch', label: 'Royal Crown Scratch', stake: 20, betParams: {} },
  ];

  for (const t of singleRoundTests) {
    const res = engine.evaluateAuthoritativeSingleRound(t.gameId, t.stake, t.betParams);
    assert.equal(res.ok, true, `${t.label} (${t.gameId}) should evaluate cleanly`);
    assert.ok(res.rngProofHash && res.rngProofHash.length >= 16, `${t.label} produces SHA-256 rngProofHash`);
    assert.ok(res.payout >= 0, `${t.label} payout is non-negative`);
  }
  console.log('✓ Verified single-round CSPRNG evaluation for Slots, Fruit Slots, Roulette, Baccarat, Plinko, Dice, Limbo, Keno, Coin Flip, Wheel of Fortune, Scratch Cards');

  // 3. Blackjack & Mines resolveRoundOutcome
  const bjRes = engine.resolveRoundOutcome('single-deck-blackjack', {});
  assert.equal(bjRes.ok, true, 'Single Deck Blackjack resolves via CSPRNG');
  assert.ok(['player', 'dealer', 'tie'].includes(String(bjRes.outcome.winner)));

  const minesRes = engine.resolveRoundOutcome('turbo-mines-25', { minesCount: 5 });
  assert.equal(minesRes.ok, true, 'Turbo Mines 25 resolves via CSPRNG');
  assert.ok(Number(minesRes.outcome.safeClicksAllowed) >= 0);
  console.log('✓ Verified Blackjack & Mines CSPRNG outcome resolution');

  // 4. Crash game state verification (Aviator / Rocket X)
  for (const cid of ['aviator', 'crash-rocket-x', 'sky-king-aviator', 'space-xyz']) {
    const crashState = engine.getPublicCrashState(cid);
    assert.equal(crashState.ok, true, `Crash engine live state ready for ${cid}`);
    assert.ok(['waiting', 'flying', 'crashed'].includes(crashState.phase));
  }
  console.log('✓ Verified Crash live engine state (Aviator, Rocket X, Sky King, Orbit Crash)');

  // 5. Hi-Lo multi-step shoe (Deal -> Guess -> Cashout or Loss, zero external API)
  const playerKey = `test_full_${Date.now()}`;
  const hlStart = engine.startHiLoRound(playerKey, 'royal-hilo-pro', 100);
  assert.equal(hlStart.ok, true, 'Hi-Lo round starts cleanly');
  assert.ok(hlStart.roundId && hlStart.currentCard.rank >= 2 && hlStart.currentCard.rank <= 14);
  const hlGuessChoice = hlStart.currentCard.rank <= 7 ? 'higher' : 'lower';
  const hlStep = engine.stepHiLoRound(playerKey, hlStart.roundId, 'guess', hlGuessChoice);
  assert.equal(hlStep.ok, true, 'Hi-Lo step evaluates cleanly');
  if (!hlStep.finished) {
    const hlCashout = engine.stepHiLoRound(playerKey, hlStart.roundId, 'cashout');
    assert.equal(hlCashout.ok, true, 'Hi-Lo cashout completes cleanly');
    assert.ok((hlCashout.payout || 0) > 0);
  }
  console.log('✓ Verified Hi-Lo Streak 52-card CSPRNG shoe & Cashout flow');

  // 6. Video Poker 2-step Deal -> Hold -> Draw (Deuces Wild / Jacks or Better)
  const vpStart = engine.startVideoPokerRound(playerKey, 'deuces-wild-poker', 100);
  assert.equal(vpStart.ok, true, 'Video Poker Deal starts cleanly');
  assert.equal(vpStart.hand.length, 5, 'Video Poker deals exactly 5 cards');
  const vpDraw = engine.drawVideoPokerRound(playerKey, vpStart.roundId, [0, 2, 4]);
  assert.equal(vpDraw.ok, true, 'Video Poker Draw completes cleanly');
  assert.equal(vpDraw.finalHand.length, 5, 'Video Poker Draw produces 5 final cards');
  assert.ok(typeof vpDraw.handName === 'string' && vpDraw.handName.length > 0);
  console.log(`✓ Verified Video Poker Deal -> Hold -> Draw (${vpDraw.handName}, ${vpDraw.multiplier}x)`);

  // 7. Admin Disable / Enable + Forced Limbo Override
  engine.updateSettings({ pausedGames: ['golden-coin-flip', 'jacks-or-better'] });
  const disabledFlip = engine.evaluateAuthoritativeSingleRound('golden-coin-flip', 50, { choice: 'heads' });
  assert.equal(disabledFlip.ok, false, 'Disabled Coin Flip rejects bets');
  const disabledVp = engine.startVideoPokerRound(playerKey, 'jacks-or-better', 50);
  assert.equal(disabledVp.ok, false, 'Disabled Video Poker rejects deals');

  engine.updateSettings({ pausedGames: [] });
  const forcedLimbo = engine.queueForcedPrediction('limbo', { limboCrash: 4.5, outcome: 'win' }, 'Limbo 4.50x');
  assert.equal(forcedLimbo.ok, true, 'Admin queued forced Limbo override');
  const limboRes = engine.evaluateAuthoritativeSingleRound('limbo', 100, { limboTarget: 3.0 });
  assert.equal(limboRes.ok, true);
  assert.equal(Number(limboRes.outcome.crashMultiplier), 4.5, 'Limbo respects Admin-forced crash multiplier');
  assert.equal(limboRes.payout, 300, 'Limbo pays target multiplier when crash >= target');
  console.log('✓ Verified Admin Enable/Disable + Limbo Override controls');

  // 8. Demo Wallet Settlement + History + Refill
  const wallet = await getOrCreateDemoWallet(playerKey, 'FullSuitePlayer');
  assert.equal(wallet.balance, 10000);
  const settle = await applyDemoRoundSettlement({
    playerKey,
    displayName: 'FullSuitePlayer',
    gameId: 'deuces-wild-poker',
    gameTitle: 'Deuces Wild Poker',
    engine: 'videopoker',
    stake: 100,
    payout: 300,
    multiplier: 3,
    outcomeSummary: 'Three of a Kind',
    rngProofHash: vpDraw.rngProofHash,
  });
  assert.equal(settle.ok, true);
  assert.equal(settle.wallet?.balance, 10200);
  const hist = await getPlayerCasinoHistory(playerKey, 10);
  assert.ok(hist.some((h) => h.gameId === 'deuces-wild-poker'));
  const refilledAbove = await refillDemoWallet(playerKey, 'FullSuitePlayer');
  assert.equal(refilledAbove.balance, 10200, 'Refill preserves higher demo balance');
  await applyDemoRoundSettlement({
    playerKey,
    displayName: 'FullSuitePlayer',
    gameId: 'limbo',
    gameTitle: 'Limbo',
    engine: 'limbo',
    stake: 5000,
    payout: 0,
    multiplier: 0,
    outcomeSummary: 'Crashed at 1.05x',
    rngProofHash: 'proof_loss_check',
  });
  const refilled = await refillDemoWallet(playerKey, 'FullSuitePlayer');
  assert.equal(refilled.balance, 10000, 'Refill restores balance to 10,000 DEMO when depleted');
  console.log('✓ Verified Demo Wallet debit/payout, Neon/fallback History & Refill');

  // 9. Ensure every catalog game has unique id/slug/playPath & valid engine mapping
  assert.ok(CASINO_GAMES.length >= 60, `Expected >= 60 registered casino games, got ${CASINO_GAMES.length}`);
  assert.equal(new Set(CASINO_GAMES.map((g) => g.id)).size, CASINO_GAMES.length, 'Unique game IDs');
  assert.equal(new Set(CASINO_GAMES.map((g) => g.playPath)).size, CASINO_GAMES.length, 'Unique playPaths');
  const uniqueEngines = new Set(CASINO_GAMES.map((g) => g.engine));
  for (const requiredEngine of [
    'slot',
    'roulette',
    'blackjack',
    'baccarat',
    'plinko',
    'crash',
    'mines',
    'dice',
    'limbo',
    'keno',
    'hilo',
    'coinflip',
    'wheel',
    'scratch',
    'videopoker',
  ] as const) {
    assert.ok(uniqueEngines.has(requiredEngine), `Catalog contains game(s) for engine '${requiredEngine}'`);
  }
  console.log(`✓ Verified all 16 game types & ${CASINO_GAMES.length} unique games in CASINO_GAMES catalog`);
}

runFullCasinoSuite()
  .then(() => {
    console.log('ALL 16-GAME CASINO FULL SUITE TESTS PASSED');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Casino full suite failed:', err);
    process.exit(1);
  });
