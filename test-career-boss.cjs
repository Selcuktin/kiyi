const assert = require('node:assert/strict');
const C = require('./core.js');

console.log('--- RUNNING CAREER & BOSS SUITE ---');

// 1. Verify 4 Chapters specifications
{
  assert.equal(C.CHAPTERS.length, 4, 'Must have exactly 4 chapters');

  const expected = [
    {
      id: 'kizil_liman',
      name: 'Kızıl Liman',
      reqRep: 0,
      boss: 'Demir',
      bossCar: 'kivilcim',
      bossColor: '#d90429',
      reward: 600,
      reqDrift: 25000
    },
    {
      id: 'bakir_hat',
      name: 'Bakır Hat',
      reqRep: 250,
      boss: 'Siren',
      bossCar: 'akim',
      bossColor: '#00f0ff',
      reward: 1200,
      reqDrift: 60000
    },
    {
      id: 'cam_sirti',
      name: 'Çam Sırtı',
      reqRep: 700,
      boss: 'Fırtına',
      bossCar: 'yanki',
      bossColor: '#ffd166',
      reward: 2200,
      reqDrift: 120000
    },
    {
      id: 'tersane_koyu',
      name: 'Tersane Koyu',
      reqRep: 1400,
      boss: 'Gölge',
      bossCar: 'yanki',
      bossColor: '#a855f7',
      reward: 4000,
      reqDrift: 250000
    }
  ];

  for (let i = 0; i < 4; i++) {
    const ch = C.CHAPTERS[i];
    const exp = expected[i];
    assert.equal(ch.id, exp.id, `Chapter ${i} id mismatch`);
    assert.equal(ch.name, exp.name, `Chapter ${i} name mismatch`);
    assert.equal(ch.reqRep, exp.reqRep, `Chapter ${i} reqRep mismatch`);
    assert.equal(ch.boss, exp.boss, `Chapter ${i} boss mismatch`);
    assert.equal(ch.bossCar, exp.bossCar, `Chapter ${i} bossCar mismatch`);
    assert.equal(ch.bossColor, exp.bossColor, `Chapter ${i} bossColor mismatch`);
    assert.equal(ch.reward, exp.reward, `Chapter ${i} reward mismatch`);
    assert.equal(ch.reqDrift, exp.reqDrift, `Chapter ${i} reqDrift mismatch`);
    assert.ok(ch.circuit && ch.circuit.length >= 6, `Chapter ${i} track valid`);
    assert.ok(ch.bossReward > 0, `Chapter ${i} must have positive boss reward`);
  }
  console.log('PASS 1: All 4 Chapters specs match exact requirements.');
}

// 2. Progress Career defaults and activeChapter switching
{
  const memStorage = { data: null, getItem() { return this.data; }, setItem(k, v) { this.data = v; } };
  const p = new C.Progress(memStorage);

  assert.equal(p.activeChapter, 0, 'Default activeChapter must be 0');
  assert.deepEqual(p.beatenBosses, [], 'Default beatenBosses must be empty array');

  p.activeChapter = 2;
  assert.equal(p.activeChapter, 2, 'activeChapter setter should update value');
  p.save();

  const pReloaded = new C.Progress(memStorage);
  assert.equal(pReloaded.activeChapter, 2, 'activeChapter persisted across saves');
  console.log('PASS 2: Career defaults, activeChapter getter/setter, and persistence verified.');
}

// 3. Boss defeat mechanics (one-time giant reward and badge)
{
  const memStorage = { data: null, getItem() { return this.data; }, setItem(k, v) { this.data = v; } };
  const p = new C.Progress(memStorage);

  const initCoins = p.data.coins;
  const initRep = p.rep;

  assert.equal(p.isBossBeaten('Demir'), false);
  assert.equal(p.isBossBeaten(0), false);

  // First defeat of Boss 0 (Demir)
  const result1 = p.defeatBoss(0);
  assert.ok(result1, 'defeatBoss returned result');
  assert.equal(result1.isFirstBeat, true, 'Should be first defeat');
  assert.equal(result1.boss, 'Demir');
  assert.equal(result1.badgeId, 'boss_demir');
  assert.equal(p.data.coins, initCoins + result1.bonusCredits);
  assert.equal(p.rep, initRep + result1.bonusRep);
  assert.ok(p.data.badges.includes('boss_demir'), 'Badge boss_demir awarded');
  assert.ok(p.isBossBeaten('Demir'), 'Boss Demir marked beaten by name');
  assert.ok(p.isBossBeaten(0), 'Boss 0 marked beaten by index');

  // Repeat defeat of Boss 0 (Demir)
  const coinsAfterFirst = p.data.coins;
  const repAfterFirst = p.rep;
  const result2 = p.defeatBoss(0);
  assert.equal(result2.isFirstBeat, false, 'Should be false for repeat defeat');
  assert.equal(result2.bonusCredits, 0, 'No bonus credits on repeat defeat');
  assert.equal(result2.bonusRep, 0, 'No bonus rep on repeat defeat');
  assert.equal(p.data.coins, coinsAfterFirst, 'Coins unchanged on repeat defeat');
  assert.equal(p.rep, repAfterFirst, 'Rep unchanged on repeat defeat');

  console.log('PASS 3: Boss defeat one-time rewards and duplicate prevention verified.');
}

// 4. Race completion with isBoss=true
{
  const memStorage = { data: null, getItem() { return this.data; }, setItem(k, v) { this.data = v; } };
  const p = new C.Progress(memStorage);

  // Constructor: (mode, laps, tier, customGates, chapterIndex, isBoss)
  const race = new C.Race('circuit', 2, 1, null, 1, true); // chapter 1 (Siren)
  assert.equal(race.chapterIndex, 1);
  assert.equal(race.isBoss, true);

  // Complete the race
  race.status = 'finished';
  race.completedLaps = 2;
  race.position = 1;

  const finishPayload = p.finish(race, [], { tier: 1 });
  assert.ok(finishPayload.bossDefeated, 'bossDefeated payload returned');
  assert.equal(finishPayload.bossDefeated.isFirstBeat, true);
  assert.equal(finishPayload.bossDefeated.boss, 'Siren');
  assert.ok(p.isBossBeaten('Siren'));
  assert.ok(p.data.badges.includes('boss_siren'));

  console.log('PASS 4: Race finish with boss win correctly unlocks boss victory.');
}

// 5. Sanitizer and Save migration preservation
{
  const legacyData = {
    version: 3,
    coins: 500,
    rep: 350,
    selected: 'kivilcim',
    owned: ['kivilcim'],
    paint: 0,
    upgrades: { kivilcim: 1 },
    badges: ['boss_demir', 'boss_firtina', 'badge-0', 'fake_badge_invalid']
  };

  const sanitized = C.sanitize(legacyData);
  assert.ok(sanitized.career, 'Career object initialized');
  assert.deepEqual(sanitized.career.beatenBosses, [], 'Default beatenBosses present');
  assert.equal(sanitized.career.activeChapter, 0, 'Default activeChapter present');
  assert.ok(sanitized.badges.includes('boss_demir'), 'boss_demir badge preserved');
  assert.ok(sanitized.badges.includes('boss_firtina'), 'boss_firtina badge preserved');
  assert.ok(sanitized.badges.includes('badge-0'), 'badge-0 preserved');
  assert.ok(!sanitized.badges.includes('fake_badge_invalid'), 'Invalid badges removed');

  console.log('PASS 5: Sanitizer preserves BOSS_BADGES and ensures career backward compatibility.');
}

console.log('ALL CAREER & BOSS TESTS PASSED SUCCESSFULLY!');
