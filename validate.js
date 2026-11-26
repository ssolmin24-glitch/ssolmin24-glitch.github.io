/* 사용법: node validate.js   (scenes.js 를 고친 뒤 실행하면 문제를 찾아 줍니다) */
const { GAME, getPerception, checkCondition, applyEffects, routeBetween, walkCost } = require("./js/scenes.js");
const S = GAME.scenes, M = GAME.map;
const problems = [], reach = new Set(), endings = {}, lockedSeen = new Set(), seen = new Set();
let nStates = 0, rescued = false;
const STAT = ["죄책감", "신뢰", "기력"];
const key = (id, st, tags, hero) => id + "|" + STAT.map(k => st[k]).join(",") + "|" + tags.slice().sort().join(",") + "|" + hero;
const pick = (list, st, tags) => list.find(o => checkCondition(o.when, st, tags)) || null;
function apply(o, st, tags) { applyEffects(o.effects, st); (o.add || []).forEach(t => { if (!tags.includes(t)) tags.push(t); }); }

function options(id, st, tags, hero) {
  const sc = S[id], out = [];
  if (!sc) { problems.push("없는 장면: " + id); return out; }
  const st1 = { ...st }, tags1 = [...tags];
  (sc.onEnter || []).forEach(o => { if (checkCondition(o.when, st1, tags1)) apply(o, st1, tags1); });
  if (sc.type === "branch") { const b = pick(sc.branch, st1, tags1); out.push({ next: b.next, st: st1, tags: tags1, hero }); return out; }
  if (sc.type === "map") {
    M.houses.forEach(h => {
      if (tags1.includes("방문:" + h.id) || !checkCondition(h.unlock, st1, tags1)) return;
      const r = routeBetween(hero, h.node || h.id); if (!r) { problems.push("길이 없음: " + h.id); return; }
      const s2 = { ...st1 }, t2 = [...tags1]; applyEffects({ 기력: -walkCost(r.length) }, s2); t2.push("방문:" + h.id);
      out.push({ next: h.scene, st: s2, tags: t2, hero: h.node || h.id });
    });
    if (!out.length) problems.push("지도에서 갈 곳이 없음");
    return out;
  }
  if (sc.type === "minigame") { [sc.success, sc.fail].forEach(o => { const s2 = { ...st1 }, t2 = [...tags1]; apply(o, s2, t2); out.push({ next: o.next, st: s2, tags: t2, hero }); }); return out; }
  if (sc.type === "reflect") return out;
  if (!sc.choices) { if (sc.next) out.push({ next: sc.next, st: st1, tags: tags1, hero }); return out; }
  sc.choices.forEach((c, i) => {
    if (c.require && !checkCondition(c.require, st1, tags1)) { if (c.locked) lockedSeen.add(id + "#" + i); return; }
    const s2 = { ...st1 }, t2 = [...tags1];
    const o = c.outcomes ? pick(c.outcomes, s2, t2) : c;
    if (!o) { problems.push("outcome 없음 " + id + "#" + i); return; }
    apply(o, s2, t2);
    if (!o.next) { problems.push("next 없음 " + id + "#" + i); return; }
    out.push({ next: o.next, st: s2, tags: t2, hero });
  });
  if (!out.length) problems.push("선택 가능한 선택지 없음: " + id);
  return out;
}
const stack = [{ id: GAME.meta.firstScene, st: { ...GAME.start }, tags: [], hero: M.startNode }];
while (stack.length) {
  const { id, st, tags, hero } = stack.pop();
  const k = key(id, st, tags, hero); if (seen.has(k)) continue; seen.add(k); nStates++; reach.add(id);
  const sc = S[id];
  if (sc.type === "ending") endings[sc.ending] = (endings[sc.ending] || 0) + 1;
  if (id === "ch5_rescued") rescued = true;
  if (sc.type === "reflect") { if (!sc.question[getPerception(st)]) problems.push("질문 없음"); continue; }
  options(id, st, tags, hero).forEach(o => stack.push({ id: o.next, st: o.st, tags: o.tags, hero: o.hero }));
}
Object.keys(S).forEach(id => {
  const sc = S[id], nx = [];
  if (sc.next) nx.push(sc.next);
  (sc.branch || []).forEach(b => nx.push(b.next));
  (sc.choices || []).forEach(c => { if (c.next) nx.push(c.next); (c.outcomes || []).forEach(o => o.next && nx.push(o.next)); });
  [sc.success, sc.fail].forEach(o => o && nx.push(o.next));
  nx.forEach(n => { if (!S[n]) problems.push(id + " -> 없는 장면 " + n); });
  if (!reach.has(id)) problems.push("도달할 수 없는 장면: " + id);
});
console.log("서로 다른 게임 상태 수:", nStates);
console.log("도달 가능한 엔딩:", endings, "| 쓰러짐 장면:", rescued);
console.log("잠금 선택지가 보인 곳:", [...lockedSeen].join(", "));
console.log("문제:", problems.length ? [...new Set(problems)] : "없음");
