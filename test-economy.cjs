/* Test suite for KIYI Phase 6 / Economy - NFS Heat Progression, Risk/Reward & Save v3. MIT. */
'use strict';
const assert = require('node:assert/strict');
const C = require('./core.js');

function mockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
    clear: () => map.clear(),
    dump: () => Object.fromEntries(map.entries())
  };
}

// 1. Save v3 Progression & Currency defaults and getters/setters
{
  const p = new C.Progress();
  assert.equal(p.rep, 0, 'Initial REP should be 0');
  assert.equal(p.coins, 0, 'Initial coins should be 0');
  assert.equal(p.tier, 1, 'Initial tier should be 1');
  assert.equal(p.data.progression.tier, 1);
  assert.equal(p.data.currency.credits, 0);
  assert.equal(p.data.currency.rep, 0);

  p.coins = 500;
  assert.equal(p.coins, 500);
  assert.equal(p.data.currency.credits, 500);

  p.rep = 450;
  assert.equal(p.rep, 450);
  assert.equal(p.data.currency.rep, 450);
  assert.equal(p.data.progression.rep, 450);
  assert.equal(p.tier, 2, '450 REP should unlock Tier 2');
  assert.equal(p.data.progression.tier, 2);

  // Negative bounds clamp to 0
  p.coins = -50;
  assert.equal(p.coins, 0);
  p.rep = -100;
  assert.equal(p.rep, 0);
  assert.equal(p.tier, 1);
  console.log('PASS 1: Save v3 Progression & Currency defaults and getters/setters');
}

// 2. Migration v1 / v2 to v3 with Progression & Currency Backwards Compatibility
{
  const v1 = {
    version: 1,
    coins: 750,
    owned: ['kivilcim', 'akim'],
    selected: 'akim',
    paint: 2,
    upgrades: { kivilcim: 1, akim: 0, yanki: 0 },
    badges: ['badge-0', 'badge-1'],
    records: {},
    wins: 3,
    sound: true,
    quality: 'high',
    claims: ['first-finish'],
    career: { podiums: 1, cleanTrials: 0 }
  };
  const store = mockStorage({ 'kiyi-save-v1': JSON.stringify(v1) });
  const p = new C.Progress(store);
  assert.equal(p.data.version, 3, 'Migrated to v3');
  assert.equal(p.coins, 750, 'Coins preserved');
  assert.equal(p.data.currency.credits, 750, 'Currency credits populated');
  assert.equal(p.rep, 0, 'REP safely defaulted');
  assert.equal(p.tier, 1, 'Tier safely defaulted');
  assert.equal(p.data.progression.highestTier, 1);
  assert.deepEqual(p.data.owned, ['kivilcim', 'akim']);
  console.log('PASS 2: Migration v1 / v2 to v3 with Progression & Currency Backwards Compatibility');
}

// 3. Tier Unlocks and Progression Thresholds (Tier 1: Sokak, Tier 2: Gece, Tier 3: Outlaw)
{
  const p = new C.Progress();
  assert.equal(p.tier, 1);
  assert.equal(C.TIERS[0].name, 'SOKAK');

  p.rep = 399;
  assert.equal(p.tier, 1, '399 REP is still Tier 1');

  p.rep = 400;
  assert.equal(p.tier, 2, '400 REP promotes to Tier 2 (Gece Yarı-Pro)');
  assert.equal(C.TIERS[p.tier - 1].name, 'GECE YARI-PRO');
  assert.equal(p.data.progression.highestTier, 2);

  p.rep = 1199;
  assert.equal(p.tier, 2, '1199 REP is still Tier 2');

  p.rep = 1200;
  assert.equal(p.tier, 3, '1200 REP promotes to Tier 3 (Outlaw)');
  assert.equal(C.TIERS[p.tier - 1].name, 'OUTLAW');
  assert.equal(p.data.progression.highestTier, 3);
  console.log('PASS 3: Tier Unlocks and Progression Thresholds');
}

// 4. Garage Vehicle Double Locks (REP + Credits)
{
  const p = new C.Progress();
  p.coins = 1000;
  p.rep = 0;

  // Akim GT: price 500, reqRep 300
  let check = p.canBuy('akim');
  assert.equal(check.ok, false);
  assert.equal(check.reason, 'REP_LOCKED');
  assert.equal(check.reqRep, 300);
  assert.equal(p.buy('akim', true), false, 'EnforceRep blocks purchase without sufficient REP');
  assert.ok(!p.data.owned.includes('akim'));

  // Give REP but take away coins
  p.coins = 200;
  p.rep = 350;
  check = p.canBuy('akim');
  assert.equal(check.ok, false);
  assert.equal(check.reason, 'COINS_LOCKED');
  assert.equal(p.buy('akim', true), false, 'EnforceRep blocks purchase without sufficient coins');

  // Meet both requirements
  p.coins = 600;
  check = p.canBuy('akim');
  assert.equal(check.ok, true);
  assert.equal(p.buy('akim', true), true, 'Purchase succeeds with both REP and Coins');
  assert.equal(p.coins, 100, '500 coins deducted');
  assert.ok(p.data.owned.includes('akim'));
  assert.equal(p.data.selected, 'akim');

  // Already owned check
  check = p.canBuy('akim');
  assert.equal(check.ok, false);
  assert.equal(check.reason, 'OWNED');

  // Yanki R: price 900, reqRep 800
  p.coins = 1000;
  p.rep = 500;
  check = p.canBuy('yanki');
  assert.equal(check.ok, false);
  assert.equal(check.reason, 'REP_LOCKED');
  assert.equal(check.reqRep, 800);
  console.log('PASS 4: Garage Vehicle Double Locks (REP + Credits)');
}

// 5. Garage Engine Upgrade Double Locks (REP + Credits)
{
  const p = new C.Progress();
  p.coins = 1000;
  p.rep = 0;

  // Level 0 -> 1: cost 150, reqRep 100
  let check = p.canUpgrade('kivilcim');
  assert.equal(check.ok, false);
  assert.equal(check.reason, 'REP_LOCKED');
  assert.equal(check.reqRep, 100);
  assert.equal(p.upgrade(true), false, 'Upgrade blocked by REP lock');

  p.rep = 100;
  check = p.canUpgrade('kivilcim');
  assert.equal(check.ok, true);
  assert.equal(p.upgrade(true), true, 'Level 1 upgrade succeeds');
  assert.equal(p.data.upgrades.kivilcim, 1);
  assert.equal(p.coins, 850);

  // Level 1 -> 2: cost 300, reqRep 400
  check = p.canUpgrade('kivilcim');
  assert.equal(check.ok, false);
  assert.equal(check.reason, 'REP_LOCKED');
  assert.equal(check.reqRep, 400);

  p.rep = 400;
  assert.equal(p.upgrade(true), true, 'Level 2 upgrade succeeds');
  assert.equal(p.data.upgrades.kivilcim, 2);
  assert.equal(p.coins, 550);

  // Level 2 -> 3: cost 450, reqRep 1000
  p.rep = 1000;
  assert.equal(p.upgrade(true), true, 'Level 3 upgrade succeeds');
  assert.equal(p.data.upgrades.kivilcim, 3);
  assert.equal(p.coins, 100);

  // Max Level reached
  check = p.canUpgrade('kivilcim');
  assert.equal(check.ok, false);
  assert.equal(check.reason, 'MAX_LEVEL');
  assert.equal(p.upgrade(true), false, 'Cannot exceed level 3');
  console.log('PASS 5: Garage Engine Upgrade Double Locks (REP + Credits)');
}

// 6. Race Tier Risk/Reward Multipliers
{
  // Sprint base: 250 credits, 120 rep
  const p1 = new C.Progress();
  const raceT1 = new C.Race('sprint', 1, 1);
  raceT1.status = 'finished';
  const r1 = p1.finish(raceT1, [], { tier: 1 });
  assert.equal(r1.grossReward, 250);
  assert.equal(r1.repEarned, 120);

  const p2 = new C.Progress();
  const raceT2 = new C.Race('sprint', 1, 2);
  raceT2.status = 'finished';
  const r2 = p2.finish(raceT2, [], { tier: 2 });
  assert.equal(r2.grossReward, Math.round(250 * 1.75)); // 438
  assert.equal(r2.repEarned, Math.round(120 * 1.5));   // 180

  const p3 = new C.Progress();
  const raceT3 = new C.Race('sprint', 1, 3);
  raceT3.status = 'finished';
  const r3 = p3.finish(raceT3, [], { tier: 3 });
  assert.equal(r3.grossReward, Math.round(250 * 3.0)); // 750
  assert.equal(r3.repEarned, Math.round(120 * 2.2));   // 264
  console.log('PASS 6: Race Tier Risk/Reward Multipliers');
}

// 7. Damage Repair Bill Cuts Profit (Profit Erosion)
{
  const p = new C.Progress();
  const race = new C.Race('sprint', 1, 1);
  race.status = 'finished';

  const d = new C.Damage();
  d.apply(40, 'FRONT', 2);
  assert.equal(d.total, 40);

  // Tier 1 repair bill: Math.ceil((20 + 40 * 1.5) * 1.0) = 80
  const expectedBill = p.calculateRepairBill(d.total, 1, false);
  assert.equal(expectedBill, 80);

  const res = p.finish(race, [], { damage: d, tier: 1, includeRepairs: true, deductRepair: true });
  assert.equal(res.grossReward, 250);
  assert.equal(res.repairCost, 80);
  assert.equal(res.netProfit, 170);
  assert.equal(res.reward, 170, 'Repair cost directly erodes profit from 250 down to 170');
  assert.equal(p.coins, 170);

  // In Tier 3 with high damage:
  const p3 = new C.Progress();
  const race3 = new C.Race('circuit', 2, 3);
  race3.status = 'finished';
  const d3 = new C.Damage();
  d3.apply(60, 'FRONT', 3);
  // Tier 3: base reward 400 * 3.0 = 1200
  // Tier 3 repair mult: 1.8. Bill: Math.ceil((20 + 60 * 1.5) * 1.8) = Math.ceil(110 * 1.8) = 198
  const res3 = p3.finish(race3, [], { damage: d3, tier: 3, includeRepairs: true, deductRepair: true });
  assert.equal(res3.grossReward, 1200);
  assert.equal(res3.repairCost, 198);
  assert.equal(res3.reward, 1002);
  console.log('PASS 7: Damage Repair Bill Cuts Profit (Profit Erosion)');
}

// 8. Totalled Car Penalty & Flatbed Towing Bill
{
  const p = new C.Progress();
  const race = new C.Race('circuit', 2, 2); // Tier 2
  race.status = 'finished';

  const d = new C.Damage();
  d.apply(75, 'FRONT', 4);
  assert.equal(d.state, 'TOTALLED');
  assert.equal(d.stateIndex, 4);

  // In Tier 2: repairMult = 1.35
  const towingBill = p.calculateRepairBill(d.total, 2, true);
  assert.ok(towingBill > 250, 'Towing bill includes heavy flatbed surcharge');

  const res = p.finish(race, [], { damage: d, tier: 2, includeRepairs: true, deductRepair: true });
  assert.equal(res.wrecked, true);
  assert.equal(res.grossReward, 0, 'Gross reward completely wiped on total loss');
  assert.equal(res.reward, 0, 'No payout awarded on total loss');
  assert.ok(res.repairCost >= 280, 'Heavy repair bill registered');
  // REP earned is slashed by 75%
  assert.ok(res.repEarned < 100, 'REP earned severely penalized');
  console.log('PASS 8: Totalled Car Penalty & Flatbed Towing Bill');
}

// 9. Mid-Race Forfeit (Bailout / Pes Et) vs Push Your Luck
{
  const p = new C.Progress();
  const race = new C.Race('sprint', 1, 1);
  race.status = 'running';
  race.index = 5; // Passed 5 gates out of 9

  // Player decides to forfeit before wrecking
  const ok = race.forfeitRace();
  assert.equal(ok, true);
  assert.equal(race.status, 'failed');
  assert.equal(race.forfeit, true);

  const d = new C.Damage();
  d.apply(30, 'FRONT', 2); // moderate damage, not totalled

  const res = p.finish(race, [], { damage: d, tier: 1, forfeit: true, includeRepairs: true, deductRepair: true });
  assert.equal(res.forfeit, true);
  assert.equal(res.grossReward, 0, 'Forfeit pays no credits');
  assert.equal(res.reward, 0);
  assert.ok(res.repEarned > 0, 'Forfeit preserves partial REP earned from passed gates');
  assert.equal(res.wrecked, false);
  console.log('PASS 9: Mid-Race Forfeit vs Push Your Luck');
}

// 10. Pickup Badge REP Integration & Double Currency Sync
{
  const p = new C.Progress();
  assert.equal(p.coins, 0);
  assert.equal(p.rep, 0);

  const earned = p.collect('badge-0');
  assert.equal(earned, 40);
  assert.equal(p.coins, 40);
  assert.equal(p.rep, 20, 'Badge awards 20 REP');
  assert.equal(p.data.currency.credits, 40);
  assert.equal(p.data.currency.rep, 20);

  // Duplicate pickup protection
  assert.equal(p.collect('badge-0'), 0);
  assert.equal(p.coins, 40);
  assert.equal(p.rep, 20);
  console.log('PASS 10: Pickup Badge REP Integration & Double Currency Sync');
}

// 11. Round-Trip Save Export/Import with Progression & Garage Integrity
{
  const store = mockStorage();
  const p1 = new C.Progress(store);
  p1.coins = 820;
  p1.rep = 1450; // Outlaw Tier
  p1.buy('akim', false);
  p1.upgrade(false);
  p1.save();

  const exported = JSON.parse(JSON.stringify(p1.data));
  assert.equal(exported.version, 3);
  assert.equal(exported.currency.credits, 170);
  assert.equal(exported.currency.rep, 1450);
  assert.equal(exported.progression.tier, 3);

  const store2 = mockStorage();
  const p2 = new C.Progress(store2);
  const importOk = p2.importData(exported);
  assert.equal(importOk, true);
  assert.equal(p2.coins, 170);
  assert.equal(p2.rep, 1450);
  assert.equal(p2.tier, 3);
  assert.ok(p2.data.owned.includes('akim'));
  assert.equal(p2.data.upgrades.akim, 1);
  console.log('PASS 11: Round-Trip Save Export/Import with Progression & Garage Integrity');
}

// 12. Starter Recovery Assist Invariant under New Economy
{
  const p = new C.Progress();
  p.coins = 0;
  p.rep = 50;

  const d = new C.Damage();
  d.apply(85, 'FRONT', 4);
  p.storeCondition('kivilcim', d);

  const quote = p.repairQuote('kivilcim', 1);
  assert.ok(quote > 0);
  assert.ok(p.coins < quote, 'Player is bankrupt');

  // Full repair fails due to insufficient funds
  assert.equal(p.repairCar('kivilcim', false, 1), false);

  // Assist succeeds for starter car
  const assistOk = p.repairCar('kivilcim', true, 1);
  assert.equal(assistOk, true, 'Starter assist rescues bankrupt player');
  assert.equal(p.coins, 0, 'No currency created');

  const after = p.condition('kivilcim');
  assert.ok(after.stateIndex < 4, 'Car is no longer totalled and can be driven');
  assert.equal(after.state, 'MEDIUM');
  console.log('PASS 12: Starter Recovery Assist Invariant under New Economy');
}
