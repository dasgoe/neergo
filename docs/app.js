/* NEERGO v0.1 — audio-quiz, geen accounts, voortgang op het toestel.
   Gratis: data/demo.json. Betaald: via POST api/unlock (Cloudflare Function).
   Testmodus (alleen op github.io / localhost): code TEST-2027 laadt data/pack-test.json. */
(function () {
  "use strict";

  var TEST_CODE = "TEST-2027";
  var IS_TEST_HOST = /github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname);

  var $screen = document.getElementById("screen");
  var $streak = document.getElementById("streak");
  var $xp = document.getElementById("xp");

  // ---------- opslag (veilig, werkt ook als localStorage geblokkeerd is) ----------
  var mem = {};
  function load(k, d) { try { var v = localStorage.getItem("neergo_" + k); return v === null ? d : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } }
  function save(k, v) { mem[k] = v; try { localStorage.setItem("neergo_" + k, JSON.stringify(v)); } catch (e) {} }

  function deviceId() {
    var id = load("device", null);
    if (!id) {
      var a = new Uint8Array(12); (window.crypto || window.msCrypto).getRandomValues(a);
      id = Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
      save("device", id);
    }
    return id;
  }

  // ---------- streak & XP ----------
  function today() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function yesterday() { var d = new Date(); d.setDate(d.getDate() - 1); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function currentStreak() {
    var s = load("streak", { n: 0, last: "" });
    return (s.last === today() || s.last === yesterday()) ? s.n : 0;
  }
  function bumpStreak() {
    var s = load("streak", { n: 0, last: "" });
    if (s.last === today()) return;
    s.n = (s.last === yesterday()) ? s.n + 1 : 1;
    s.last = today();
    save("streak", s);
  }
  function addXp(n) { save("xp", load("xp", 0) + n); }
  function paintStats() {
    $streak.textContent = "🔥 " + currentStreak();
    $xp.textContent = load("xp", 0) + " XP";
  }

  // ---------- helpers ----------
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function highlight(nl, key) {
    var i = nl.indexOf(key);
    if (i < 0) return esc(nl);
    return esc(nl.slice(0, i)) + "<mark>" + esc(key) + "</mark>" + esc(nl.slice(i + key.length));
  }
  function getJSON(url) { return fetch(url, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }

  // ---------- audio: mp3 als die er is, anders testsstem van het toestel ----------
  var player = null;
  var rate = load("rate", 0.75);
  var nlVoice = null;
  function pickVoice() {
    if (!("speechSynthesis" in window)) return;
    var v = speechSynthesis.getVoices();
    nlVoice = v.filter(function (x) { return /^nl[-_]BE/i.test(x.lang); })[0]
      || v.filter(function (x) { return /^nl[-_]NL/i.test(x.lang); })[0]
      || v.filter(function (x) { return /^nl/i.test(x.lang); })[0] || null;
  }
  if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

  function stopAudio() {
    if (player) { player.pause(); player = null; }
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }
  function play(item, card, onEnd) {
    stopAudio();
    card.classList.add("playing");
    var done = function () { card.classList.remove("playing"); if (onEnd) onEnd(); };
    if (item.audio) {
      player = new Audio(item.audio);
      player.playbackRate = rate;
      player.onended = done; player.onerror = done;
      player.play().catch(done);
      return;
    }
    if (!("speechSynthesis" in window)) { done(); return; }
    var u = new SpeechSynthesisUtterance(item.nl);
    u.lang = nlVoice ? nlVoice.lang : "nl-BE";
    if (nlVoice) u.voice = nlVoice;
    u.rate = rate < 1 ? 0.7 : 0.95;
    u.onend = done; u.onerror = done;
    speechSynthesis.speak(u);
  }

  // ---------- quiz ----------
  var state = { items: [], i: 0, score: 0, wrong: [], mode: "demo" };

  function start(items, mode) {
    state = { items: items, i: 0, score: 0, wrong: [], mode: mode };
    showQuestion();
  }

  function showQuestion() {
    stopAudio();
    var item = state.items[state.i];
    var total = state.items.length;
    var opts = shuffle(item.options.map(function (t, k) { return { t: t, ok: k === item.correct }; }));
    var noVoice = !item.audio && !nlVoice;

    $screen.innerHTML =
      '<div class="progress"><div id="bar"></div></div>' +
      '<span class="qtag">' + esc(item.label) + " · " + (state.i + 1) + "/" + total + "</span>" +
      '<p class="question">' + esc(item.q) + "</p>" +
      '<div class="audio" id="card">' +
        '<button class="play" id="play" aria-label="Écouter">▶</button>' +
        '<div class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
        '<div class="speeds">' +
          '<button class="speed' + (rate < 1 ? " on" : "") + '" data-r="0.75">0.75x lent</button>' +
          '<button class="speed' + (rate >= 1 ? " on" : "") + '" data-r="1">1x normal</button>' +
        "</div>" +
        (item.audio ? "" : '<p class="audio-note">' + (noVoice
          ? "Pas de voix néerlandaise sur cet appareil. Essaie sur un autre navigateur."
          : "Voix de test de ton appareil. La vraie voix arrive bientôt.") + "</p>") +
      "</div>" +
      '<div class="options" id="opts">' +
        opts.map(function (o, k) { return '<button class="opt" data-k="' + k + '">' + esc(o.t) + "</button>"; }).join("") +
      "</div>" +
      '<div id="fb"></div>';

    requestAnimationFrame(function () { document.getElementById("bar").style.width = (state.i / total * 100) + "%"; });

    var card = document.getElementById("card");
    document.getElementById("play").onclick = function () { play(item, card); };
    Array.prototype.forEach.call($screen.querySelectorAll(".speed"), function (b) {
      b.onclick = function () {
        rate = parseFloat(b.getAttribute("data-r")); save("rate", rate);
        Array.prototype.forEach.call($screen.querySelectorAll(".speed"), function (x) { x.classList.toggle("on", x === b); });
      };
    });
    Array.prototype.forEach.call($screen.querySelectorAll(".opt"), function (b) {
      b.onclick = function () { answer(item, opts, parseInt(b.getAttribute("data-k"), 10)); };
    });
  }

  function answer(item, opts, k) {
    stopAudio();
    var ok = opts[k].ok;
    var buttons = $screen.querySelectorAll(".opt");
    Array.prototype.forEach.call(buttons, function (b, j) {
      b.disabled = true;
      if (opts[j].ok) b.classList.add("good");
      else if (j === k) b.classList.add("bad");
      else b.classList.add("dim");
    });
    if (navigator.vibrate) { try { navigator.vibrate(ok ? [60, 40, 60] : 180); } catch (e) {} }
    if (ok) { state.score++; addXp(10); bumpStreak(); } else { state.wrong.push(item); }
    paintStats();

    var last = state.i === state.items.length - 1;
    document.getElementById("fb").innerHTML =
      '<div class="feedback">' +
        '<h3 class="' + (ok ? "good" : "bad") + '">' + (ok ? "Bien joué ! +10 XP" : "Raté. Regarde le piège :") + "</h3>" +
        '<p class="nl">' + highlight(item.nl, item.key) + "</p>" +
        '<p class="tip">' + esc(item.tip) + "</p>" +
        '<button class="btn" id="next">' + (last ? "Voir mon score" : "Suivant") + " <span>→</span></button>" +
      "</div>";
    var next = document.getElementById("next");
    next.onclick = function () { if (last) end(); else { state.i++; showQuestion(); window.scrollTo(0, 0); } };
    next.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function end() {
    stopAudio();
    var s = state.score, t = state.items.length;
    if (state.mode === "demo") { save("demoDone", true); return showLock(s, t); }
    var wrong = state.wrong;
    $screen.innerHTML =
      '<div class="panel" style="text-align:center">' +
        '<div class="kicker">Série terminée</div>' +
        '<div class="big">' + s + "/" + t + "</div>" +
        '<p class="sub">' + (s === t ? "Parfait. Ton oreille est prête pour ces pièges." : "Refais tes erreurs tout de suite : c'est là que tu gagnes des points.") + "</p>" +
      "</div>" +
      '<div class="stack">' +
        (wrong.length ? '<button class="btn" id="redo">Refaire mes ' + wrong.length + " erreur" + (wrong.length > 1 ? "s" : "") + " →</button>" : "") +
        '<button class="btn white" id="again">Tout recommencer</button>' +
      "</div>";
    if (wrong.length) document.getElementById("redo").onclick = function () { start(shuffle(wrong), "pack"); };
    document.getElementById("again").onclick = function () { start(shuffle(state.items), "pack"); };
  }

  // ---------- code / slot ----------
  function showLock(s, t) {
    var hasScore = typeof s === "number";
    $screen.innerHTML =
      '<div class="panel">' +
        (hasScore ? '<div class="kicker">Exercices gratuits terminés</div><div class="big">' + s + "/" + t + "</div>" : '<div class="kicker">Accès complet</div>') +
        "<h2>Débloque la suite</h2>" +
        '<p class="sub">Entre le code que tes parents ont reçu.</p>' +
        '<form id="codeForm" autocomplete="off">' +
          '<label for="code">Ton code</label>' +
          '<input type="text" id="code" placeholder="NEER-XXXX-XXXX" maxlength="20" required>' +
          '<p class="error" id="err" role="alert"></p>' +
          '<button class="btn" type="submit" id="go">Débloquer <span>→</span></button>' +
        "</form>" +
      "</div>" +
      '<a class="link" href="index.html#parents">Pas de code ? Montre cette page à tes parents ›</a>' +
      (hasScore ? "" : '<a class="link" href="app.html" id="demoAgain">Refaire les exercices gratuits</a>');
    var demoAgain = document.getElementById("demoAgain");
    if (demoAgain) demoAgain.onclick = function (e) { e.preventDefault(); history.replaceState(null, "", "app.html"); startDemo(); };
    document.getElementById("codeForm").onsubmit = function (e) {
      e.preventDefault();
      var code = document.getElementById("code").value.trim().toUpperCase();
      var btn = document.getElementById("go"), err = document.getElementById("err");
      btn.disabled = true; err.textContent = "";
      unlock(code).then(function (items) {
        save("code", code);
        start(shuffle(items), "pack");
      }).catch(function (x) {
        err.textContent = x.message; btn.disabled = false;
      });
    };
  }

  var MESSAGES = {
    code: "Ce code ne marche pas. Vérifie les lettres et les tirets.",
    devices: "Ce code est déjà utilisé sur 2 appareils.",
    expired: "Ce code a expiré.",
    network: "Pas de connexion. Réessaie dans un moment."
  };

  function unlock(code) {
    return fetch("api/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code, device: deviceId() })
    }).then(function (r) {
      if (r.ok) return r.json().then(function (d) { return d.items; });
      if (r.status === 403) return r.json().catch(function () { return {}; }).then(function (d) { throw new Error(MESSAGES[d.error] || MESSAGES.code); });
      throw new Error("no-api");
    }, function () { throw new Error("no-api"); })
    .catch(function (x) {
      if (x.message !== "no-api") throw x;
      // Geen server (GitHub Pages): enkel testcode op testadres
      if (IS_TEST_HOST && code === TEST_CODE) return getJSON("data/pack-test.json");
      throw new Error(IS_TEST_HOST ? MESSAGES.code : MESSAGES.network);
    });
  }

  function startDemo() {
    getJSON("data/demo.json").then(function (items) { start(items, "demo"); })
      .catch(function () { $screen.innerHTML = '<p class="error">Impossible de charger les exercices.</p>'; });
  }

  // ---------- start ----------
  paintStats();
  var saved = load("code", null);
  if (saved) {
    $screen.innerHTML = '<p class="sub">Chargement…</p>';
    unlock(saved).then(function (items) { start(shuffle(items), "pack"); })
      .catch(function (x) {
        if (x.message !== MESSAGES.network) save("code", null);
        showLock();
        document.getElementById("err").textContent = x.message;
      });
  } else if (location.hash === "#code" || load("demoDone", false)) {
    showLock();
  } else {
    startDemo();
  }
})();
