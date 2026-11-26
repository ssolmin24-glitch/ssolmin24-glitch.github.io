const { GAME } = require('./js/scenes.js');
const fs = require('fs');
const man = require('./shots/manifest.json');
const have = (n) => fs.existsSync(`shots/${n}.png`);
const S = GAME.scenes;
const label = (id) => id === 'ch4_end' ? '4장 끝 (자동 분기)' : (S[id].chapter || id);
const condTxt = (c) => { if (!c) return '그 외'; const p = [];
  if (c.stat) for (const k in c.stat) p.push(`${k} ${c.stat[k][0]}~${c.stat[k][1]}`);
  if (c.has) p.push(c.has.map(t => `'${t}' 있음`).join(', '));
  if (c.lacks) p.push(c.lacks.map(t => `'${t}' 없음`).join(', '));
  if (c.any) p.push(`'${c.any.join("' 또는 '")}' 중 하나`);
  return p.join(' · '); };
const chips = (e, add) => { const r = [];
  for (const k in (e || {})) r.push(`<span class="chip ${e[k] > 0 ? (k === '죄책감' ? 'bad' : 'up') : (k === '죄책감' ? 'up' : 'bad')}">${k} ${e[k] > 0 ? '▲' : '▼'}${Math.abs(e[k])}</span>`);
  (add || []).forEach(t => r.push(`<span class="chip tag">기록 +${t}</span>`));
  return r.join('') || '<span class="chip none">변화 없음</span>'; };
const img = (n, cls = '') => have(n) ? `<img class="${cls}" src="shots/${n}.png">` : '';
const nextBox = (id) => `<div class="next">→ <b>${label(id)}</b><small>${id}</small></div>`;

const order = ['title', 'p0_site', 'p0_item', 'village_map', 'ch1_house', 'ch2_house', 'opt_well', 'opt_wood', 'opt_wood_game', 'opt_empty', 'ch3_han', 'ch4_night', 'ch4_end', 'ch5_light', 'ch5_return', 'ch5_rescued', 'ch5_decide', 'ch5_decide_return', 'end_A', 'end_B', 'end_C', 'reflect'];
const cards = [];
let no = 0;
for (const id of order) {
  no++;
  let h = '';
  if (id === 'title') {
    h = `<div class="head"><span class="no">${no}</span><h2>타이틀 화면</h2><code>title</code></div>
    <div class="body"><div class="shots">${img('title', 'big')}</div>
    <div class="rows"><div class="row"><div class="lbl">시작하기</div><div class="eff"><span class="chip none">새 게임</span></div><div class="res"></div>${nextBox('p0_site')}</div>
    <div class="row"><div class="lbl">이어하기</div><div class="eff"><span class="chip none">저장된 지점부터 (없으면 비활성)</span></div><div class="res"></div><div class="next">→ <b>저장된 장면</b></div></div>
    <div class="row"><div class="lbl">설정 / 도움말</div><div class="eff"><span class="chip none">창만 열림</span></div><div class="res"></div><div class="next">→ 타이틀로 복귀</div></div></div></div>`;
  } else if (id === 'ch4_end') {
    h = `<div class="head"><span class="no">${no}</span><h2>4장 끝 · 자동 분기</h2><code>ch4_end</code><span class="tag2">화면 없음 · 조건만 확인</span></div>
    <div class="body"><div class="rows wide">${S.ch4_end.branch.map(b => `<div class="row"><div class="lbl">${b.when ? condTxt(b.when) : '그 외 모두'}</div><div class="eff"><span class="chip none">자동</span></div><div class="res">${b.next === 'ch5_rescued' ? img('ch5_rescued__main', 'sm') : img('ch5_light__main', 'sm')}</div>${nextBox(b.next)}</div>`).join('')}</div></div>`;
  } else if (id === 'village_map') {
    h = `<div class="head"><span class="no">${no}</span><h2>마을 지도 (허브)</h2><code>village_map</code><span class="tag2">집을 눌러 걸어가기 · 먼 길은 기력 소모</span></div>
    <div class="body"><div class="shots three">${img('village_map__m0', 'mid')}${img('village_map__m1', 'mid')}${img('village_map__m2', 'mid')}</div>
    <div class="cap3"><span>① 처음: 윗마을 첫 집·우물·장작더미·빈 집만 열림</span><span>② 첫 집 다녀온 뒤: 아랫마을 노부부 집 열림</span><span>③ 두 집 다녀온 뒤: 한 씨 집 열림 (다녀온 곳은 흐리게)</span></div>
    <div class="rows wide">${GAME.map.houses.map(hs => `<div class="row"><div class="lbl">${hs.name}</div><div class="eff">${hs.unlock ? `<span class="chip tag">열리는 조건: ${condTxt(hs.unlock).replace(/방문:h1/, '윗마을 첫 집').replace(/방문:h2/, '아랫마을 노부부 집')}</span>` : '<span class="chip none">처음부터 열림</span>'}</div><div class="res"></div>${nextBox(hs.scene)}</div>`).join('')}</div></div>`;
  } else if (id === 'opt_wood_game') {
    const sc = S[id];
    h = `<div class="head"><span class="no">${no}</span><h2>${sc.chapter} · 5초 놀이</h2><code>${id}</code><span class="tag2">5초 안에 가지 ${sc.goal}개 이상 줍기</span></div>
    <div class="body"><div class="shots four">${img('opt_wood_game__intro', 'mid')}${img('opt_wood_game__run', 'mid')}${img('opt_wood_game__success', 'mid')}${img('opt_wood_game__fail', 'mid')}</div>
    <div class="cap3 c4"><span>① 안내 → [시작]</span><span>② 5초 동안 가지를 누름</span><span>③ ${sc.goal}개 이상 = 성공</span><span>④ 미만 = 실패</span></div>
    <div class="rows wide"><div class="row"><div class="lbl">성공 (${sc.goal}개 이상)</div><div class="eff">${chips(sc.success.effects, sc.success.add)}</div><div class="res"></div>${nextBox(sc.success.next)}</div>
    <div class="row"><div class="lbl">실패</div><div class="eff">${chips(sc.fail.effects, sc.fail.add)}</div><div class="res"></div>${nextBox(sc.fail.next)}</div></div></div>`;
  } else {
    const sc = S[id];
    const first = have(id + '__first') ? img(id + '__first', 'big') : '';
    const text = [...(sc.text || [])];
    h = `<div class="head"><span class="no">${no}</span><h2>${sc.chapter}</h2><code>${id}</code>${sc.type === 'ending' ? '<span class="tag2 end">엔딩</span>' : ''}<span class="tag2">배경: ${sc.image}</span></div><div class="body">`;
    const hasMultiple = !!first;
    h += `<div class="shots ${hasMultiple ? 'two' : ''}">${first}${img(id + '__main', 'big')}</div>`;
    if (hasMultiple) h += `<div class="cap3"><span>첫 문장 (${(sc.text || []).length}줄 이상 문장이 한 줄씩 나옴)</span><span>${sc.choices ? '마지막 문장과 함께 선택지 등장' : '마지막 문장 → [계속]'}</span></div>`;
    const v = sc.variants ? Object.entries(sc.variants).map(([k, t]) => `<li><b>${k}</b> ${[].concat(t).join(' ')}</li>`).join('') : '';
    if (v) h += `<div class="var"><b>마음 상태(지각)에 따라 문장이 덧붙음</b><ul>${v}</ul></div>`;
    if (sc.choices) {
      h += `<div class="rows">`;
      sc.choices.forEach((c, i) => {
        const lab = c.label.replace(/\s{2,}/g, '<br><small>') + (/\s{2,}/.test(c.label) ? '</small>' : '');
        if (c.outcomes) {
          c.outcomes.forEach((o, j) => {
            const nm = man.find(m => m.scene === id && m.choice === i && m.oi === j);
            h += `<div class="row"><div class="lbl"><span class="n">${i + 1}</span>${lab}<div class="when">${condTxt(o.when)}일 때</div></div><div class="eff">${chips(o.effects, o.add)}</div><div class="res">${nm ? img(nm.name, 'res') : ''}</div>${nextBox(o.next)}</div>`;
          });
        } else {
          const nm = man.find(m => m.scene === id && m.choice === i && m.kind === 'result' && !m.alt);
          h += `<div class="row${c.require ? ' req' : ''}"><div class="lbl"><span class="n">${i + 1}</span>${lab}${c.require ? `<div class="when">조건: ${condTxt(c.require)}</div>` : ''}</div><div class="eff">${chips(c.effects, c.add)}</div><div class="res">${nm ? img(nm.name, 'res') : ''}</div>${nextBox(c.next)}</div>`;
        }
      });
      h += `</div>`;
      if (have(id + '__locked')) h += `<div class="lockrow"><div><b>조건이 안 맞으면 선택지가 잠긴 채 이유와 함께 보입니다</b></div>${img(id + '__locked', 'mid')}</div>`;
    } else if (sc.next) {
      h += `<div class="rows wide"><div class="row"><div class="lbl">[계속]</div><div class="eff"><span class="chip none">${id === 'ch5_rescued' ? '신뢰 ▲1 (장면 진입 시 자동)' : '변화 없음'}</span></div><div class="res"></div>${nextBox(sc.next)}</div></div>`;
    } else if (sc.type === 'reflect') {
      h += `<div class="rows wide"><div class="row"><div class="lbl">되돌아보기 질문 (마음 상태별)</div><div class="eff" style="grid-column:span 2">${Object.entries(sc.question).filter(([k]) => k !== '흔들림').map(([k, t]) => `<div><b>${k}</b> ${t}</div>`).join('')}</div>${'<div class="next">→ [처음부터 다시] = 타이틀</div>'}</div></div>`;
    }
    h += `</div>`;
  }
  cards.push(`<section class="card" id="c${no}">${h}</section>`);
}
const css = `
*{box-sizing:border-box;margin:0}body{background:#14121f;color:#eee;font-family:"Noto Sans CJK KR","Malgun Gothic",sans-serif;padding:24px;width:1800px}
.card{background:#1d1a30;border:1px solid #3a3560;border-radius:14px;padding:22px 26px;margin-bottom:28px}
.head{display:flex;align-items:center;gap:14px;margin-bottom:16px}.head h2{font-size:26px}.head code{color:#a9a4d6;font-size:15px;background:#2a2648;padding:2px 8px;border-radius:6px}
.no{background:#ffd9a3;color:#2a2440;font-weight:700;border-radius:50%;width:38px;height:38px;display:grid;place-items:center;font-size:20px}
.tag2{margin-left:auto;font-size:14px;color:#cfc8ea;background:#2d2950;padding:3px 10px;border-radius:99px}.tag2+.tag2{margin-left:0}.tag2.end{background:#6a4a3a;color:#ffd9a3;margin-left:auto}
.shots{display:flex;gap:14px}.shots.two img{width:calc(50% - 7px)}.big{width:880px;border-radius:8px;border:1px solid #3a3560}.shots.three img,.shots.four img{flex:1;min-width:0}
.mid{width:100%;border-radius:8px;border:1px solid #3a3560}.sm{width:300px;border-radius:6px}.shots.three{}
.cap3{display:flex;gap:14px;margin:6px 0 14px;font-size:14px;color:#bdb7e0}.cap3 span{flex:1}
.rows{display:flex;flex-direction:column;gap:10px;margin-top:14px}
.row{display:grid;grid-template-columns:380px 260px 640px 1fr;gap:16px;align-items:center;background:#252142;border-radius:10px;padding:10px 14px}
.row.req{border-left:4px solid #ffd9a3}.lbl{font-size:18px;line-height:1.35}.lbl small{font-size:14px;color:#cfc8ea}.n{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:#3a3560;margin-right:8px;font-size:15px}
.when{font-size:13px;color:#ffd9a3;margin-top:4px}.eff{display:flex;flex-wrap:wrap;gap:6px}
.chip{font-size:15px;padding:3px 10px;border-radius:99px;background:#33305a}.chip.up{background:#2f5a47;color:#b8f0d2}.chip.bad{background:#6a3a46;color:#ffc4cf}.chip.tag{background:#4a4370;color:#e3dcff}.chip.none{background:#2e2b4a;color:#a9a4d6}
.res img{width:100%;aspect-ratio:16/4.2;object-fit:cover;object-position:bottom;border-radius:6px;border:1px solid #3a3560}.next{font-size:18px;color:#ffd9a3}.next small{display:block;font-size:12px;color:#a9a4d6}
.var{margin-top:12px;font-size:14px;color:#cfc8ea;background:#221f3b;padding:8px 14px;border-radius:8px}.var ul{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:2px 20px;margin-top:4px}
.lockrow{display:grid;grid-template-columns:420px 380px;gap:16px;align-items:center;margin-top:14px;font-size:15px;color:#ffd9a3}
.rows.wide .row{grid-template-columns:420px 420px 320px 1fr}
`;
fs.writeFileSync('board.html', `<!doctype html><meta charset="utf-8"><style>${css}</style><body>${cards.join('')}</body>`);
console.log(cards.length, 'cards');
