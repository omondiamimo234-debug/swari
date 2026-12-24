# SwariBet Open-Source Casino Integrations & License Notices

All 16 SwariBet Casino game types use commercial-use-compatible **MIT License** open-source game logic and HTML5/Canvas/React mechanics integrated directly into the repository. **Zero third-party paid casino APIs, external card/game APIs, or proprietary assets are called.**

## 1. Integrated Open-Source Repositories (MIT License)

| SwariBet Game / Engine | Original GitHub Repository | Author / Year | License | Integration & Cleanups |
|---|---|---|---|---|
| **Video Slots** (`SlotMachineArena`) | https://github.com/johakr/html5-slot-machine | Johannes Kronmüller (2017) | MIT | Integrated staggered 5-reel HTML5 spin-blur animation; removed Star Wars SVG assets and replaced with SwariBet custom icons. |
| **Lucky 777 Classic Fruit** (`SlotMachineArena`) | https://github.com/Danziger/slotjs | Daniel Gámez Franco (2018-2020) | MIT | Adapted classic 3/5-reel fruit & 777 slot payline cadence with server-side CSPRNG outcomes. |
| **European & Lightning Roulette** (`RouletteArena`) | https://github.com/Kira-NT/VanillaRoulette | Kir_Antipov (2019) | MIT | Adapted European 37-pocket wheel physics and inside/outside bet table payouts. |
| **Nairobi VIP Blackjack** (`CardTableArena`) | https://github.com/mhluska/blackjack-simulator | BlackjackTrainer (2020) | MIT | Adapted Hit, Stand, Double Down, 3:2 natural Blackjack, and dealer hit-to-17 rules. |
| **Speed Baccarat & Dragon Tiger** (`CardTableArena`) | https://github.com/abirbhattacharya82/Casino | Abir Bhattacharya (2020) | MIT | Adapted Punto Banco Player/Banker/Tie drawing rules, Dragon Tiger & dice rules. |
| **Plinko** (`InstantGamesArena`) | https://github.com/gamelabz/html5-game-plinko | gamelabz (2026) | MIT | Integrated HTML5 Canvas 12-row peg pyramid, gravity ball drop & 11 multiplier buckets. |
| **Crash Games (Aviator, JetX, Spaceman, etc.)** (`CrashGameArena`) | https://github.com/RollingUpBalling/roll | Petro Petruk et al. (2020) | MIT | Exponential multiplier curve & provably-fair crash model synchronized with server ticks. |
| **Mines** (`InstantGamesArena`) | https://github.com/Casifox/neon-jackpot | Casifox (2026) | MIT | Adapted 5×5 Mines combinatoric multiplier ladder and diamond/mine reveal grid. |
| **Turbo Dice** (`InstantGamesArena`) | https://github.com/abirbhattacharya82/Casino | Abir Bhattacharya (2020) | MIT | Roll Over / Under target slider with 0.01–99.99 CSPRNG outcome resolution. |
| **Limbo** (`InstantGamesArena`) | https://github.com/gamblingbitcoin/provably-fair-verifier | BTCGambling (2026) | MIT | SHA-256 RNG verification (`rngProofHash`) and target-multiplier Limbo crash calculation. |
| **Neon Keno 80** (`KenoArena`) | https://github.com/charliegdev/keno-server | Charlie Guan (2018) | MIT | 1–80 Keno board, 20 CSPRNG drawn balls without duplicates, and multi-spot `KENO_PAYTABLE`. |
| **Hi-Lo Streak** (`HiLoArena`) | https://github.com/MomchilGorchev/high-low | Ed Sloan / Momchil Gorchev (2015) | MIT | Card streak guess loop; removed external `deckofcardsapi.com` dependency and replaced with server CSPRNG 52-card Fisher-Yates shoe. |
| **Golden Coin Flip** (`CoinFlipArena`) | https://github.com/ThatsLiamS/Coin-Flipper | Liam Skinner (2021-2026) | MIT | 3D CSS `rotateY` metallic gold coin flip paired with server CSPRNG 1.94x settlement. |
| **Mega Wheel** (`InstantGamesArena`) | https://github.com/zarocknz/javascript-winwheel | Douglas McKechie (2012-2019) | MIT | 24-segment HTML5 Canvas wheel rendering and cubic ease-out rotation physics. |
| **Safari Gold Scratch** (`ScratchCardArena`) | https://github.com/sebastianwachter/ScratchCard | Sebastian Wachter (2017) | MIT | HTML5 Canvas `destination-out` pointer/touch foil scratching & 3-of-a-kind match grid. |
| **Jacks or Better Video Poker** (`VideoPokerArena`) | https://github.com/sxales/videopoker & https://github.com/BeFiveINFO/Lucky-Five-Video-Poker | sxales (2023), David Werks (2017) | MIT | Two-step Deal -> Hold -> Draw hand evaluator (`Jacks or Better` through `Royal Flush`) backed by server CSPRNG 52-card deck. |

## 2. Standard MIT License Text

```text
MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 3. Database Migration & Render Deployment

1. **Neon PostgreSQL Migration**:
   Run `/migrations/002_casino_demo_wallets_and_history.sql` against your Neon database (auto-bootstrapped at server startup when `NEON_DATABASE_URL` / `DATABASE_URL` is configured):
   - `casino_demo_wallets`: Stores persistent free `DEMO` chip balances per player.
   - `casino_game_history`: Stores every Demo & Real casino round (`stake`, `multiplier`, `payout`, `outcome_summary`, `rng_proof_hash`).
   - `casino_game_settings`: Persists Admin Enable/Disable flags, house mode, win rate %, and multiplier caps across Render restarts.
2. **Render Environment Variables**:
   - `NEON_DATABASE_URL` (or `DATABASE_URL`): Your Neon PostgreSQL pooled connection string (`sslmode=require`).
   - `ADMIN_EMAILS`: Comma-separated admin emails (e.g. `iamivoncompanyltd@gmail.com`).
   - Keep existing SasaPay, Football API, and Firebase env vars unchanged.
3. **Render Build & Start Commands**:
   - Build Command: `npm install && npm run build`
   - Start Command: `npm run start` (or `bun run server.ts`)
