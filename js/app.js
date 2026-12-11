/* ══════════════════════════════════════════════════════════
   app.js ── 這個網站的「劇本」
   由上到下，就是網頁由上到下的七件小事，加上開場和結尾。

   三個檔案的分工：
     sound.js  負責聲音
     sky.js    負責畫面上所有的光點
     app.js    （這個檔案）負責聽你做了什麼，然後告訴上面兩位該怎麼回應
   ══════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var SG = window.SG = window.SG || {};
  var sky = SG.sky, sound = SG.sound;
  var root = document.documentElement;

  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function smooth(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
  function easeOut(k) { k = clamp(k, 0, 1); return 1 - Math.pow(1 - k, 3); }
  function isReduced() { return root.classList.contains('rm'); }

  // 存東西到你的瀏覽器裡（不會傳到任何地方）。無痕模式可能存不了，那就算了，不要讓網頁壞掉。
  var memory = {};   // 存不進瀏覽器的時候，至少在這一次瀏覽裡記得
  var store = {
    ok: true,
    get: function (k) {
      try { var v = localStorage.getItem(k); if (v !== null) return JSON.parse(v); } catch (e) {}
      return k in memory ? memory[k] : null;
    },
    set: function (k, v) {
      memory[k] = v;
      try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { store.ok = false; }
    },
    del: function (k) { delete memory[k]; try { localStorage.removeItem(k); } catch (e) {} }
  };

  /* ── 你在這個網站上做過的事。「給人信心」那一段會原封不動拿給你看。 ── */
  var you = { lit: false, byHand: false, deeds: [], kind: [false, false, false, false], still: false };
  function kindCount() { return you.kind.filter(Boolean).length; }
  function countLamps() { return (you.lit ? 1 : 0) + you.deeds.length + kindCount() + (you.still ? 2 : 0); }
  function youChanged() {
    sky.setLamps(countLamps());
    renderProof();
  }

  /* ════════════ 天空與章節：捲到哪裡，天色就到哪裡 ════════════ */
  var sections = $$('main > section');
  var backdrop = $('#backdrop');
  var railLinks = $$('#rail a');
  var progress = $('#progress');
  var bar = $('#bar'), rail = $('#rail'), endDot = $('#endDot');
  var skyStops = [];       // 天空漸層的每個色標：位置與顏色
  var tops = [];           // 每一段離網頁頂端多遠
  var current = -1;
  var stillActive = false; // 「存好心」的舞台是不是在畫面中

  function buildBackdrop() {
    var hc = root.classList.contains('hc');
    var stops = [], lastColor = '#fbf5e6';
    skyStops = [];
    function add(col, y) { stops.push(col + ' ' + y + 'px'); skyStops.push([y, hex(col)]); }
    tops = sections.map(function (s) { return s.offsetTop; });
    sections.forEach(function (sec, i) {
      var top = tops[i], h = sec.offsetHeight;
      if (hc) {                                  // 高對比：只有純黑和純白
        var c = sec.classList.contains('day') ? '#ffffff' : '#000000';
        add(c, top); add(c, top + h);
        lastColor = c;
      } else {
        var cols = sec.getAttribute('data-sky').split(',');
        cols.forEach(function (col, k) { add(col, Math.round(top + h * k / cols.length)); });
        lastColor = cols[cols.length - 1];
      }
    });
    add(lastColor, document.documentElement.scrollHeight);
    backdrop.style.background = 'linear-gradient(to bottom,' + stops.join(',') + ')';
  }

  function hex(c) { return [parseInt(c.substr(1, 2), 16), parseInt(c.substr(3, 2), 16), parseInt(c.substr(5, 2), 16)]; }
  // 網頁的某個高度，天空是什麼顏色？（工具列和導覽要靠它決定自己用深色字還是淺色字）
  function skyAt(y) {
    if (!skyStops.length) return [5, 6, 15];
    var a = skyStops[0], b = skyStops[skyStops.length - 1];
    for (var i = 0; i < skyStops.length; i++) {
      if (skyStops[i][0] <= y) a = skyStops[i];
      else { b = skyStops[i]; break; }
    }
    if (b[0] < a[0]) b = a;
    var k = b[0] > a[0] ? clamp((y - a[0]) / (b[0] - a[0]), 0, 1) : 0;
    return [lerp(a[1][0], b[1][0], k), lerp(a[1][1], b[1][1], k), lerp(a[1][2], b[1][2], k)];
  }
  function isLight(c) { return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 > 0.5; }

  var ticking = false;
  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(updateScroll); }
  }
  function updateScroll() {
    ticking = false;
    var y = window.pageYOffset || 0, vh = window.innerHeight, vw = window.innerWidth;
    var mid = y + vh / 2;

    // 現在畫面正中央是哪一段？
    var idx = 0;
    for (var i = 0; i < tops.length; i++) if (tops[i] <= mid) idx = i;
    if (idx !== current) {
      current = idx;
      railLinks.forEach(function (a, k) { if (k === idx) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    }
    var cTop = skyAt(y + 28), cMid = skyAt(mid);
    bar.style.setProperty('--bar', cTop.map(Math.round).join(','));
    bar.classList.toggle('on-light', isLight(cTop));
    rail.classList.toggle('on-light', isLight(cMid));

    // 進度條
    var max = document.documentElement.scrollHeight - vh;
    progress.style.transform = 'scaleX(' + (max > 0 ? clamp(y / max, 0, 1) : 0) + ')';

    // 天色：每一段都標了 data-day（0 是夜、1 是晝），兩段之間平滑過渡
    var a = +sections[idx].getAttribute('data-day');
    var nxt = sections[Math.min(idx + 1, sections.length - 1)];
    var b = +nxt.getAttribute('data-day');
    var span = (tops[idx + 1] || (tops[idx] + 1)) - tops[idx];
    sky.setDay(lerp(a, b, clamp((mid - tops[idx]) / span, 0, 1)));

    // 太陽：從「天快亮了」那一段的地平線下升起，到「給人希望」時升到最高
    var iTurn = 4, iHope = 7;
    var p = clamp((mid - tops[iTurn]) / (tops[iHope] - tops[iTurn]), 0, 1);
    var wide = vw >= 1024;
    sky.setSun(lerp(0.5, wide ? 0.86 : 0.88, smooth(p * 1.2)), lerp(1.2, wide ? 0.17 : 0.09, easeOut(p)), lerp(0.2, wide ? 0.085 : 0.065, smooth(p)));

    // 光點該排成什麼隊形？
    if (idx === 0) sky.want(you.lit ? 'title' : 'ember');
    else if (idx <= 2) sky.want('stars');
    else if (idx === 3) { if (you.still) sky.want('heart'); else if (!stillActive) sky.want('cloud'); }
    else if (idx === sections.length - 1 && endDot.getBoundingClientRect().top < vh * 0.8) sky.want('seed');
    else sky.want('sun');

    // 沒有親手點燈就往下走了？沒關係，燈自己會亮。
    if (!you.lit && y > vh * 0.3) ignite(false);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { buildBackdrop(); onScroll(); });
  if (window.ResizeObserver) {            // 打開「這是怎麼做的？」會讓頁面變長，天空要跟著重畫
    var roTimer = 0;
    new ResizeObserver(function () {
      clearTimeout(roTimer);
      roTimer = setTimeout(function () { buildBackdrop(); onScroll(); }, 60);
    }).observe($('#main'));
  }

  // 捲到才浮現
  if (window.IntersectionObserver) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
    $$('.reveal').forEach(function (el) { io.observe(el); });
  } else {
    $$('.reveal').forEach(function (el) { el.classList.add('in'); });
  }

  /* ════════════ 開場：按住，點亮一盞燈 ════════════ */
  var hero = $('#top'), ember = $('#ember'), ring = $('#emberRing'), emberHint = $('#emberHint');
  var charge = 0, holding = false, holdId = null, heroLast = 0;

  function ignite(byHand) {
    if (you.lit) return;
    you.lit = true; you.byHand = !!byHand;
    hero.classList.add('is-lit');
    sky.setAgit(0);
    if (byHand) sound.bowl(146.83, 0.22);
    // 讓那一點光先「爆」開，再慢慢收掉
    var t0 = performance.now();
    (function fade(now) {
      var k = clamp((now - t0) / 1800, 0, 1);
      sky.setCharge(1 - k);
      if (k < 1) requestAnimationFrame(fade);
    })(t0);
    youChanged(); onScroll();
  }

  function heroLoop(now) {
    if (you.lit) return;
    var dt = Math.min(0.05, (now - heroLast) / 1000); heroLast = now;
    charge = clamp(charge + (holding ? dt / 1.15 : -dt / 0.5), 0, 1);
    ring.style.strokeDashoffset = 1 - charge;
    sky.setCharge(charge * charge);
    sky.setAgit(charge * 0.3);
    if (charge >= 1) { ignite(true); return; }
    requestAnimationFrame(heroLoop);
  }
  ember.addEventListener('pointerdown', function (e) {
    if (e.button || holding) return;             // 已經有一根手指按著了，第二根不算
    holding = true; holdId = e.pointerId;
    try { ember.setPointerCapture(e.pointerId); } catch (err) {}
  });
  function release(e) {
    if (e && e.pointerId !== undefined && e.pointerId !== holdId) return;   // 放開的不是原本那根手指
    if (holding && charge < 1 && !you.lit) emberHint.textContent = '再久一點。';
    holding = false; holdId = null;
  }
  ember.addEventListener('pointerup', release);
  ember.addEventListener('pointercancel', release);
  ember.addEventListener('lostpointercapture', release);
  window.addEventListener('blur', function () { release(); });
  ember.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  // 鍵盤和輔助科技：按一下就點亮，不必按住
  ember.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ignite(true); }
  });
  ember.addEventListener('click', function (e) { if (e.detail === 0) ignite(true); });
  heroLast = performance.now();
  requestAnimationFrame(heroLoop);

  /* ════════════ 三好・其一：做好事 ════════════ */
  // 不用文字回應：按下去，按鈕裡的小燈亮起，夜空也多一顆星。
  var deedBtns = $$('#deeds button');
  deedBtns.forEach(function (btn, i) {
    btn.addEventListener('click', function () {
      var on = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      you.deeds = deedBtns.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; })
        .map(function (b) { return b.textContent.trim(); });
      if (on) sound.note(i, 0);
      youChanged();
    });
  });

  /* ════════════ 三好・其二：說好話 ════════════ */
  var scenes = [
    { scene: '同學的電路，怎麼接都不亮。', harsh: '這麼簡單，你也不會？', kind: '這裡真的很容易接錯，我們一條一條對。' },
    { scene: '組員上台報告，講得結結巴巴。', harsh: '你到底有沒有準備？', kind: '內容很紮實。再順一次，會更穩。' },
    { scene: '朋友把剛做好的作品拿給你看。', harsh: '喔。還好啦。', kind: '這個收邊好細，你一定磨了很久。' },
    { scene: '有人不小心，把你的東西撞到地上。', harsh: '你走路不長眼睛喔？', kind: '沒事沒事。你有沒有怎麼樣？' }
  ];
  var sayIdx = 0, spike = 1, spikeTo = 1, spikeRaf = 0;
  var bubble = $('#bubble'), bubblePath = $('#bubblePath'), sayScene = $('#sayScene');
  var sayFlip = $('#sayFlip'), sayNext = $('#sayNext'), sayPips = $('#sayPips');
  var bubbleSpans = $$('#bubbleText span'), spanOn = 0;
  var jag = []; for (var j = 0; j < 96; j++) jag.push(0.55 + Math.random() * 0.9);

  // 對話框的形狀：繞一圈 96 個點。spike 是 1 就長刺，是 0 就圓潤。
  function drawBubble() {
    var cx = 300, cy = 180, rx = 286, ry = 166, n = 96, d = '', pw = 2.7;
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      var k = Math.pow(Math.pow(Math.abs(c), pw) + Math.pow(Math.abs(s), pw), -1 / pw);   // 超橢圓：比橢圓方一點
      var zig = [1, 0, -1, 0][i % 4];
      var r = 1 + spike * 0.13 * zig * jag[i];
      d += (i ? 'L' : 'M') + (cx + rx * k * c * r).toFixed(1) + ',' + (cy + ry * k * s * r).toFixed(1);
    }
    bubblePath.setAttribute('d', d + 'Z');
  }
  function animateSpike() {
    cancelAnimationFrame(spikeRaf);
    if (isReduced()) { spike = spikeTo; drawBubble(); return; }
    (function step() {
      spike += (spikeTo - spike) * 0.085;
      if (Math.abs(spikeTo - spike) < 0.004) spike = spikeTo;
      drawBubble();
      if (spike !== spikeTo) spikeRaf = requestAnimationFrame(step);
    })();
  }
  function setBubbleText(text) {
    bubbleSpans[spanOn].classList.remove('is-on');
    spanOn = 1 - spanOn;
    // 一個短句一塊，換行只發生在標點後面，句子才不會被切成「容易接／錯」
    var el = bubbleSpans[spanOn];
    el.textContent = '';
    text.replace(/([，。？！])/g, '$1\n').split('\n').filter(Boolean).forEach(function (part) {
      var nb = document.createElement('span'); nb.className = 'nb'; nb.textContent = part; el.appendChild(nb);
    });
    bubbleSpans[spanOn].classList.add('is-on');
    bubbleSpans[1 - spanOn].setAttribute('aria-hidden', 'true');
    bubbleSpans[spanOn].removeAttribute('aria-hidden');
  }
  function renderSay(showKind) {
    var sc = scenes[sayIdx];
    sayScene.textContent = sc.scene;
    bubble.setAttribute('data-kind', showKind ? 'true' : 'false');
    setBubbleText(showKind ? sc.kind : sc.harsh);
    sayFlip.textContent = showKind ? '原本那句' : '換句話說';
    spikeTo = showKind ? 0 : 1; animateSpike();
    $$('li', sayPips).forEach(function (li, k) {
      li.className = (you.kind[k] ? 'is-kind' : '') + (k === sayIdx ? ' is-now' : '');
    });
  }
  scenes.forEach(function () { sayPips.appendChild(document.createElement('li')); });
  sayFlip.addEventListener('click', function () {
    var toKind = bubble.getAttribute('data-kind') !== 'true';
    if (toKind) {
      if (!you.kind[sayIdx]) { you.kind[sayIdx] = true; youChanged(); }
      sound.rise();
    } else sound.tick();
    renderSay(toKind);
  });
  sayNext.addEventListener('click', function () {
    sayIdx = (sayIdx + 1) % scenes.length;
    sound.tick();
    renderSay(you.kind[sayIdx]);
  });
  renderSay(false);

  /* ════════════ 三好・其三：存好心 ════════════
     這一段在等你「什麼都不做」。只要有任何動作，計時就歸零。 */
  var stillStage = $('#stillStage'), stillA = $('#stillA'), beats = $$('#beats li');
  var stillFallback = $('#stillFallback');
  var quietSince = performance.now(), calm = 0, stir = 0, stillLast = 0, stillRunning = false;
  var lastPX = 0, lastPY = 0;
  var QUIET_MS = 5000, SETTLE_MS = 600;

  function disturb() {
    if (you.still || !stillActive) return;
    if (calm > 0.12) stillA.textContent = '再來一次。';
    quietSince = performance.now(); stir = 1;
  }
  window.addEventListener('pointermove', function (e) {
    var dx = e.clientX - lastPX, dy = e.clientY - lastPY;
    if (dx * dx + dy * dy < 16) return;            // 手的微微顫抖不算
    lastPX = e.clientX; lastPY = e.clientY;
    disturb();
  }, { passive: true });
  ['pointerdown', 'wheel', 'keydown', 'touchstart', 'touchmove', 'scroll', 'blur', 'focus'].forEach(function (type) {
    window.addEventListener(type, disturb, { passive: true });
  });
  // 切到別的分頁再回來，不能算「安靜」：人不在場，心也不在
  document.addEventListener('visibilitychange', disturb);

  function stillLoop(now) {
    if (!stillActive || you.still) { stillRunning = false; return; }
    var dt = Math.min(0.05, (now - stillLast) / 1000); stillLast = now;
    calm = clamp((now - quietSince - SETTLE_MS) / QUIET_MS, 0, 1);
    stir = Math.max(0, stir - dt * 1.4);
    sky.setAgit((0.22 + stir * 0.8) * (1 - calm));
    if (sky.holds('cloud')) sky.want('heart', smooth(calm)); else sky.want('cloud');
    beats.forEach(function (b, k) { b.classList.toggle('is-on', calm * 5 > k + 0.15); });
    stillFallback.style.setProperty('--calm', calm.toFixed(2));
    if (calm >= 1) {
      you.still = true;
      beats.forEach(function (b) { b.classList.add('is-on'); });
      stillA.textContent = '心，在這裡。';
      sky.setAgit(0); sky.want('heart');
      stillFallback.style.setProperty('--calm', 1);
      sound.bowl(196, 0.2);
      youChanged();
      stillRunning = false; return;
    }
    requestAnimationFrame(stillLoop);
  }
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (entries) {
      stillActive = entries[entries.length - 1].intersectionRatio >= 0.58;   // 舞台要有六成在畫面裡才算
      if (stillActive && !you.still) {
        quietSince = performance.now(); stir = 0.6;
        if (!stillRunning) { stillRunning = true; stillLast = performance.now(); requestAnimationFrame(stillLoop); }
      } else if (!you.still) {
        sky.setAgit(0); calm = 0;
        beats.forEach(function (b) { b.classList.remove('is-on'); });
        onScroll();
      }
    }, { threshold: [0, 0.3, 0.6, 0.9] }).observe(stillStage);
  }

  /* ════════════ 四給・其一：給人信心 ════════════
     不誇獎，只列事實：你剛剛做到的事，一件一盞燈。
     做到的燈是亮的；還沒做到的燈是暗的，按一下就帶你回去。 */
  var proof = $('#proof'), proofSum = $('#proofSum');
  function renderProof() {
    var nd = you.deeds.length, nk = kindCount();
    // [做到了嗎, 名稱, 要回去的段落, 次數]
    var items = [
      [you.lit, '點燈', '#top', 0],
      [nd > 0, '做好事', '#do', nd],
      [nk > 0, '說好話', '#say', nk],
      [you.still, '存好心', '#still', 0]
    ];
    proof.innerHTML = items.map(function (it) {
      var inner = '<i aria-hidden="true"></i><b>' + it[1] + '</b>' + (it[3] > 1 ? '<small>×' + it[3] + '</small>' : '');
      return it[0]
        ? '<li class="is-done"><span class="lamp">' + inner + '</span></li>'
        : '<li><a class="lamp" href="' + it[2] + '" aria-label="' + it[1] + '：還沒亮，回去">' + inner + '</a></li>';
    }).join('');
    var done = items.filter(function (it) { return it[0]; }).length;
    proofSum.innerHTML = done === 4 ? '你剛剛，<br>都做到了。'
      : done > 0 ? '亮了 ' + done + ' 盞，<br>一盞都不少算。'
      : '光還在，<br>等你。';
  }

  /* ════════════ 四給・其二：給人歡喜 ════════════ */
  var garden = $('#garden'), gardenSvg = $('#gardenSvg');
  var NS = 'http://www.w3.org/2000/svg';
  var petalSets = [['#e0603c', '#f6c35a'], ['#f08a5d', '#fff3d6'], ['#d6456b', '#f6c35a'], ['#fffaf0', '#f0a23c'], ['#5b8e7d', '#fbeccb'], ['#f2b84b', '#c8421f']];
  var flowers = [];
  function bloom(x, y, auto) {               // auto：網頁自己開的示範花，不出聲，也不收起「點一下」
    if (!auto) garden.classList.add('is-used');
    var g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', 'translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ')');
    var f = document.createElementNS(NS, 'g');
    f.setAttribute('class', 'flower');
    var n = 5 + Math.floor(Math.random() * 4), size = 13 + Math.random() * 15;
    var set = petalSets[Math.floor(Math.random() * petalSets.length)];
    var turn = Math.random() * 360;
    for (var i = 0; i < n; i++) {
      var p = document.createElementNS(NS, 'ellipse');
      p.setAttribute('rx', (size * 0.42).toFixed(1)); p.setAttribute('ry', size.toFixed(1));
      p.setAttribute('cy', (-size * 0.95).toFixed(1));
      p.setAttribute('fill', set[0]); p.setAttribute('fill-opacity', '0.92');
      p.setAttribute('transform', 'rotate(' + (turn + i * 360 / n).toFixed(1) + ')');
      f.appendChild(p);
    }
    var c = document.createElementNS(NS, 'circle');
    c.setAttribute('r', (size * 0.36).toFixed(1)); c.setAttribute('fill', set[1]);
    f.appendChild(c);
    g.appendChild(f); gardenSvg.appendChild(g);
    flowers.push(g);
    if (flowers.length > 34) {                   // 花太多就讓最早開的那朵謝掉
      var old = flowers.shift();
      old.firstChild.setAttribute('class', 'flower flower--out');
      setTimeout(function () { if (old.parentNode) old.parentNode.removeChild(old); }, 650);
    }
    var step = Math.floor(clamp(x / 600, 0, 0.999) * 10);       // 越右邊，音越高
    if (!auto) sound.note(step % 5, Math.floor(step / 5));
  }
  garden.addEventListener('click', function (e) {
    var r = garden.getBoundingClientRect();
    if (e.detail === 0) { bloom(60 + Math.random() * 480, 60 + Math.random() * 300); return; }   // 鍵盤觸發
    bloom((e.clientX - r.left) / r.width * 600, (e.clientY - r.top) / r.height * 420);
  });
  garden.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bloom(60 + Math.random() * 480, 60 + Math.random() * 300); }
  });
  // 一進來先開三朵，讓人一眼看懂「這裡會開花」，不用寫說明
  var joySeeded = false;
  if (window.IntersectionObserver) {
    var jio = new IntersectionObserver(function (en) {
      if (!en[0].isIntersecting || joySeeded) return;
      joySeeded = true; jio.disconnect();
      [[120, 320], [470, 110], [500, 330]].forEach(function (p, k) {     // 避開正中央的「點一下」
        setTimeout(function () { bloom(p[0], p[1], true); }, 500 + k * 260);
      });
    }, { threshold: 0.6 });
    jio.observe(garden);
  }

  /* ════════════ 四給・其三：給人希望 ════════════
     種子會跟著真實的日子長大：種下去只記「今天的日期」，下次打開再算過了幾天。 */
  var plant = $('#plant'), stem = $('#plantStem'), leavesG = $('#plantLeaves'), flowerG = $('#plantFlower');
  var hopeForm = $('#hopeForm'), hopeInput = $('#hopeInput'), hopeMsg = $('#hopeMsg'), hopeTag = $('#hopeTag');
  var hopeReset = $('#hopeReset'), hopeSkip = $('#hopeSkip'), hopeDays = $$('#hopeDays li');
  var stemLen = stem.getTotalLength();
  var leafAt = [0.2, 0.36, 0.52, 0.68, 0.82];
  var growth = 0, growthTo = 0, growRaf = 0, dayOffset = 0, hopeSeen = false;
  var GROW = [0.5, 0.75, 1];              // 第一天、第二天、第三天各長到幾成

  var leafEls = leafAt.map(function () {
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('class', 'plant__leaf');
    p.setAttribute('d', 'M0,0 C10,-20 40,-24 58,-6 C38,8 12,9 0,0Z');
    leavesG.appendChild(p); return p;
  });
  var bud = document.createElementNS(NS, 'ellipse');
  bud.setAttribute('class', 'plant__bud'); bud.setAttribute('rx', 7); bud.setAttribute('ry', 12); bud.setAttribute('cy', -9);
  var petalsG = document.createElementNS(NS, 'g');
  for (var q = 0; q < 10; q++) {
    var pe = document.createElementNS(NS, 'ellipse');
    pe.setAttribute('class', 'plant__petal'); pe.setAttribute('rx', 9); pe.setAttribute('ry', 24); pe.setAttribute('cy', -25);
    pe.setAttribute('transform', 'rotate(' + q * 36 + ')');
    petalsG.appendChild(pe);
  }
  var heartC = document.createElementNS(NS, 'circle');
  heartC.setAttribute('class', 'plant__heart'); heartC.setAttribute('r', 9);
  petalsG.appendChild(heartC);
  flowerG.appendChild(bud); flowerG.appendChild(petalsG);

  function drawPlant(g) {
    var sg = clamp(g / 0.9, 0, 1);                              // 莖長到幾成
    stem.style.strokeDashoffset = 1 - sg;
    leafEls.forEach(function (el, i) {
      var k = easeOut((sg - leafAt[i]) / 0.16);
      var pt = stem.getPointAtLength(leafAt[i] * stemLen);
      var side = i % 2 ? -1 : 1, size = 0.75 + i * 0.03;
      el.setAttribute('transform', 'translate(' + pt.x.toFixed(1) + ',' + pt.y.toFixed(1) + ') scale(' + (side * k * size).toFixed(3) + ',' + (k * size).toFixed(3) + ') rotate(-24)');
    });
    var tip = stem.getPointAtLength(sg * stemLen);
    var open = smooth((g - 0.84) / 0.16);                       // 最後一段才開花
    flowerG.setAttribute('transform', 'translate(' + tip.x.toFixed(1) + ',' + tip.y.toFixed(1) + ')');
    bud.setAttribute('transform', 'scale(' + (clamp(sg * 3, 0, 1) * (1 - open)).toFixed(3) + ')');
    petalsG.setAttribute('transform', 'scale(' + open.toFixed(3) + ') rotate(' + (open * 30).toFixed(1) + ')');
  }
  function growTo(target) {
    growthTo = target;
    cancelAnimationFrame(growRaf);
    if (isReduced()) { growth = target; drawPlant(growth); return; }
    var from = growth, t0 = performance.now(), dur = 900 + Math.abs(target - from) * 5200;
    (function step(now) {
      var k = clamp((now - t0) / dur, 0, 1);
      growth = lerp(from, target, k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
      drawPlant(growth);
      if (k < 1) growRaf = requestAnimationFrame(step);
    })(t0);
  }
  function today() {
    var d = new Date(); d.setDate(d.getDate() + dayOffset);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function daysBetween(a, b) {
    var pa = a.split('-'), pb = b.split('-');
    return Math.round((new Date(+pb[0], pb[1] - 1, +pb[2]) - new Date(+pa[0], pa[1] - 1, +pa[2])) / 864e5);
  }
  function renderHope(animate) {
    var saved = store.get('sg.hope');
    var planted = !!(saved && saved.day);
    plant.classList.toggle('is-planted', planted);
    hopeForm.hidden = planted; hopeReset.hidden = !planted; hopeSkip.hidden = !planted;
    hopeTag.hidden = !(planted && saved.text);
    if (planted && saved.text) hopeTag.textContent = saved.text;
    if (!planted) {
      hopeMsg.textContent = ''; growth = 0; growthTo = 0; cancelAnimationFrame(growRaf); drawPlant(0);
      hopeDays.forEach(function (d) { d.classList.remove('is-on'); });
      return;
    }
    var days = Math.max(0, daysBetween(saved.day, today()));
    var target = GROW[Math.min(days, GROW.length - 1)];
    // 三個小圓點就是三天：亮幾顆，就是第幾天
    hopeDays.forEach(function (d, k) { d.classList.toggle('is-on', k <= days); });
    hopeMsg.textContent = days === 0 ? '明天再來看它。' : days < 2 ? '再一天。' : '開花了。';
    if (!store.ok) hopeMsg.textContent += '（這個瀏覽器記不住，關掉就重來）';
    if (animate) growTo(target); else { growth = target; growthTo = target; drawPlant(target); }
  }
  hopeForm.addEventListener('submit', function (e) {
    e.preventDefault();
    store.set('sg.hope', { day: today(), text: hopeInput.value.trim().slice(0, 24) });
    sound.rise();
    hopeSeen = true;
    renderHope(true);
  });
  hopeReset.addEventListener('click', function () {
    store.del('sg.hope'); dayOffset = 0; hopeInput.value = '';
    renderHope(false);
    hopeInput.focus();
  });
  hopeSkip.addEventListener('click', function () {
    if (!store.get('sg.hope')) return;
    dayOffset++; sound.note(dayOffset, 0);
    renderHope(true);
  });
  drawPlant(0);
  // 之前種過的人：等這一段捲進畫面，才讓它長出來（不然就錯過了）
  if (store.get('sg.hope') && store.get('sg.hope').day) {
    plant.classList.add('is-planted'); hopeForm.hidden = true; hopeReset.hidden = false; hopeSkip.hidden = false;
    if (window.IntersectionObserver) {
      var hio = new IntersectionObserver(function (en) {
        if (en[0].isIntersecting && !hopeSeen) { hopeSeen = true; renderHope(true); hio.disconnect(); }
      }, { threshold: 0.4 });
      hio.observe(plant);
    } else renderHope(false);
  }

  /* ════════════ 四給・其四：給人方便 ════════════ */
  var soundBtn = $('#soundBtn'), sndBtn = $('#sndBtn'), hcBtn = $('#hcBtn'), rmBtn = $('#rmBtn');
  var fontBtns = $$('[data-font]');

  function syncEase() {
    var fs = root.style.getPropertyValue('--fs') || '1';
    fontBtns.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-font') === fs.trim() ? 'true' : 'false'); });
    hcBtn.setAttribute('aria-checked', root.classList.contains('hc') ? 'true' : 'false');
    rmBtn.setAttribute('aria-checked', isReduced() ? 'true' : 'false');
    var s = sound.isOn();
    sndBtn.setAttribute('aria-checked', s ? 'true' : 'false');
    soundBtn.setAttribute('aria-pressed', s ? 'true' : 'false');
    soundBtn.textContent = s ? '聲音：開' : '聲音：關';
  }
  fontBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-font');
      root.style.setProperty('--fs', v);
      try { localStorage.setItem('sg.font', v); } catch (e) {}
      syncEase();
      setTimeout(function () { buildBackdrop(); sky.rebuild(); onScroll(); }, 80);
    });
  });
  hcBtn.addEventListener('click', function () {
    var on = root.classList.toggle('hc');
    try { localStorage.setItem('sg.contrast', on ? 'on' : 'off'); } catch (e) {}
    syncEase(); buildBackdrop();
  });
  rmBtn.addEventListener('click', function () {
    var on = root.classList.toggle('rm');
    try { localStorage.setItem('sg.motion', on ? 'reduce' : 'full'); } catch (e) {}
    sky.setReduced(on);
    syncEase();
  });
  function toggleSound() { sound.set(!sound.isOn()); }
  soundBtn.addEventListener('click', toggleSound);
  sndBtn.addEventListener('click', toggleSound);
  sound.onChange(syncEase);
  // 系統的「減少動態」設定中途改變時，跟著改（除非你已經在這裡親手選過）
  if (window.matchMedia) {
    var mq = matchMedia('(prefers-reduced-motion: reduce)');
    var onMq = function () {
      var saved = null; try { saved = localStorage.getItem('sg.motion'); } catch (e) {}
      if (saved) return;
      root.classList.toggle('rm', mq.matches); sky.setReduced(mq.matches); syncEase();
    };
    if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
  }

  /* ════════════ 終章：寫一張好話卡 ════════════ */
  var cv = $('#cardCanvas'), cTo = $('#cTo'), cMsg = $('#cMsg'), cFrom = $('#cFrom');
  var cardForm = $('#cardForm'), cardSave = $('#cardSave'), cardShare = $('#cardShare'), cardNote = $('#cardNote');
  var SYS_SERIF = '"Noto Serif TC", "Songti TC", "PMingLiU", "MingLiU", serif';
  var PAL = {
    night: { bg: ['#05060f', '#15133c', '#2d1f5c'], fg: '#f6efe0', dim: 'rgba(246,239,224,.72)', acc: '#f2c46d', dot: '255,214,140' },
    dawn: { bg: ['#33205c', '#b54a68', '#f0a060'], fg: '#fffaf0', dim: 'rgba(255,250,240,.86)', acc: '#ffe2a6', dot: '255,236,190' },
    day: { bg: ['#fbf5e6', '#fbeccb', '#f8d9a2'], fg: '#231a2e', dim: 'rgba(35,26,46,.74)', acc: '#c8421f', dot: '200,66,31' }
  };
  function rng(seed) {               // 固定種子的亂數：每次畫出來的星星位置都一樣
    return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function covered(text) {           // 這些字，我們自帶的字型裡都有嗎？
    if (!SG.glyphs) return true;
    return Array.from(text).every(function (ch) { return ch.charCodeAt(0) < 128 || SG.glyphs.indexOf(ch) >= 0; });
  }
  function wrap(x, text, maxW) {     // 中文斷行：一個字一個字量，而且標點不能跑到行首
    var noHead = '，。！？、；：」』）》…—～,.!?)';
    var lines = [];
    text.split('\n').forEach(function (para) {
      var line = '';
      Array.from(para).forEach(function (ch) {
        if (line && x.measureText(line + ch).width > maxW && noHead.indexOf(ch) < 0) { lines.push(line); line = ch; }
        else line += ch;
      });
      lines.push(line);
    });
    return lines;
  }
  function drawCard() {
    var W = 1080, H = 1350, x = cv.getContext('2d');
    var style = (cardForm.querySelector('input[name="cStyle"]:checked') || {}).value || 'night';
    var p = PAL[style];
    var to = cTo.value.trim(), from = cFrom.value.trim();
    // 最多四段；多出來的換行接回同一段，卡片才放得下
    var paras = cMsg.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    if (paras.length > 4) paras = paras.slice(0, 3).concat(paras.slice(3).join(''));
    var msg = paras.join('\n') || '在這裡，寫下一句好話。';
    var fam = covered(to + msg + from) ? '"SG Serif", ' + SYS_SERIF : SYS_SERIF;

    var g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.bg[0]); g.addColorStop(0.6, p.bg[1]); g.addColorStop(1, p.bg[2]);
    x.fillStyle = g; x.fillRect(0, 0, W, H);

    var r = rng(style === 'night' ? 7 : style === 'dawn' ? 21 : 33);
    for (var i = 0; i < 240; i++) {
      var dx = r() * W, dy = Math.pow(r(), 1.6) * H, dr = 0.8 + r() * r() * 3.4;
      x.fillStyle = 'rgba(' + p.dot + ',' + (0.12 + r() * (style === 'day' ? 0.25 : 0.7)).toFixed(2) + ')';
      x.beginPath(); x.arc(dx, dy, dr, 0, 6.2832); x.fill();
    }
    // 那一點光（白天的卡片上，它已經是太陽了）
    if (style === 'day') {
      x.fillStyle = p.acc; x.beginPath(); x.arc(W / 2, 250, 54, 0, 6.2832); x.fill();
    } else {
      var glow = x.createRadialGradient(W / 2, 250, 0, W / 2, 250, 190);
      glow.addColorStop(0, 'rgba(255,244,214,1)'); glow.addColorStop(0.08, 'rgba(255,226,166,.95)');
      glow.addColorStop(0.3, 'rgba(242,196,109,.28)'); glow.addColorStop(1, 'rgba(242,196,109,0)');
      x.fillStyle = glow; x.fillRect(W / 2 - 200, 50, 400, 400);
    }

    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = p.dim;
    x.font = '700 30px ' + fam;
    x.fillText('三　好　四　給', W / 2, 96);

    if (to) { x.font = '500 46px ' + fam; x.fillStyle = p.dim; x.fillText('給　' + to, W / 2, 500); }

    // 字數多就自動縮小，直到放得下
    var size = 104, lines;
    for (; size >= 40; size -= 6) {
      x.font = '900 ' + size + 'px ' + fam;
      lines = wrap(x, msg, 820);
      if (lines.length * size * 1.5 <= 470) break;
    }
    // 讓每一行差不多長：在「行數不變」的前提下，把行寬盡量收窄，最後一行就不會只剩一個字
    if (lines.length > 1 && msg.indexOf('\n') < 0) {
      var lo = 820 / lines.length, hi = 820, want = lines.length;
      for (var b = 0; b < 8; b++) {
        var midW = (lo + hi) / 2;
        if (wrap(x, msg, midW).length <= want) hi = midW; else lo = midW;
      }
      lines = wrap(x, msg, hi);
    }
    var lh = size * 1.5, y0 = 790 - (lines.length - 1) * lh / 2;
    x.fillStyle = p.fg;
    lines.forEach(function (ln, k) { x.fillText(ln, W / 2, y0 + k * lh); });

    if (from) { x.font = '500 44px ' + fam; x.fillStyle = p.dim; x.textAlign = 'right'; x.fillText('——　' + from, W - 130, 1110); x.textAlign = 'center'; }

    x.strokeStyle = p.dim; x.globalAlpha = 0.45; x.lineWidth = 2;
    x.strokeRect(44, 44, W - 88, H - 88);
    x.globalAlpha = 1;
    x.font = '500 28px ' + fam; x.fillStyle = p.dim;
    var d = new Date();
    x.fillText('說好話，一句就夠　·　' + d.getFullYear() + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + ('0' + d.getDate()).slice(-2), W / 2, H - 112);
  }
  var cardRaf = 0;
  function queueCard() { cancelAnimationFrame(cardRaf); cardRaf = requestAnimationFrame(drawCard); }
  [cTo, cMsg, cFrom].forEach(function (el) { el.addEventListener('input', queueCard); });
  cardForm.addEventListener('change', queueCard);
  cardForm.addEventListener('submit', function (e) { e.preventDefault(); });
  $$('#cChips button').forEach(function (b) {
    b.addEventListener('click', function () { cMsg.value = b.textContent; sound.tick(); queueCard(); });
  });
  function cardBlob(done) {
    drawCard();
    if (cv.toBlob) cv.toBlob(done, 'image/png');
    else done(null);
  }
  cardSave.addEventListener('click', function () {
    cardBlob(function (blob) {
      if (!blob) { cardNote.textContent = '這個瀏覽器存不了圖片，請改用截圖。'; return; }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = '好話卡.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      cardNote.textContent = '存好了。傳給那個人吧。';
      sound.rise();
    });
  });
  // 手機上可以直接叫出「分享」選單；電腦不支援的話，這顆按鈕就不出現
  var canShareFiles = false;
  try {
    canShareFiles = !!(navigator.canShare && window.File && navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] }));
  } catch (e) { canShareFiles = false; }
  if (canShareFiles) {
    cardShare.hidden = false;
    cardShare.addEventListener('click', function () {
      cardBlob(function (blob) {
        if (!blob) return;
        navigator.share({ files: [new File([blob], '好話卡.png', { type: 'image/png' })], title: '給你的一句好話' })
          .then(function () { cardNote.textContent = '送出去了。'; }, function (err) {
            // 你自己按了取消，不算失敗；其他情況才提醒
            if (!err || err.name !== 'AbortError') cardNote.textContent = '分享沒成功，請改用下載。';
          });
      });
    });
  }
  drawCard();
  if (document.fonts && document.fonts.load) {
    document.fonts.load('900 60px "SG Serif"', '好').then(queueCard, function () {});
    document.fonts.ready.then(function () { queueCard(); buildBackdrop(); onScroll(); });
  }

  /* ════════════ 七日練習 ════════════ */
  var weekItems = $$('#week li'), weekMsg = $('#weekMsg');
  var weekState = store.get('sg.week');
  if (!Array.isArray(weekState) || weekState.length !== 7) weekState = [false, false, false, false, false, false, false];
  var todayIdx = (new Date().getDay() + 6) % 7;        // 星期一是 0，星期日是 6
  function renderWeek() {
    var n = 0;
    weekItems.forEach(function (li, i) {
      var box = $('input', li);
      box.checked = !!weekState[i];
      li.classList.toggle('is-done', !!weekState[i]);
      li.classList.toggle('is-today', i === todayIdx);
      if (weekState[i]) n++;
    });
    weekMsg.textContent = n === 7 ? '七件都做到了。' : n + '／7';
  }
  weekItems.forEach(function (li, i) {
    $('input', li).addEventListener('change', function (e) {
      weekState[i] = e.target.checked;
      store.set('sg.week', weekState);
      if (e.target.checked) sound.note(i, 0);
      renderWeek();
    });
  });
  renderWeek();
  // 網頁開著過夜的話，回來時「今天」要跟著換
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    var now = (new Date().getDay() + 6) % 7;
    if (now !== todayIdx) { todayIdx = now; renderWeek(); }
  });

  /* ════════════ 開始 ════════════ */
  syncEase();
  renderProof();
  buildBackdrop();
  updateScroll();
  window.addEventListener('load', function () { buildBackdrop(); onScroll(); });

  // 打開開發者工具的人，也值得一句好話。
  try {
    console.log('%c三好四給', 'font: 900 28px serif; color: #f2c46d; background: #05060f; padding: 8px 16px; border-radius: 6px;');
    console.log('會打開這裡的人，通常都很好奇。好奇心是很珍貴的東西，請好好留著。\n這個網站沒有框架，三個 JS 檔都有註解，歡迎慢慢看：sound.js、sky.js、app.js');
  } catch (e) {}
})();
