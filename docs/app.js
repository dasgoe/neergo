/* NEERGO v0.9 — Success-Bundle: écouter, lire, écrire, parler.
   Geen accounts. Voortgang op het toestel. Gratis: data/demo.json. Betaald: POST api/unlock (Cloudflare).
   Testfase op GitHub Pages: code TEST-2027 laadt data/pack-test.json (alleen op onderstaande adressen). */
(function () {
  "use strict";

  var TEST_CODE = "TEST-2027";
  // Bij de overstap naar Cloudflare: "|ce1dneerlandais\.be" weghalen en data/pack-test.json verwijderen.
  var IS_TEST_HOST = /github\.io$|ce1dneerlandais\.be$|^localhost$|^127\.0\.0\.1$/.test(location.hostname);
  var PARENT_URL = location.origin + location.pathname.replace(/app\.html$/, "");

  var MODULES = [
    { id: "audition", name: "Écouter", icon: "🎧", line: "Attrape les heures, les chiffres, les « maar »." },
    { id: "lecture", name: "Lire", icon: "🔎", line: "Compare l'annonce et trouve ce qui ne va pas." },
    { id: "ecrit", name: "Écrire", icon: "✍️", line: "Remplis chaque point, atteins l'objectif de mots." },
    { id: "oral", name: "Parler", icon: "🎤", line: "Réponds à voix haute en 30 secondes." }
  ];

  var $screen = document.getElementById("screen");
  var $streak = document.getElementById("streak");
  var $xp = document.getElementById("xp");
  var $back = document.getElementById("back");

  // ---------- opslag ----------
  var mem = {};
  function load(k, d) { try { var v = localStorage.getItem("neergo_" + k); return v === null ? (k in mem ? mem[k] : d) : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } }
  function save(k, v) { mem[k] = v; try { localStorage.setItem("neergo_" + k, JSON.stringify(v)); } catch (e) {} }
  function deviceId() {
    var id = load("device", null);
    if (!id) {
      var a = new Uint8Array(12); crypto.getRandomValues(a);
      id = Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
      save("device", id);
    }
    return id;
  }

  // ---------- streak, XP, voortgang ----------
  function dayKey(off) { var d = new Date(); d.setDate(d.getDate() - (off || 0)); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function currentStreak() { var s = load("streak", { n: 0, last: "" }); return (s.last === dayKey(0) || s.last === dayKey(1)) ? s.n : 0; }
  function bumpStreak() {
    var s = load("streak", { n: 0, last: "" });
    if (s.last === dayKey(0)) return;
    s.n = (s.last === dayKey(1)) ? s.n + 1 : 1; s.last = dayKey(0); save("streak", s);
  }
  function addXp(n) { save("xp", load("xp", 0) + n); }
  function markDone(id) { var d = load("done", {}); d[id] = 1; save("done", d); }
  function isDone(id) { return !!load("done", {})[id]; }
  function paintStats() { $streak.textContent = "🔥 " + currentStreak(); $xp.textContent = load("xp", 0) + " XP"; }
  function reward(ok, id, xp) {
    if (ok) { addXp(xp || 10); bumpStreak(); markDone(id); }
    if (navigator.vibrate) { try { navigator.vibrate(ok ? [60, 40, 60] : 180); } catch (e) {} }
    paintStats();
  }

  // ---------- helpers ----------
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function each(sel, fn) { Array.prototype.forEach.call($screen.querySelectorAll(sel), fn); }
  function byId(id) { return document.getElementById(id); }
  function getJSON(url) { return fetch(url, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function words(s) { return (s.trim().match(/[A-Za-zÀ-ÿ0-9'’-]+/g) || []).length; }
  function top() { window.scrollTo(0, 0); }

  // ---------- audio ----------
  var player = null, rate = load("rate", 0.75), nlVoice = null;
  function pickVoice() {
    if (!("speechSynthesis" in window)) return;
    var v = speechSynthesis.getVoices();
    nlVoice = v.filter(function (x) { return /^nl[-_]BE/i.test(x.lang); })[0] || v.filter(function (x) { return /^nl[-_]NL/i.test(x.lang); })[0] || v.filter(function (x) { return /^nl/i.test(x.lang); })[0] || null;
  }
  if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function stopAudio() { if (player) { player.pause(); player = null; } if ("speechSynthesis" in window) speechSynthesis.cancel(); }
  function say(text, src, card, r) {
    stopAudio();
    if (card) card.classList.add("playing");
    var done = function () { if (card) card.classList.remove("playing"); };
    var useRate = r || rate;
    if (src) { player = new Audio(src); player.playbackRate = useRate; player.onended = done; player.onerror = done; player.play().catch(done); return; }
    if (!("speechSynthesis" in window)) { done(); return; }
    var u = new SpeechSynthesisUtterance(text);
    u.lang = nlVoice ? nlVoice.lang : "nl-BE"; if (nlVoice) u.voice = nlVoice;
    u.rate = useRate < 1 ? 0.7 : 0.95; u.onend = done; u.onerror = done;
    speechSynthesis.speak(u);
  }
  function voiceNote(src) {
    if (src || nlVoice) return "";
    return '<p class="audio-note">Pas de voix néerlandaise sur cet appareil. Essaie Chrome ou Safari.</p>';
  }
  function audioCard(withSpeeds) {
    return '<div class="audio" id="card"><button class="play" id="play" aria-label="Écouter">▶</button>' +
      '<div class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
      (withSpeeds ? '<div class="speeds"><button class="speed' + (rate < 1 ? " on" : "") + '" data-r="0.75">Lent</button><button class="speed' + (rate >= 1 ? " on" : "") + '" data-r="1">Normal</button></div>' : "") +
      "%NOTE%</div>";
  }
  function wireSpeeds() {
    each(".speed", function (b) {
      b.onclick = function () { rate = parseFloat(b.getAttribute("data-r")); save("rate", rate); each(".speed", function (x) { x.classList.toggle("on", x === b); }); };
    });
  }
  function feedback(ok, title, bodyHtml, last, onNext) {
    var fb = byId("fb");
    fb.innerHTML = '<div class="feedback"><h3 class="' + (ok ? "good" : "bad") + '">' + title + "</h3>" + bodyHtml +
      '<button class="btn" id="next">' + (last ? "Terminer" : "Suivant") + " <span>→</span></button></div>";
    byId("next").onclick = onNext;
    byId("next").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // ---------- data ----------
  var FREE = null, PACK = null;
  function pool(mod) { return FREE[mod].concat(PACK ? PACK[mod] : []); }

  // ---------- hub ----------
  function showHub() {
    stopAudio(); $back.hidden = true; top();
    var html = '<h1 class="h1">Choisis ton entraînement</h1><div class="rows">';
    MODULES.forEach(function (m) {
      var all = pool(m.id), done = all.filter(function (it) { return isDone(it.id); }).length;
      html += '<button class="row" data-m="' + m.id + '"><span class="row-ico" aria-hidden="true">' + m.icon + '</span><span class="row-txt"><b>' + m.name + "</b><small>" + esc(m.line) + "</small>" +
        '<span class="meter"><i style="width:' + Math.round(done / all.length * 100) + '%"></i></span></span><span class="row-n">' + done + "/" + all.length + "</span></button>";
    });
    html += "</div>";
    if (!PACK) html += '<form class="codebox" id="codeForm" autocomplete="off"><label for="code">Tu as un code ? Entre-le ici :</label>' +
      '<div class="coderow"><input type="text" id="code" placeholder="NEER-XXXX-XXXX" maxlength="20" required><button class="codebtn" type="submit" id="go">OK</button></div>' +
      '<p class="error" id="err" role="alert"></p><p class="small muted">Pas de code ? Tes parents peuvent l\'acheter sur <a href="index.html">la page parents</a>.</p></form>';
    $screen.innerHTML = html;
    each(".row", function (b) { b.onclick = function () { runModule(b.getAttribute("data-m")); }; });
    if (byId("codeForm")) bindCodeForm();
  }

  // ---------- module-run ----------
  var run = null;
  function runModule(mod, list) {
    var items = list || pool(mod);
    run = { mod: mod, items: items, i: 0, score: 0, wrong: [] };
    $back.hidden = false;
    next();
  }
  function next() {
    stopAudio(); top();
    var it = run.items[run.i];
    var last = run.i === run.items.length - 1;
    var go = function (ok) { if (ok) run.score++; else run.wrong.push(it); };
    var advance = function () { if (last) endModule(); else { run.i++; next(); } };
    var head = '<div class="progress"><div id="bar" style="width:' + (run.i / run.items.length * 100) + '%"></div></div>' +
      '<p class="qtag">' + esc(it.label) + " · " + (run.i + 1) + "/" + run.items.length + "</p>";
    ({ audition: renderAudition, lecture: renderLecture, ecrit: renderEcrit, oral: renderOral })[it.type](it, head, go, last, advance);
  }
  function endModule() {
    stopAudio(); top();
    var m = MODULES.filter(function (x) { return x.id === run.mod; })[0];
    if (!PACK) return showLock(m.name);
    var wrong = run.wrong;
    $screen.innerHTML = '<div class="panel" style="text-align:center"><div class="kicker">' + esc(m.name) + ' · série terminée</div><div class="big">' + run.score + "/" + run.items.length + "</div>" +
      '<p class="sub">' + (wrong.length ? "Refais tes erreurs tout de suite : c'est là que tu gagnes des points." : "Parfait. Passe à un autre module.") + "</p></div>" +
      '<div class="stack">' + (wrong.length ? '<button class="btn" id="redo">Refaire mes erreurs (' + wrong.length + ") →</button>" : "") +
      '<button class="btn white" id="hub">Retour aux modules</button></div>';
    if (byId("redo")) byId("redo").onclick = function () { runModule(run.mod, shuffle(wrong)); };
    byId("hub").onclick = showHub;
  }

  // ---------- 1. ÉCOUTER ----------
  function highlight(nl, key) { var i = nl.indexOf(key); return i < 0 ? esc(nl) : esc(nl.slice(0, i)) + "<mark>" + esc(key) + "</mark>" + esc(nl.slice(i + key.length)); }
  function renderAudition(it, head, go, last, advance) {
    var opts = shuffle(it.options.map(function (t, k) { return { t: t, ok: k === it.correct }; }));
    $screen.innerHTML = head + '<p class="question">' + esc(it.q) + "</p>" + audioCard(true).replace("%NOTE%", voiceNote(it.audio)) +
      '<div class="options">' + opts.map(function (o, k) { return '<button class="opt" data-k="' + k + '">' + esc(o.t) + "</button>"; }).join("") + '</div><div id="fb"></div>';
    byId("play").onclick = function () { say(it.nl, it.audio, byId("card")); };
    wireSpeeds();
    each(".opt", function (b) {
      b.onclick = function () {
        stopAudio();
        var k = +b.getAttribute("data-k"), ok = opts[k].ok;
        each(".opt", function (x, j) { x.disabled = true; x.classList.add(opts[j].ok ? "good" : (j === k ? "bad" : "dim")); });
        go(ok); reward(ok, it.id);
        feedback(ok, ok ? "Bien joué ! +10 XP" : "Raté. Regarde le piège :", '<p class="nl">' + highlight(it.nl, it.key) + '</p><p class="tip">' + esc(it.tip) + "</p>", last, advance);
      };
    });
  }

  // ---------- 2. LIRE ----------
  function renderLecture(it, head, go, last, advance) {
    $screen.innerHTML = head + '<p class="question">Cette offre convient-elle ? Touche ce qui pose problème.</p>' +
      '<div class="criteria"><div class="kicker">Ce qu\'on cherche</div><ol>' + it.criteria.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ol></div>" +
      '<div class="ad"><div class="ad-title">' + esc(it.title) + "</div>" +
      it.frags.map(function (f, k) { return '<button class="frag" data-k="' + k + '">' + esc(f.t) + "</button>"; }).join("") + "</div>" +
      '<div class="stack"><button class="btn" id="check">Valider</button><button class="btn ghost" id="none">Tout convient</button></div><div id="fb"></div>';
    each(".frag", function (b) { b.onclick = function () { b.classList.toggle("sel"); }; });
    var finish = function (noneClaimed) {
      var picked = [];
      each(".frag", function (b, k) { if (b.classList.contains("sel")) picked.push(k); b.disabled = true; });
      if (noneClaimed) picked = [];
      var wrongPick = false, missed = false;
      it.frags.forEach(function (f, k) {
        var sel = picked.indexOf(k) >= 0, bad = f.c !== null;
        var el = $screen.querySelectorAll(".frag")[k];
        if (bad) { el.classList.add(sel ? "good" : "miss"); if (!sel) missed = true; el.innerHTML += ' <em>✗ ' + esc(it.criteria[f.c]) + "</em>"; }
        else if (sel) { el.classList.add("bad"); wrongPick = true; }
      });
      var ok = !wrongPick && !missed;
      byId("check").parentNode.classList.add("done-hide");
      go(ok); reward(ok, it.id);
      feedback(ok, ok ? "Bien vu ! +10 XP" : (missed ? "Il y avait un problème caché :" : "Ça, c'était correct :"), '<p class="tip">' + esc(it.tip) + "</p>", last, advance);
    };
    byId("check").onclick = function () { finish(false); };
    byId("none").onclick = function () { each(".frag", function (b) { b.classList.remove("sel"); }); finish(true); };
  }

  // ---------- 3. ÉCRIRE ----------
  var CONNECTORS = /\b(want|maar|omdat|en|dus|daarna|ook|als)\b/i;
  function renderEcrit(it, head, go, last, advance) {
    $screen.innerHTML = head + '<p class="question">' + esc(it.task) + "</p>" +
      '<div class="kicker">Phrases utiles — touche pour ajouter</div><div class="chips">' +
      it.chunks.map(function (c, k) { return '<button class="chip" data-k="' + k + '">' + esc(c) + "</button>"; }).join("") + "</div>" +
      it.fields.map(function (f, k) { return '<label for="f' + k + '">' + (k + 1) + ". " + esc(f) + '</label><textarea id="f' + k + '" rows="3" spellcheck="false" lang="nl"></textarea>'; }).join("") +
      '<div class="counter" id="counter"><span id="wc">0</span> / ' + it.target + ' mots <span class="hint">objectif</span></div>' +
      '<button class="btn" id="check">Vérifier mon texte</button><div id="fb"></div>';
    var active = byId("f0");
    each("textarea", function (t) { t.onfocus = function () { active = t; }; t.oninput = count; });
    each(".chip", function (c) {
      c.onclick = function () {
        var txt = it.chunks[+c.getAttribute("data-k")];
        active.value = (active.value.trim() ? active.value.trim() + " " : "") + txt;
        active.focus(); var p = active.value.indexOf("…"); if (p >= 0) active.setSelectionRange(p, p + 1);
        count();
      };
    });
    function total() { var n = 0; each("textarea", function (t) { n += words(t.value.replace(/…/g, "")); }); return n; }
    function count() { var n = total(); byId("wc").textContent = n; byId("counter").classList.toggle("ok", n >= it.target); }
    byId("check").onclick = function () {
      var vals = []; each("textarea", function (t) { vals.push(t.value); });
      var all = vals.join(" ");
      var checks = [
        { ok: total() >= it.target, t: "Au moins " + it.target + " mots (" + total() + ")" },
        { ok: vals.every(function (v) { return words(v.replace(/…/g, "")) >= 3; }), t: "Les " + it.fields.length + " points sont remplis" },
        { ok: all.indexOf("…") < 0, t: "Plus de « … » à compléter" },
        { ok: CONNECTORS.test(all), t: "Au moins un mot-lien (want, maar, en, daarna…)" }
      ];
      var ok = checks.every(function (c) { return c.ok; });
      if (ok) { reward(true, it.id, 20); go(true); } else { go(false); paintStats(); }
      byId("check").classList.add("done-hide"); each("textarea", function (t) { t.readOnly = true; }); each(".chip", function (c) { c.disabled = true; });
      feedback(ok, ok ? "Texte complet ! +20 XP" : "Presque. Ce qui manque :",
        '<ul class="checks">' + checks.map(function (c) { return '<li class="' + (c.ok ? "y" : "n") + '">' + (c.ok ? "✓ " : "✗ ") + esc(c.t) + "</li>"; }).join("") + "</ul>" +
        '<div class="kicker" style="margin-top:14px">Exemple de réponse</div><p class="nl">' + esc(it.model) + "</p>" +
        '<p class="tip">On ne corrige pas tes fautes ici : on vérifie que ton texte est complet. Compare avec l\'exemple.</p>', last, advance);
    };
  }

  // ---------- 4. PARLER ----------
  function renderOral(it, head, go, last, advance) {
    var timer = null;
    $screen.innerHTML = head + '<p class="question">Écoute la question et réponds à voix haute.</p>' +
      audioCard(false).replace("%NOTE%", voiceNote("")) +
      '<div class="kicker">Dans ta réponse, dis :</div><ul class="list cues">' + it.cues.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>" +
      '<div id="stage"><button class="btn" id="start">Je réponds — ' + it.seconds + " s</button></div><div id=\"fb\"></div>";
    byId("play").onclick = function () { say(it.prompt, "", byId("card"), 1); };
    byId("start").onclick = function () {
      stopAudio();
      var left = it.seconds;
      byId("stage").innerHTML = '<div class="timer"><span id="sec">' + left + '</span><small>Parle !</small></div><button class="btn white" id="stop">J\'ai fini</button>';
      timer = setInterval(function () { left--; if (byId("sec")) byId("sec").textContent = left; if (left <= 0) review(); }, 1000);
      byId("stop").onclick = review;
    };
    function review() {
      clearInterval(timer);
      byId("stage").innerHTML = "";
      var items = ["J'ai répondu tout de suite", "J'ai fait des phrases complètes", "J'ai dit les " + it.cues.length + " infos"];
      feedback(true, "Compare avec le modèle :",
        '<p class="nl">' + esc(it.model) + '</p><button class="btn ghost" id="model">▶ Écouter le modèle</button>' +
        '<div class="kicker" style="margin-top:16px">Sois honnête :</div><div class="selfcheck">' +
        items.map(function (t, k) { return '<label class="tick"><input type="checkbox" data-k="' + k + '"> ' + esc(t) + "</label>"; }).join("") + "</div>", last, function () {
          var n = $screen.querySelectorAll(".selfcheck input:checked").length, ok = n === items.length;
          go(ok); reward(ok, it.id, 5 + n * 5);
          advance();
        });
      byId("model").onclick = function () { say(it.model, "", null, 1); };
    }
  }

  // ---------- code & slot ----------
  var MESSAGES = { code: "Ce code ne marche pas. Vérifie les lettres et les tirets.", devices: "Ce code est déjà utilisé sur 2 appareils.", expired: "Ce code a expiré.", network: "Pas de connexion. Réessaie dans un moment." };
  function shareLink() {
    var msg = "Salut ! J'ai testé un entraînement pour le CE1D néerlandais (écouter, lire, écrire, parler). Tu peux regarder ? " + PARENT_URL;
    return "https://wa.me/?text=" + encodeURIComponent(msg);
  }
  function showLock(moduleName) {
    stopAudio(); top(); $back.hidden = false;
    $screen.innerHTML = '<div class="panel">' +
      (moduleName ? '<div class="kicker">' + esc(moduleName) + " · gratuit terminé</div>" : '<div class="kicker">Accès complet</div>') +
      "<h2>Débloque la suite</h2>" +
      '<p class="sub">Toutes les séries des 4 modules, jusqu\'à l\'examen de juin.</p>' +
      '<a class="btn" id="share" target="_blank" rel="noopener">Envoie à tes parents <span>→</span></a>' +
      '<p class="sub small">Ça ouvre WhatsApp avec un message prêt. Tu choisis à qui l\'envoyer.</p>' +
      '<form id="codeForm" autocomplete="off"><label for="code">J\'ai déjà un code</label>' +
      '<input type="text" id="code" placeholder="NEER-XXXX-XXXX" maxlength="20" required><p class="error" id="err" role="alert"></p>' +
      '<button class="btn white" type="submit" id="go">Débloquer</button></form></div>' +
      '<a class="link" href="#" id="hubLink">Retour aux exercices gratuits</a>';
    byId("share").href = shareLink();
    byId("hubLink").onclick = function (e) { e.preventDefault(); showHub(); };
    bindCodeForm();
  }
  function bindCodeForm() {
    byId("codeForm").onsubmit = function (e) {
      e.preventDefault();
      var code = byId("code").value.trim().toUpperCase(), btn = byId("go"), err = byId("err");
      btn.disabled = true; err.textContent = "";
      unlock(code).then(function (pack) { save("code", code); PACK = pack; showHub(); })
        .catch(function (x) { err.textContent = x.message; btn.disabled = false; });
    };
  }
  function unlock(code) {
    return fetch("api/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code, device: deviceId() }) })
      .then(function (r) {
        if (r.ok) return r.json().then(function (d) { return d.items; });
        if (r.status === 403) return r.json().catch(function () { return {}; }).then(function (d) { throw new Error(MESSAGES[d.error] || MESSAGES.code); });
        throw new Error("no-api");
      }, function () { throw new Error("no-api"); })
      .catch(function (x) {
        if (x.message !== "no-api") throw x;
        if (IS_TEST_HOST && code === TEST_CODE) return getJSON("data/pack-test.json");
        throw new Error(IS_TEST_HOST ? MESSAGES.code : MESSAGES.network);
      });
  }

  // ---------- start ----------
  $back.onclick = function (e) { e.preventDefault(); showHub(); };
  window.addEventListener("hashchange", function () { if (location.hash === "#code" && FREE && !PACK) { showHub(); if (byId("code")) byId("code").focus(); } });
  paintStats();
  getJSON("data/demo.json").then(function (free) {
    FREE = free;
    var saved = load("code", null);
    if (!saved) { showHub(); if (location.hash === "#code" && byId("code")) byId("code").focus(); return; }
    $screen.innerHTML = '<p class="sub">Chargement…</p>';
    return unlock(saved).then(function (pack) { PACK = pack; showHub(); }).catch(function (x) {
      if (x.message !== MESSAGES.network) save("code", null);
      showLock(); byId("err").textContent = x.message;
    });
  }).catch(function () { $screen.innerHTML = '<p class="error">Impossible de charger les exercices.</p>'; });
})();
