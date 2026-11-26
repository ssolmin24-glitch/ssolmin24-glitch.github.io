const { chromium } = require('playwright');
const { GAME, checkCondition } = require('./js/scenes.js');
const fs = require('fs');
const OUT = 'shots/', manifest = [];
const base = { 죄책감: 5, 신뢰: 5, 기력: 10 };
const GOOD = { s: { 신뢰: 6, 죄책감: 4, 기력: 6 }, t: ['도끼', '호의', '장작', '담요', '방문:h1', '방문:h2', '방문:han'] };
// 장면별 대표 상태
const MAIN = {
  ch2_house: { t: ['방문:h1'], h: 'h1' },
  ch3_han: { t: ['방문:h1', '방문:h2'], h: 'h2' },
  ch4_night: { s: { 기력: 6 }, t: ['담요', '장작', '호의', '방문:h1', '방문:h2', '방문:han'], h: 'han' },
  ch5_light: GOOD, ch5_decide: GOOD, ch5_decide_return: GOOD, ch5_rescued: { s: { 기력: 1 }, t: ['담요'], h: 'han' },
  ch5_return: GOOD, end_A: { s: { 신뢰: 7, 죄책감: 7 }, t: GOOD.t }, end_B: GOOD, end_C: GOOD, reflect: GOOD
};
// 같은 선택이 조건에 따라 달라지는 결과 확인용 (scene#choice -> [{when 설명, 상태}])
const ALT = {
  'ch2_house#0': [{ tag: 'alt', s: { 죄책감: 8 } }],
  'ch2_house#2': [{ tag: 'alt', t: ['방문:h1', '도끼'] }],
  'ch2_house#3': [{ tag: 'alt', t: ['방문:h1', '거짓말'] }],
  'opt_empty#0': [{ tag: 'alt', t: ['담요'] }],
  'ch4_night#0': [{ tag: 'alt', t: ['담요', '방문:h1', '방문:h2', '방문:han'] }, { tag: 'alt2', s: { 죄책감: 9, 기력: 6 }, t: ['담요'] }]
};
// 잠긴 선택지가 보이는 모습
const LOCKED = {
  ch4_night: { s: { 기력: 6 }, t: ['담요'] },
  ch5_light: { s: { 신뢰: 6, 죄책감: 4, 기력: 6 }, t: ['호의'] },
  ch5_decide: { s: { 신뢰: 2, 죄책감: 9, 기력: 6 }, t: [] },
  ch5_decide_return: { s: { 신뢰: 1, 죄책감: 5, 기력: 6 }, t: [] }
};

(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + process.cwd() + '/index.html');
  await p.evaluate(() => document.body.classList.add('calm'));
  const oidx = (id, ci, o = {}) => { const c = GAME.scenes[id].choices[ci]; if (!c.outcomes) return -1; const m = MAIN[id] || {}; return c.outcomes.findIndex(x => checkCondition(x.when, { ...base, ...(m.s || {}), ...(o.s || {}) }, o.t || m.t || [])); };
  const snap = async (name, meta) => { await p.waitForTimeout(220); await p.screenshot({ path: OUT + name + '.png' }); manifest.push({ name, ...meta }); };
  const jump = async (id, o = {}) => {
    const m = MAIN[id] || {};
    await p.evaluate(([id, s, t, h]) => EMBERS.jump(id, s, t, h), [id, { ...base, ...(m.s || {}), ...(o.s || {}) }, o.t || m.t || [], o.h || m.h || 'site']);
  };
  const lastBeat = async () => { const n = await p.evaluate(() => EMBERS.beatsCount()); await p.evaluate((n) => EMBERS.beat(n - 1), n); return n; };

  // 타이틀
  await p.evaluate(() => { document.getElementById('title').hidden = false; document.getElementById('title').classList.remove('hide'); });
  await snap('title', { scene: 'title', kind: 'title' });

  for (const [id, sc] of Object.entries(GAME.scenes)) {
    if (sc.type === 'branch') continue;
    if (sc.type === 'map') continue;
    if (sc.type === 'minigame') continue;
    await jump(id);
    const n = await p.evaluate(() => EMBERS.beatsCount());
    if (n > 1) await snap(`${id}__first`, { scene: id, kind: 'first' });
    await lastBeat();
    await snap(`${id}__main`, { scene: id, kind: 'main', beats: n });
    if (sc.choices) {
      for (let i = 0; i < sc.choices.length; i++) {
        const c = sc.choices[i];
        const enabled = await p.evaluate((i) => !!document.querySelector(`#choices button[data-i="${i}"]:not(:disabled)`), i);
        if (!enabled) continue;
        await p.evaluate((i) => EMBERS.choose(i), i);
        await snap(`${id}__r${i}`, { scene: id, kind: 'result', choice: i, oi: oidx(id, i) });
        await jump(id); await lastBeat();
      }
      for (const [key, alts] of Object.entries(ALT)) {
        const [sid, ci] = key.split('#'); if (sid !== id) continue;
        for (const a of alts) {
          await jump(id, a); await lastBeat();
          await p.evaluate((i) => EMBERS.choose(i), +ci);
          await snap(`${id}__r${ci}_${a.tag}`, { scene: id, kind: 'result', choice: +ci, alt: a.tag, oi: oidx(id, +ci, a) });
        }
      }
      if (LOCKED[id]) {
        await jump(id, { s: LOCKED[id].s, t: LOCKED[id].t, h: (MAIN[id] || {}).h }); await lastBeat();
        await snap(`${id}__locked`, { scene: id, kind: 'locked' });
      }
    }
  }

  // 마을 지도 3단계
  const mapStates = [['m0', [], 'site', 5, 10], ['m1', ['방문:h1'], 'h1', 5, 9], ['m2', ['방문:h1', '방문:h2', '방문:well'], 'h2', 5, 6]];
  for (const [nm, t, h, , en] of mapStates) {
    await p.evaluate(([t, h, en]) => EMBERS.jump('village_map', { 기력: en }, t, h), [t, h, en]);
    await snap(`village_map__${nm}`, { scene: 'village_map', kind: nm });
  }
  // 걷기 직후 장면 (먼 길 prefix)
  await p.evaluate(() => EMBERS.jump('ch1_house', {}, [], 'h1', { prefix: '먼 길을 걸어 숨이 차다.' }));
  await snap('ch1_house__walked', { scene: 'ch1_house', kind: 'walked' });

  // 5초 놀이
  await p.evaluate(() => EMBERS.jump('opt_wood_game', {}, [], 'wood'));
  await lastBeat(); await snap('opt_wood_game__intro', { scene: 'opt_wood_game', kind: 'intro' });
  await p.click('#btnNext'); await p.waitForTimeout(1500);
  await snap('opt_wood_game__run', { scene: 'opt_wood_game', kind: 'run' });
  // 성공: 계속 누르기
  const t0 = Date.now();
  while (Date.now() - t0 < 5600) { await p.evaluate(() => document.querySelectorAll('.stick:not(.got)').forEach(s => s.click())); await p.waitForTimeout(120); }
  await snap('opt_wood_game__success', { scene: 'opt_wood_game', kind: 'success' });
  await p.evaluate(() => EMBERS.jump('opt_wood_game', {}, [], 'wood')); await lastBeat();
  await p.click('#btnNext'); await p.waitForTimeout(6000);
  await snap('opt_wood_game__fail', { scene: 'opt_wood_game', kind: 'fail' });

  fs.writeFileSync('shots/manifest.json', JSON.stringify(manifest, null, 1));
  console.log(manifest.length, 'shots');
  await b.close();
})();
