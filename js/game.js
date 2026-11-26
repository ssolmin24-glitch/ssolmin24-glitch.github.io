/* 「불씨」 게임 엔진 (game.js): scenes.js 를 읽어 화면에 보여 줍니다. */
(function () {
  const $ = (id) => document.getElementById(id);
  const el = {
    screen: $("screen"), bgA: $("bgA"), bgB: $("bgB"), chapter: $("chapterTitle"), status: $("status"),
    narration: $("narration"), choices: $("choices"), next: $("btnNext"), bottom: $("bottomArea"),
    map: $("mapLayer"), mini: $("miniLayer"), title: $("title"), settings: $("settings"), help: $("help")
  };
  const SAVE = "embers-save-v1", SET = "embers-settings-v1";
  let state, tags, hero, sceneId, scene, beats, beatIdx, pendingNext = null, pendingAction = null, miniTimer = null;
  let settings = { status: true, calm: false }, bgFlip = false, locked = false;

  /* ---------- 저장 ---------- */
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const loadSave = () => store.get(SAVE);

  /* ---------- 도우미 ---------- */
  const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
  const perception = () => getPerception(state);
  const has = (t) => tags.includes(t);
  function addTags(list) { arr(list).forEach((t) => { if (!has(t)) tags.push(t); }); }
  function apply(o) { if (!o) return {}; const before = { ...state }; applyEffects(o.effects, state); addTags(o.add); return before; }
  function deltaText(before) {
    const parts = [];
    ["죄책감", "신뢰", "기력"].forEach((k) => { const d = state[k] - before[k]; if (d) parts.push(k + (d > 0 ? " ▲" : " ▼") + Math.abs(d)); });
    return parts.join("   ");
  }
  function pickOutcome(list) { return list.find((o) => checkCondition(o.when, state, tags)) || null; }

  /* ---------- 화면 요소 ---------- */
  function renderStatus(flash) {
    const names = ["죄책감", "신뢰", "기력"];
    el.status.innerHTML = names.map((k) => {
      let d = ""; for (let i = 0; i < 10; i++) d += `<i class="dot${i < state[k] ? " on" : ""}"></i>`;
      return `<span class="stat${flash && flash[k] ? " flash" : ""}" aria-label="${k} ${state[k]}"><span>${k}</span><span class="dots">${d}</span></span>`;
    }).join("") + `<span class="stat mood">마음 · ${perception()}</span>`;
  }
  function setBackground(key) {
    const next = bgFlip ? el.bgA : el.bgB, prev = bgFlip ? el.bgB : el.bgA;
    bgFlip = !bgFlip;
    next.className = "bg img-" + key + " show";
    prev.classList.remove("show");
  }
  function say(text, cls) {
    el.narration.className = "narration fade" + (cls ? " " + cls : "");
    el.narration.innerHTML = "";
    const p = document.createElement("span"); p.textContent = text; el.narration.appendChild(p);
    return el.narration;
  }
  function showNext(label) { el.next.hidden = false; el.next.textContent = label || "계속"; }
  function clearChoices() { el.choices.innerHTML = ""; el.choices.className = "choice-list"; el.next.hidden = true; }

  /* ---------- 장면 진입 ---------- */
  function startGame() {
    state = { ...GAME.start }; tags = []; hero = GAME.map.startNode;
    hideTitle(); enterScene(GAME.meta.firstScene);
  }
  function continueGame() {
    const s = loadSave(); if (!s) return startGame();
    state = s.state; tags = s.tags; hero = s.hero; hideTitle(); enterScene(s.id, s.opts || {});
  }
  function enterScene(id, opts) {
    opts = opts || {};
    sceneId = id; scene = GAME.scenes[id];
    store.set(SAVE, { id, opts, state: { ...state }, tags: tags.slice(), hero });
    stopMinigame(); pendingNext = pendingAction = null; clearChoices();
    (scene.onEnter || []).forEach((o) => { if (checkCondition(o.when, state, tags)) apply(o); });
    if (scene.type === "branch") { const b = pickOutcome(scene.branch); return enterScene(b.next); }
    el.chapter.textContent = scene.chapter || "";
    setBackground(scene.image || "path_view");
    renderStatus();
    beats = arr(scene.text).slice();
    const v = scene.variants && scene.variants[perception()]; arr(v).forEach((t) => beats.push(t));
    (scene.textExtra || []).forEach((x) => { if (checkCondition(x.when, state, tags)) arr(x.text).forEach((t) => beats.push(t)); });
    if (opts.prefix) beats.unshift(opts.prefix);
    beatIdx = 0;
    el.map.hidden = true; el.mini.hidden = true;
    if (scene.type === "map") { showMap(); return; }
    showBeat();
  }

  /* ---------- 한 줄씩 보여 주기 ---------- */
  function showBeat() {
    clearChoices();
    const last = beatIdx >= beats.length - 1;
    say(beats[beatIdx]);
    if (!last) { pendingAction = () => { beatIdx++; showBeat(); }; showNext(); return; }
    if (scene.type === "map") { return; }
    if (scene.type === "minigame") { pendingAction = runMinigame; showNext("시작"); return; }
    if (scene.type === "reflect") return showReflectEnd();
    if (scene.choices) return showChoices();
    pendingAction = () => enterScene(scene.next); showNext();
  }
  function showChoices() {
    if (scene.prompt) say(beats[beatIdx] + "\n" + scene.prompt);
    el.choices.innerHTML = "";
    scene.choices.forEach((c, i) => {
      const ok = checkCondition(c.require, state, tags);
      if (!ok && !c.locked) return;
      const b = document.createElement("button"); b.type = "button"; b.className = "choice-button";
      b.innerHTML = `<span class="no">${i + 1}</span>${c.label}`;
      if (!ok) {
        b.disabled = true;
        const why = (c.locked.find((l) => checkCondition(l.when, state, tags)) || c.locked[0]).text;
        b.innerHTML += `<span class="why">${why}</span>`;
      } else b.addEventListener("click", (e) => { e.stopPropagation(); choose(i); });
      b.dataset.i = i; el.choices.appendChild(b);
    });
  }
  function choose(i) {
    if (locked) return;
    const c = scene.choices[i];
    const o = c.outcomes ? pickOutcome(c.outcomes) : c;
    const before = apply(o);
    const flash = {}; ["죄책감", "신뢰", "기력"].forEach((k) => { if (state[k] !== before[k]) flash[k] = 1; });
    renderStatus(flash);
    clearChoices();
    const n = say(o.result || "");
    const d = deltaText(before);
    if (d) { const s = document.createElement("span"); s.className = "delta"; s.textContent = d; n.appendChild(s); }
    const nxt = o.next;
    pendingAction = () => enterScene(nxt); showNext();
  }
  function showReflectEnd() {
    const q = scene.question[perception()] || scene.question.흔들림;
    say(q + "\n" + (scene.note || ""));
    el.choices.className = "choice-list reflect-actions";
    const b = document.createElement("button"); b.type = "button"; b.className = "choice-button"; b.textContent = "처음부터 다시";
    b.addEventListener("click", (e) => { e.stopPropagation(); store.del(SAVE); showTitle(); });
    el.choices.appendChild(b);
    store.del(SAVE);
  }

  /* ---------- 마을 지도 ---------- */
  function houseState(h) {
    if (has("방문:" + h.id)) return { state: "done", cost: 0 };
    if (!checkCondition(h.unlock, state, tags)) return { state: "locked", cost: 0 };
    const r = routeBetween(hero, h.node || h.id);
    return { state: "available", cost: r ? walkCost(r.length) : 0 };
  }
  function refreshMap() {
    const status = {}; GAME.map.houses.forEach((h) => { status[h.id] = houseState(h); });
    MapView.update({ status, hero });
  }
  function showMap() {
    el.map.hidden = false; MapView.show(); MapView.clearTrail(); refreshMap();
    say(beats[beatIdx]);
  }
  function onHouseClick(id) {
    if (!scene || scene.type !== "map" || locked) return;
    const h = GAME.map.houses.find((x) => x.id === id), s = houseState(h);
    if (s.state === "locked") { say(h.hint || "아직 갈 수 없다."); return; }
    if (s.state === "done") return;
    const r = routeBetween(hero, h.node || h.id);
    const cost = walkCost(r.length);
    locked = true;
    MapView.walk(r.points, () => {
      locked = false;
      addTags(["방문:" + id]); hero = h.node || h.id;
      const before = { ...state }; applyEffects({ 기력: -cost }, state);
      enterScene(h.scene, cost ? { prefix: "먼 길을 걸어 숨이 차다." } : {});
    });
  }

  /* ---------- 5초 놀이: 장작 줍기 ---------- */
  function runMinigame() {
    clearChoices(); el.mini.hidden = false; el.mini.innerHTML = "";
    const secs = scene.seconds, goal = scene.goal; let got = 0, left = secs;
    const hud = document.createElement("div"); hud.className = "mini-hud";
    const field = document.createElement("div"); field.className = "mini-field";
    el.mini.append(hud, field);
    const paint = () => { hud.innerHTML = `<span>남은 시간 ${left.toFixed(0)}초</span><span>주운 가지 ${got} / ${goal}</span>`; };
    paint(); say("눈 사이의 마른 가지를 눌러 주워라.");
    const t0 = performance.now();
    function spawn() {
      const s = document.createElement("button"); s.type = "button"; s.className = "stick"; s.setAttribute("aria-label", "마른 가지");
      s.style.left = Math.random() * 88 + "%"; s.style.top = Math.random() * 78 + "%"; s.style.setProperty("--rot", (Math.random() * 60 - 30) + "deg");
      s.addEventListener("click", (e) => { e.stopPropagation(); if (s.classList.contains("got")) return; got++; s.classList.add("got"); paint(); setTimeout(() => s.remove(), 200); });
      field.appendChild(s); setTimeout(() => s.remove(), 1300);
    }
    const sp = setInterval(spawn, 420); spawn();
    const tick = setInterval(() => {
      left = Math.max(0, secs - (performance.now() - t0) / 1000); paint();
      if (left <= 0) { finish(); }
    }, 100);
    miniTimer = { sp, tick };
    function finish() {
      stopMinigame(); el.mini.hidden = true;
      const o = got >= goal ? scene.success : scene.fail;
      const before = apply(o); renderStatus();
      clearChoices();
      const n = say(o.result); const d = deltaText(before);
      if (d) { const s = document.createElement("span"); s.className = "delta"; s.textContent = d; n.appendChild(s); }
      const nxt = o.next; pendingAction = () => enterScene(nxt); showNext();
    }
  }
  function stopMinigame() { if (miniTimer) { clearInterval(miniTimer.sp); clearInterval(miniTimer.tick); miniTimer = null; } }

  /* ---------- 타이틀 / 설정 ---------- */
  function showTitle() {
    el.title.hidden = false; requestAnimationFrame(() => el.title.classList.remove("hide"));
    $("menuContinue").disabled = !loadSave();
  }
  function hideTitle() { el.title.classList.add("hide"); setTimeout(() => { if (el.title.classList.contains("hide")) el.title.hidden = true; }, 700); }
  function applySettings() {
    document.body.classList.toggle("hide-status", !settings.status);
    document.body.classList.toggle("calm", settings.calm);
    $("optStatus").textContent = "상태 표시: " + (settings.status ? "켜짐" : "꺼짐");
    $("optCalm").textContent = "움직임 줄이기: " + (settings.calm ? "켜짐" : "꺼짐");
    $("optStatus").setAttribute("aria-pressed", settings.status); $("optCalm").setAttribute("aria-pressed", settings.calm);
  }
  settings = Object.assign(settings, store.get(SET) || {});

  /* ---------- 입력 ---------- */
  function advance() {
    if (locked || !el.help.hidden || !el.settings.hidden || !el.title.hidden) return;
    if (pendingAction && !el.next.hidden) { const a = pendingAction; pendingAction = null; a(); }
  }
  el.next.addEventListener("click", (e) => { e.stopPropagation(); advance(); });
  el.bottom.addEventListener("click", (e) => { if (e.target.closest("button")) return; advance(); });
  document.addEventListener("keydown", (e) => {
    if (!el.title.hidden || !el.help.hidden || !el.settings.hidden) { if (e.key === "Escape") { el.help.hidden = true; el.settings.hidden = true; } return; }
    if (e.key === " " || e.key === "Enter") { if (document.activeElement && document.activeElement.tagName === "BUTTON" && document.activeElement !== el.next) return; e.preventDefault(); advance(); }
    else if (/^[1-5]$/.test(e.key)) { const b = el.choices.querySelector(`button[data-i="${+e.key - 1}"]:not(:disabled)`); if (b) b.click(); }
  });

  $("menuStart").addEventListener("click", startGame);
  $("menuContinue").addEventListener("click", continueGame);
  $("menuSettings").addEventListener("click", () => { el.settings.hidden = false; $("settingsNote").textContent = ""; });
  $("menuHelp").addEventListener("click", () => { el.help.hidden = false; });
  $("btnHelp").addEventListener("click", () => { el.help.hidden = false; });
  $("btnHelpClose").addEventListener("click", () => { el.help.hidden = true; });
  $("btnSettingsClose").addEventListener("click", () => { el.settings.hidden = true; });
  $("btnTitle").addEventListener("click", showTitle);
  $("btnRestart").addEventListener("click", () => { store.del(SAVE); startGame(); });
  $("optStatus").addEventListener("click", () => { settings.status = !settings.status; store.set(SET, settings); applySettings(); });
  $("optCalm").addEventListener("click", () => { settings.calm = !settings.calm; store.set(SET, settings); applySettings(); });
  $("optClear").addEventListener("click", () => { store.del(SAVE); $("menuContinue").disabled = true; $("settingsNote").textContent = "저장된 진행을 지웠어요."; });

  MapView.build(el.map, onHouseClick);
  applySettings(); showTitle();

  /* 장면 캡처·점검용 (게임 진행에는 영향 없음) */
  window.EMBERS = {
    jump(id, s, t, h, opts) { state = Object.assign({ ...GAME.start }, s || {}); tags = (t || []).slice(); hero = h || GAME.map.startNode; hideTitle(); el.title.hidden = true; enterScene(id, opts || {}); },
    beat(i) { beatIdx = i; showBeat(); },
    beatsCount() { return beats.length; },
    choose, runMinigameResult(ok) { return ok; },
    get state() { return { state, tags, hero, sceneId, beats }; }
  };
})();
