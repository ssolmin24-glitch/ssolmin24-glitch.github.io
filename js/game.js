/* 「불씨」 게임 엔진 (game.js): scenes.js 를 읽어 화면에 보여 줍니다. */
(function () {
  const $ = (id) => document.getElementById(id);
  const el = {
    screen: $("screen"), bgA: $("bgA"), bgB: $("bgB"), chapter: $("chapterTitle"), status: $("status"),
    narration: $("narration"), choices: $("choices"), next: $("btnNext"), bottom: $("bottomArea"),
    map: $("mapLayer"), mini: $("miniLayer"), title: $("title"), settings: $("settings"), help: $("help"),
    mapPanel: $("mapPanel")
  };
  const overlaysOpen = () => !el.help.hidden || !el.settings.hidden || !el.mapPanel.hidden;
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
  function apply(o) { if (!o) return {}; const before = { ...state }; applyEffects(o.effects, state); applyTags(o, tags); syncWood(); return before; }
  /* 장작 개수가 1개 이상이면 "장작" 기록도 함께 붙여 둡니다 */
  function syncWood() { const i = tags.indexOf("장작"); if (state.장작 > 0 && i < 0) tags.push("장작"); if (!(state.장작 > 0) && i >= 0) tags.splice(i, 1); }
  function deltaText(before) {
    const parts = [];
    ["죄책감", "신뢰", "기력", "장작"].forEach((k) => { const d = state[k] - before[k]; if (d) parts.push(k + (d > 0 ? " ▲" : " ▼") + Math.abs(d)); });
    return parts.join("   ");
  }
  /* 조건이 맞는 첫 결과. chance 가 있으면 그 확률로만 뽑힘 (모닥불 등) */
  function pickOutcome(list) { return list.find((o) => checkCondition(o.when, state, tags) && (o.chance == null || Math.random() < o.chance)) || list[list.length - 1]; }

  /* ---------- 화면 요소 ---------- */
  function renderStatus(flash) {
    const names = ["죄책감", "신뢰", "기력"];
    el.status.innerHTML = names.map((k) => {
      let d = ""; for (let i = 0; i < 10; i++) d += `<i class="dot${i < state[k] ? " on" : ""}"></i>`;
      return `<span class="stat${flash && flash[k] ? " flash " + flash[k] : ""}" aria-label="${k} ${state[k]}"><span>${k}</span><span class="dots">${d}</span></span>`;
    }).join("") + `<span class="stat mood">마음 · ${perception()}</span>` + extraHtml(flash) + shardHtml();
  }
  const DAY_NAMES = ["", "첫째 날", "둘째 날", "셋째 날", "넷째 날", "다섯째 날", "여섯째 날"];
  function extraHtml(flash) {
    const day = state.날 ? `<span class="stat day">${DAY_NAMES[state.날] || state.날 + "일째"}</span>` : "";
    const wood = `<span class="stat wood${flash && flash.장작 ? " flash " + flash.장작 : ""}" aria-label="장작 ${state.장작}개">장작 · ${state.장작}</span>`;
    return `<span class="stat-row">${day}${wood}</span>`;
  }
  function shardHtml() {
    const n = tags.filter((t) => t.indexOf("조각:") === 0).length;
    return n ? `<span class="stat shard" aria-label="불씨 조각 ${n}개"><span>불씨 조각</span><span class="gems">${"✦".repeat(n)}</span></span>` : "";
  }
  function setBackground(key, video) {
    const next = bgFlip ? el.bgA : el.bgB, prev = bgFlip ? el.bgB : el.bgA;
    bgFlip = !bgFlip;
    next.className = "bg img-" + key + " show";
    next.innerHTML = "";
    if (video) {
      const v = document.createElement("video");
      v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true; v.setAttribute("playsinline", "");
      v.src = "videos/" + video + ".mp4";
      v.addEventListener("error", () => v.remove());
      next.appendChild(v); const pr = v.play(); if (pr && pr.catch) pr.catch(() => {});
    }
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
    state = Object.assign({ ...GAME.start }, s.state); tags = s.tags; hero = s.hero; hideTitle(); enterScene(s.id, s.opts || {});
  }
  function enterScene(id, opts) {
    opts = opts || {};
    /* "village_map" = 마지막으로 다녀온 곳에 맞는 갈림길 */
    if (id === "village_map" || (GAME.scenes[id] && GAME.scenes[id].type === "map")) id = (GAME.forkAt || {})[hero] || "fork1";
    /* 갈림길에 들어서는 순간: 기력이 바닥나면 쓰러지고, 오늘 3곳을 다녔으면 밤이 된다 */
    if (GAME.scenes[id].fork) {
      if (state.기력 <= 0) id = GAME.day.collapse;
      else if (state.걸음 >= GAME.day.steps) id = GAME.day.night;
    }
    sceneId = id; scene = GAME.scenes[id];
    if (scene.at) hero = scene.at;
    arr(scene.mark).forEach((t) => addTags([t]));
    store.set(SAVE, { id, opts, state: { ...state }, tags: tags.slice(), hero });
    stopMinigame(); pendingNext = pendingAction = null; clearChoices();
    (scene.onEnter || []).forEach((o) => { if (checkCondition(o.when, state, tags)) apply(o); });
    if (scene.type === "branch") { const b = pickOutcome(scene.branch); return enterScene(b.next); }
    el.chapter.textContent = scene.chapter || "";
    const alt = (scene.imageIf || []).find((x) => checkCondition(x.when, state, tags));
    setBackground(alt ? alt.image : (scene.image || "path_view"), scene.video);
    renderStatus();
    beats = arr(scene.text).slice();
    const v = scene.variants && scene.variants[perception()]; arr(v).forEach((t) => beats.push(t));
    (scene.textExtra || []).forEach((x) => { if (checkCondition(x.when, state, tags)) arr(x.text).forEach((t) => beats.push(t)); });
    if (opts.prefix) beats.unshift(opts.prefix);
    beatIdx = 0;
    el.mini.hidden = true; el.mapPanel.hidden = true;
    showBeat();
  }

  /* ---------- 한 줄씩 보여 주기 ---------- */
  function showBeat() {
    clearChoices();
    const last = beatIdx >= beats.length - 1;
    say(beats[beatIdx]);
    if (!last) { pendingAction = () => { beatIdx++; showBeat(); }; showNext(); return; }
    if (scene.type === "minigame") { pendingAction = runMinigame; showNext("시작"); return; }
    if (scene.type === "reflect") return showReflectEnd();
    if (scene.choices) return showChoices();
    pendingAction = () => enterScene(scene.next); showNext();
  }
  function showChoices() {
    if (scene.prompt) say(beats[beatIdx] + "\n" + scene.prompt);
    el.choices.innerHTML = "";
    let shown = 0;   /* 화면에 보이는 순서대로 1, 2, 3… 번호를 붙임 */
    scene.choices.forEach((c, i) => {
      const ok = checkCondition(c.require, state, tags);
      if (!ok && !c.locked) return;
      const b = document.createElement("button"); b.type = "button"; b.className = "choice-button";
      shown++; b.dataset.k = shown;
      b.innerHTML = `<span class="no">${shown}</span>${c.label}`;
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
    renderStatus(flashOf(before));
    clearChoices();
    const n = say(o.result || "");
    const d = deltaText(before);
    if (d) { const s = document.createElement("span"); s.className = "delta"; s.textContent = d; n.appendChild(s); }
    const nxt = o.next;
    if (!o.result && !d) return enterScene(nxt);   /* 결과 문장이 없으면 바로 다음 장면으로 */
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

  /* ---------- 지도 창 (이름·사건은 숨기고, 다녀온 곳만 드러남) ---------- */
  function openMap() {
    if (!el.title.hidden || !scene || scene.type === "minigame") return;
    const visited = {}, rej = {};
    GAME.map.houses.forEach((h) => { visited[h.id] = has("방문:" + h.id); rej[h.id] = has("거절:" + h.id) && !has("허락:" + h.id); });
    MapView.popup({ visited, rej, hero });
    el.mapPanel.hidden = false;
  }
  function flashOf(before) {
    const flash = {}; ["죄책감", "신뢰", "기력", "장작"].forEach((k) => { if (state[k] !== before[k]) flash[k] = state[k] > before[k] ? "up" : "down"; });
    return flash;
  }

  /* ---------- 5초 놀이: 장작 줍기 ---------- */
  /* data.wood : 곰 놀이에서 주워 온 장작 수 (결과 문장의 {n} 자리에 들어감) */
  function showMiniResult(o, data) {
    el.mini.hidden = true;
    if (o.outcomes) o = pickOutcome(o.outcomes);
    data = data || {};
    if (data.wood != null) o = Object.assign({}, o, { effects: Object.assign({}, o.effects, { 장작: data.wood }), result: String(o.result).replace("{n}", data.wood) });
    const before = apply(o);
    renderStatus(flashOf(before));
    clearChoices();
    const n = say(o.result); const d = deltaText(before);
    if (d) { const sp = document.createElement("span"); sp.className = "delta"; sp.textContent = d; n.appendChild(sp); }
    const nxt = o.next; pendingAction = () => enterScene(nxt); showNext();
  }

  /* 미니게임 4종: firewood(가지 줍기) / ice(얼음 깨기) / flame(불꽃 지키기) / approach(다가가기) */
  const MINI = {
    /* 장작 줍기 → 갑자기 곰과 눈이 마주침 → 도망치기
       sc.goal : 도망칠 때 눌러야 하는 횟수, sc.runSeconds : 도망칠 시간 */
    woodbear(field, hud, sc, end, clean) {
      let got = 0, phase = "pick", runs = 0, left = 0, sp, tick, warn, bearT;
      const goal = sc.goal || 9, runSecs = sc.runSeconds || 3.2;
      const paint = () => {
        hud.innerHTML = phase === "pick" ? `<span>한 손으로 줍는 중</span><span>주운 장작 ${got}</span>`
          : `<span>남은 시간 ${left.toFixed(1)}초</span><span>도망 ${runs} / ${goal}</span>`;
      };
      paint(); say("눈 속에서 드러나는 장작을 눌러 주워라.");
      function spawn() {
        if (phase !== "pick") return;
        const s = document.createElement("button"); s.type = "button"; s.className = "stick log"; s.setAttribute("aria-label", "장작");
        s.style.left = (8 + Math.random() * 80) + "%"; s.style.top = (30 + Math.random() * 60) + "%"; s.style.setProperty("--rot", (Math.random() * 60 - 30) + "deg");
        s.addEventListener("click", (e) => { e.stopPropagation(); if (phase !== "pick" || s.classList.contains("got")) return; got++; s.classList.add("got"); paint(); setTimeout(() => s.remove(), 200); });
        field.appendChild(s); setTimeout(() => s.remove(), 1500);
      }
      sp = setInterval(spawn, 700); spawn();
      const bearAt = 5200 + Math.random() * 2200;
      warn = setTimeout(() => { field.classList.add("uneasy"); say("…등 뒤가 서늘하다. 이상한 낌새가 든다."); }, bearAt - 1100);
      bearT = setTimeout(startRun, bearAt);
      function startRun() {
        phase = "run"; clearInterval(sp);
        field.querySelectorAll(".stick").forEach((x) => x.remove());
        field.classList.remove("uneasy"); field.classList.add("bear-on");
        field.insertAdjacentHTML("beforeend", `<div class="bear" aria-hidden="true"><i></i><i></i></div><div class="meter run-meter"><i></i></div><button type="button" class="big-btn run-btn" aria-label="도망친다"><span>도망친다!</span></button>`);
        say("고개를 들자 저 멀리 굴 앞에서 곰과 눈이 마주쳤다. 당장 뛰어!");
        const btn = field.querySelector(".run-btn"), bar = field.querySelector(".run-meter i");
        btn.focus();
        const t0 = performance.now(); left = runSecs; paint();
        btn.addEventListener("click", (e) => {
          e.stopPropagation(); runs++; bar.style.width = Math.min(100, runs / goal * 100) + "%";
          btn.style.transform = `translate(${(Math.random() * 2 - 1) * 70}px, ${(Math.random() * 2 - 1) * 26}px)`;
          paint(); if (runs >= goal) end(true, { wood: Math.min(6, got) });
        });
        tick = setInterval(() => { left = Math.max(0, runSecs - (performance.now() - t0) / 1000); paint(); if (left <= 0) end(false, { wood: Math.floor(Math.min(6, got) / 3) }); }, 100);
      }
      clean.push(() => { clearInterval(sp); clearInterval(tick); clearTimeout(warn); clearTimeout(bearT); });
    },
    firewood(field, hud, sc, end, clean) {
      const secs = sc.seconds, goal = sc.goal; let got = 0, left = secs;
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
      const tick = setInterval(() => { left = Math.max(0, secs - (performance.now() - t0) / 1000); paint(); if (left <= 0) end(got >= goal); }, 100);
      clean.push(() => { clearInterval(sp); clearInterval(tick); });
    },
    ice(field, hud, sc, end, clean) {
      const secs = sc.seconds, goal = sc.goal; let got = 0, left = secs;
      field.innerHTML = `<button type="button" class="big-btn ice-btn c0" aria-label="얼음 두드리기"><span>얼음</span></button><div class="meter"><i></i></div>`;
      const btn = field.querySelector(".ice-btn"), bar = field.querySelector(".meter i");
      const paint = () => { hud.innerHTML = `<span>남은 시간 ${left.toFixed(0)}초</span><span>두드린 횟수 ${got} / ${goal}</span>`; bar.style.width = Math.min(100, got / goal * 100) + "%"; btn.className = "big-btn ice-btn c" + Math.min(3, Math.floor(got / goal * 4)); };
      paint(); say("얼음을 두드려라. 빠르게, 계속.");
      btn.focus();
      btn.addEventListener("click", (e) => { e.stopPropagation(); got++; paint(); if (got >= goal) end(true); });
      const t0 = performance.now();
      const tick = setInterval(() => { left = Math.max(0, secs - (performance.now() - t0) / 1000); paint(); if (left <= 0) end(got >= goal); }, 100);
      clean.push(() => clearInterval(tick));
    },
    flame(field, hud, sc, end, clean) {
      const secs = sc.seconds; let level = 45, left = secs, last = performance.now();
      field.innerHTML = `<div class="stage"><div class="flame" aria-hidden="true"></div></div><button type="button" class="big-btn flame-btn" aria-label="불꽃 감싸기"><span>감싸 쥔다</span></button><div class="meter"><i></i></div>`;
      const fl = field.querySelector(".flame"), btn = field.querySelector(".flame-btn"), bar = field.querySelector(".meter i");
      const paint = () => { hud.innerHTML = `<span>남은 시간 ${left.toFixed(0)}초</span><span>불꽃 ${Math.round(level)}%</span>`; bar.style.width = level + "%"; fl.style.transform = `scale(${0.35 + level / 100 * 1.0})`; fl.style.opacity = 0.35 + level / 160; };
      paint(); say("불꽃이 흔들린다. 꺼지지 않게 계속 감싸라.");
      btn.focus();
      btn.addEventListener("click", (e) => { e.stopPropagation(); level = Math.min(100, level + 13); paint(); });
      const t0 = performance.now(); let raf;
      const loop = (now) => {
        const dt = (now - last) / 1000; last = now; level -= 24 * dt; left = Math.max(0, secs - (now - t0) / 1000); paint();
        if (level <= 0) return end(false);
        if (left <= 0) return end(true);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      clean.push(() => cancelAnimationFrame(raf));
    },
    approach(field, hud, sc, end, clean) {
      const rounds = sc.rounds || 3, need = sc.need || 2; let r = 0, ok = 0, ring = 1, active = false, raf, timer;
      field.innerHTML = `<div class="stage"><div class="target" aria-hidden="true"></div><div class="ring" aria-hidden="true"></div><div class="verdict" aria-live="polite"></div></div><button type="button" class="big-btn approach-btn" aria-label="멈추기"><span>멈춘다</span></button>`;
      const rg = field.querySelector(".ring"), btn = field.querySelector(".approach-btn"), vd = field.querySelector(".verdict");
      const paint = () => { hud.innerHTML = `<span>${Math.min(r + 1, rounds)} / ${rounds}번째</span><span>성공 ${ok} / ${need}</span>`; };
      say("원이 가운데 테두리에 겹칠 때 눌러라.");
      function nextRound() {
        if (r >= rounds) return end(ok >= need);
        paint(); vd.textContent = ""; ring = 1; active = true; const t0 = performance.now();
        const step = (now) => { ring = 1 - (now - t0) / 1500 * 0.85; rg.style.transform = `translate(-50%,-50%) scale(${Math.max(ring, 0.1)})`; if (ring <= 0.15) return judge(false); raf = requestAnimationFrame(step); };
        raf = requestAnimationFrame(step);
      }
      function judge(hit) {
        if (!active) return; active = false; cancelAnimationFrame(raf);
        if (hit) ok++; r++; vd.textContent = hit ? "숨을 죽였다" : "놓쳤다"; paint();
        timer = setTimeout(nextRound, 650);
      }
      btn.focus();
      btn.addEventListener("click", (e) => { e.stopPropagation(); if (active) judge(ring >= 0.36 && ring <= 0.6); });
      nextRound();
      clean.push(() => { cancelAnimationFrame(raf); clearTimeout(timer); });
    }
  };
  function runMinigame() {
    clearChoices(); el.mini.hidden = false; el.mini.innerHTML = "";
    const hud = document.createElement("div"); hud.className = "mini-hud";
    const field = document.createElement("div"); field.className = "mini-field " + (scene.game || "firewood");
    const skip = document.createElement("button"); skip.type = "button"; skip.className = "mini-skip"; skip.textContent = "건너뛰기";
    el.mini.append(hud, field, skip);
    const clean = []; let done = false;
    const end = (ok, data) => { if (done) return; done = true; clean.forEach((f) => f()); miniTimer = null; showMiniResult(ok ? scene.success : scene.fail, data); };
    miniTimer = { stop() { done = true; clean.forEach((f) => f()); } };
    skip.addEventListener("click", (e) => { e.stopPropagation(); end(false, scene.game === "woodbear" ? { wood: 1 } : undefined); });
    (MINI[scene.game] || MINI.firewood)(field, hud, scene, end, clean);
  }
  function stopMinigame() { if (miniTimer) { miniTimer.stop(); miniTimer = null; } }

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
    if (locked || overlaysOpen() || !el.title.hidden) return;
    if (pendingAction && !el.next.hidden) { const a = pendingAction; pendingAction = null; a(); }
  }
  el.next.addEventListener("click", (e) => { e.stopPropagation(); advance(); });
  el.bottom.addEventListener("click", (e) => { if (e.target.closest("button")) return; advance(); });
  document.addEventListener("keydown", (e) => {
    if (!el.title.hidden || overlaysOpen()) { if (e.key === "Escape") { el.help.hidden = true; el.settings.hidden = true; el.mapPanel.hidden = true; } return; }
    if (e.key === " " || e.key === "Enter") { if (document.activeElement && document.activeElement.tagName === "BUTTON" && document.activeElement !== el.next) return; e.preventDefault(); advance(); }
    else if (/^[1-5]$/.test(e.key)) { const b = el.choices.querySelector(`button[data-k="${e.key}"]:not(:disabled)`); if (b) b.click(); }
  });

  $("menuStart").addEventListener("click", startGame);
  $("menuContinue").addEventListener("click", continueGame);
  $("menuSettings").addEventListener("click", () => { el.settings.hidden = false; $("settingsNote").textContent = ""; });
  $("menuHelp").addEventListener("click", () => { el.help.hidden = false; });
  $("btnHelp").addEventListener("click", () => { el.help.hidden = false; });
  $("btnHelpClose").addEventListener("click", () => { el.help.hidden = true; });
  $("btnSettingsClose").addEventListener("click", () => { el.settings.hidden = true; });
  $("btnTitle").addEventListener("click", showTitle);
  $("btnMap").addEventListener("click", openMap);
  $("btnMapClose").addEventListener("click", () => { el.mapPanel.hidden = true; });
  $("btnRestart").addEventListener("click", () => { store.del(SAVE); startGame(); });
  $("optStatus").addEventListener("click", () => { settings.status = !settings.status; store.set(SET, settings); applySettings(); });
  $("optCalm").addEventListener("click", () => { settings.calm = !settings.calm; store.set(SET, settings); applySettings(); });
  $("optClear").addEventListener("click", () => { store.del(SAVE); $("menuContinue").disabled = true; $("settingsNote").textContent = "저장된 진행을 지웠어요."; });

  MapView.build(el.map, () => {});
  applySettings(); showTitle();

  /* 장면 캡처·점검용 (게임 진행에는 영향 없음) */
  window.EMBERS = {
    jump(id, s, t, h, opts) { state = Object.assign({ ...GAME.start }, s || {}); tags = (t || []).slice(); hero = h || GAME.map.startNode; syncWood(); hideTitle(); el.title.hidden = true; enterScene(id, opts || {}); },
    openMap,
    beat(i) { beatIdx = i; showBeat(); },
    beatsCount() { return beats.length; },
    choose, runMinigameResult(ok) { return ok; },
    get state() { return { state, tags, hero, sceneId, beats }; }
  };
})();
