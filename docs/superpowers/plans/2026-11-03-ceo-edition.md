# 김치 주식회사 4판 (대표이사 편) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the kimchi export sim into a CEO game about running a real joint-stock company (people, shares, board, earnings, inventory, rivals) while keeping the satellite map.

**Architecture:** Pure deterministic sim in `src/sim` split by responsibility (books, production, people, equity, earnings, rivals, proposals, desk). React office rewritten as one page per department plus document modals. Pixi map untouched; the state names it reads stay.

**Tech Stack:** React 19, TypeScript 7, PixiJS 8, Vite 8, Vitest 5, sharp (image prep). Codex CLI for images only.

**Spec:** `docs/design.md`

## Global Constraints

- Work only inside `~/Desktop/뭥미`. No commits unless the user asks.
- Money in 억 won, shares in 만 주, price in won: `price = value * 10000 / shares`.
- Save key `kimchi-company/save/v4`; `GameState.version = 4`.
- Engine reads `countries[k].i/d/c/seedU/seedV/seedR/mode/banUntil`, `sites[].kind/country/readyOn`, `informants[].id/country/depart/arrive`, `transits[]`, `startCountry`, `day`. Keep them.
- UI copy: Korean 해요체, no em dashes, no "A가 아니라 B" slogans, Korean stock colours (up red, down blue).
- Images: no text, logos or real people. Codex writes only images under `kimchi-company/assets-src/`.
- `npm run check` must pass at the end of every task that touches code.

## Review Focus

- A save made mid-IPO, mid-raid or with a document open must load and continue (state fully in `GameState`, no closures). Test: JSON round trip in Task 9.
- Cash negative while inventory or VC deadlines tick: no NaN, no negative inventory, books still balance. Test: Task 2 balance test runs a stressed game.
- Approving a proposal whose action became impossible (cash gone, market exited) must fail cleanly, keep the proposal out of the inbox and toast why. Test: Task 8.
- Time must stop for every modal and never deadlock (a desk doc nobody can answer). Test: Task 9 bot runs 30 years with no stall.
- The founder at ≥50% voting power can never be dismissed or lose a raid. Test: Task 6.

---

### Task 1: State types, constants, new game

**Files:** Modify `src/sim/types.ts`, `src/sim/constants.ts`, `src/sim/init.ts`; Create `src/data/names.ts`, `src/data/rivals.ts`, `src/data/execs.ts`

**Interfaces (produces):**
- `ExecRole = 'global'|'sales'|'marketing'|'ops'|'rnd'|'finance'`; `TraitId = 'bold'|'careful'|'networker'|'analyst'|'frugal'|'star'`
- `Exec {id, role, name, face, age, foreign, skill, trait, salary, since, morale, options, strike, career}`; `Candidate` same minus `since/morale/options/strike`, plus `picky`
- `PeopleState {execs: Exec[], candidates: Candidate[], refresh: number, wage: number, morale: number, union: boolean, strikeUntil: number, raiseYear: number, head: Headcount}`; `Headcount {factory, sales, rnd, admin, global, total, factoryPay, officePay}` (pay in 억/year)
- `Site` gains `plan: 'auto'|number`, `stock: number[]` (kg by age), `stockValue: number`, `made: number`, `flow: number` (EMA kg/day shipped)
- `OpsState {target: number, contract: number, contractPrice: number, rawHome: number, rawWorld: number, wobble: number, incidents: number}`
- `Holder {id, kind: 'founder'|'vc'|'raider'|'ally'|'rival', name, shares, cost, day, seat, deadline, lockup, rival}`; `Director {id, name, face, kind: 'ceo'|'inside'|'vc'|'outside'|'raider'|'rival', holder, since}`
- `EquityState {shares, treasury, holders, listing: 'private'|'kosdaq'|'kospi', ipo, kospiOn, price, prev, peak, sentiment, index, board, confidence, warned, rounds, payout, options, raid, credit, watch, sunkDays, mark, opinion, opinionDay}`
- `Quarter {n, day, revenue, op, net, consRev, consOp, reaction}`; `PlanState {year, revenue, op, level, credibility}`; `EarningsState {quarters, plan, cons, releaseOn}`
- `Rival {id, name, region, style: 'incumbent'|'global'|'value', presence: Record<string, number>, shares, value, revenue, acquired}`
- `Proposal {id, role, day, expires, title, body, effect, cost, action: GameAction}`; `Doc {id, kind, day, data: Record<string, number|string>}`
- `Ledger` keys: `revenue, trade, material, factoryPay, factoryCost, writeoff, freight, tariff, marketing, officePay, rnd, overhead, depreciation, interest, fxLoss, extra, tax, partner, cashOp, cashInv, cashFin`
- `GameState` v4 keeps 3판 fields except `company, decision, decisionCountry, raw, rivalPower`; adds `people, ops, equity, earnings, rivals, inbox, desk`
- `newGame(o): GameState` with founder holding all 300만 주, 6 empty exec seats, home factory holding 7 days of stock

- [ ] Write `tests/sim.test.ts` case `new game: founder owns everything, books balance, factory has stock` (founder shares === equity.shares, `checkBooks(s) < 1e-6`, home site stock sum ≈ 7 days of demand)
- [ ] Implement types, constants (all new numbers from the spec), names/rivals/execs data, `newGame`
- [ ] `npx tsc --noEmit` passes for `src/sim` (UI may still be broken until Task 10)

### Task 2: Books

**Files:** Modify `src/sim/finance.ts`; Test `tests/sim.test.ts`

**Interfaces:** `pay(s, key, amount)` (op cash), `invest(s, amount)` (inv cash), `finance(s, amount)` (fin cash, e.g. equity in), `operatingProfit(l)`, `netOf(l)`, `equity(s)`, `totalAssets(s)`, `liabilities(s)`, `checkBooks(s): number` (abs gap), `inventoryValue(s)`, `stepPayables(s)`, `collect(s)`, `closeMonth(s)`, `creditGrade(s): number` (0 AAA … 9 D), `CREDIT_NAMES`, `issueBond(s, amount)`, `trailing(s, months)`, `quarterOf(s, n)`

- [ ] Test `books balance every day for 3 bot years, including a cash crunch` and `cash flow statement explains the change in cash each month`
- [ ] Implement; inventory, payables, bonds, treasury retire through retained earnings
- [ ] Tests pass

### Task 3: Production, inventory, raw materials, quality

**Files:** Create `src/sim/production.ts`; move `stepSales` there from `ops.ts`

**Interfaces:** `seasonDemand(s, k)`, `rawPrice(s, factory)`, `stepRaw(s)`, `planOutput(s, site): number`, `stepProduction(s)`, `stepSales(s)` (draws oldest stock first), `stepAging(s)` (write-off past `storeLife(s)`), `storeLife(s)`, `utilization(s, site)`, `stepQuality(s)` (may push an `incident` doc)

- [ ] Tests: `stock ages and is written off after store life`, `sales take the oldest kimchi first`, `auto plan keeps about the target days of stock`, `contract farming dampens the summer cabbage spike`
- [ ] Implement, tests pass

### Task 4: People

**Files:** Create `src/sim/people.ts`

**Interfaces:** `skillOf(s, role): number` (vacancy 0.2), `traitOf(s, role)`, `rollCandidates(s, role)`, `hire(s, candidateId)`, `fire(s, role)`, `scout(s, role)`, `grantOptions(s, role)`, `headcount(s): Headcount`, `stepPayroll(s)` (daily share of factoryPay/officePay), `stepPeople(s)` (morale, poach docs, union founding, wage talks doc in April)

- [ ] Tests: `hiring sets a salary and costs a fee`, `payroll follows headcount and wage level`, `vacant role works at 0.2`, `union strike halts production`
- [ ] Implement, tests pass

### Task 5: Rivals

**Files:** Create `src/sim/rivals.ts`; modify `market.ts` (`rivalStrength`, `regionRival(s, region)`), `adoption.ts` (Bass from 3판 `stepAdoption` using `regionRival`)

**Interfaces:** `stepRivals(s)` monthly, `rivalRevenue(s, r)`, `rivalShareIn(s, r, k)`, `canBuyRival(s, r)`, `buyRival(s, r)`

- [ ] Tests: `rivals grow toward where we grow`, `buying a rival removes its presence and brings customers and a factory`
- [ ] Implement, tests pass

### Task 6: Equity and governance

**Files:** Create `src/sim/equity.ts` (stock price moves here from `finance.ts`)

**Interfaces:** `companyValue(s)`, `priceFromValue`, `marketCap`, `float(s)`, `founderVote(s)`, `stepStock(s)`, `offerTermSheet(s)`, `acceptTerms(s, doc)`, `ipoReady(s)`, `startIpo(s, big)`, `stepIpo(s)`, `bookbuild(s, size)`, `listingDay(s)`, `canKospi/moveToKospi`, `rights(s, share)`, `buyback(s, share)`, `setPayout(s, ratio)`, `stepBoard(s)` (warnings, dismissal), `holdAgm(s)` (returns results for the moment), `stepRaid(s)`, `defend(s, how)`, `egmVote(s)`

- [ ] Tests: `series A dilutes the founder by its stake`, `IPO goes review → book → listing and first close is 60-400% of the offer`, `founder at 50%+ cannot be dismissed`, `low confidence and minority founder ends in dismissal`, `losing the EGM ends the game`, `AGM pays the approved dividend`
- [ ] Implement, tests pass

### Task 7: Earnings and plan

**Files:** Create `src/sim/earnings.ts`

**Interfaces:** `stepEarnings(s)` (quarter close on day%90, release +7, plan doc on day%360==330), `consensusFor(s)`, `release(s)` (returns reaction), `setPlan(s, level)`

- [ ] Tests: `beating consensus moves the price up, missing moves it down`, `aggressive guidance lifts the price and later misses cost credibility`
- [ ] Implement, tests pass

### Task 8: Proposals and desk

**Files:** Create `src/sim/proposals.ts`; rewrite `src/sim/desk.ts` (docs registry by kind, shocks)

**Interfaces:** `stepProposals(s)`, `approve(s, id)`, `reject(s, id)`, `DOCS: Record<kind, DocDef>` where `DocDef {title(s, doc), body(s, doc), image, options(s, doc): {label, note, cost?, disabled?, apply(s, doc)}[]}`, `pushDoc(s, kind, data)`, `answer(s, id, choice)`, `stepEvents(s)`

- [ ] Tests: `approving runs the action`, `approving an impossible proposal fails and removes it`, `proposals expire after 30 days`, `every doc kind renders title/body/options for a sample state`
- [ ] Implement, tests pass

### Task 9: Day order, actions, endings

**Files:** Modify `src/sim/step.ts`, `src/sim/ops.ts`

**Interfaces:** `stepDay(s)`, `applyAction(s, a)`, end reasons `'goal'|'bankrupt'|'delisted'|'dismissed'|'takeover'`

- [ ] Tests: `same seed same result`, `JSON round trip mid-IPO and mid-raid continues identically`, `30-year bot run never stalls with a doc open`
- [ ] Implement, `npm test` passes

### Task 10: Store, save, HUD

**Files:** Modify `src/game/store.ts`, `src/ui/PlayScreen.tsx`, `src/ui/App.tsx`, `src/ui/Tips.tsx`, `src/ui/NameScreen.tsx`, `src/ui/EndScreen.tsx`

- [ ] Save v4, time stops for desk docs and moments, bottom dock with 결재함 badge and next-event pill, stock box with index
- [ ] `npm run check` passes, game boots in the browser

### Task 11: Office pages

**Files:** Create `src/ui/office/{Office,Home,Global,Sales,Ops,Rnd,People,Finance,Stock,Rivals,News,parts}.tsx`, `src/ui/office.css` rewrite; delete `src/ui/Office.tsx`

- [ ] Every page renders for a fresh game and a late-game bot state without console errors (Playwright check)

### Task 12: Documents and moments

**Files:** Create `src/ui/docs/{DocModal,ProposalCard,Stamp,EarningsMoment,AgmMoment,IpoMoment}.tsx`; modify `MomentModal.tsx`, `ReportModal.tsx`, `MarketSheet.tsx`

- [ ] 기안서 layout with 결재란 and stamp animation; every doc kind and moment opens from a dev hook and closes

### Task 13: Images

**Files:** Modify `tools/prepare-images.ts` (faces sheets → `public/images/faces/NN.webp`, sheets 10-12 names, new moments)

- [ ] `npm run images` produces all files; UI shows faces and new icons

### Task 14: Bot and balance

**Files:** Modify `tools/bot.ts`, `tools/balance.ts`

- [ ] Bots: `good` (reads reports, approves sensible proposals, keeps control), `blind`, `greedy` (sells equity every chance). Report win/bankrupt/delisted/dismissed/takeover counts and event counts over 8 seeds each; tune constants until good wins most, blind loses most, greedy hits dismissal or takeover often

### Task 15: Verify and document

- [ ] Browser play-through from title to an ending with screenshots; fix what looks wrong
- [ ] Update `README.md`, `docs/조사.md` (new sources), memory note
