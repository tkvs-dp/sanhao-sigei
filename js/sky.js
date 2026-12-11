/* ══════════════════════════════════════════════════════════
   sky.js ── 光點
   畫面上所有的光：開場的那一點、排成字的、滿天的星、最後的太陽，
   其實都是「同一群」光點。它們只是換了隊形。

   做法（一句話版）：
     每顆光點都有一個「現在的位置 A」和「要去的位置 B」，
     顯示卡用一個 0 → 1 的數字 t，把它從 A 慢慢推到 B。

   這裡用的是 WebGL（讓顯示卡幫忙算），所以一萬多顆也跑得動。
   如果你的裝置不支援 WebGL，網站會自動改用純 CSS 的版本，內容一樣看得到。
   ══════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var SG = window.SG = window.SG || {};
  var root = document.documentElement;
  var canvas = document.getElementById('sky');

  // ── 萬一沒有 WebGL：給一組「什麼都不做」的替身，其他程式就不用到處檢查 ──
  function noop() {}
  var stub = {
    ok: false, want: noop, setLamps: noop, setCharge: noop, setAgit: noop, setDay: noop,
    setSun: noop, setReduced: noop, rebuild: noop, holds: function () { return false; }
  };

  var gl = null;
  try {
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  } catch (e) { gl = null; }
  if (!gl) { root.classList.add('no-gl'); SG.sky = stub; return; }

  // ── 著色器：在顯示卡上執行的小程式 ──
  // 頂點著色器決定「每顆光點在哪裡、多大、多亮」
  var VERT = [
    'attribute vec4 aSeed;',          // 每顆光點出生時抽到的四個亂數，一輩子不變
    'attribute vec2 aPA;',            // 隊形 A 裡，這顆光點的位置（排字用）
    'attribute vec2 aPB;',            // 隊形 B 裡，這顆光點的位置
    'uniform vec2 uRes;',             // 畫面大小
    'uniform float uDpr, uTime, uT, uScroll, uAgit;',
    'uniform vec4 uA, uB;',           // 隊形：種類、中心 x、中心 y、半徑
    'uniform vec4 uLA, uLB;',         // 外觀：點亮比例、大小、透明度、旋轉速度
    'varying float vAlpha;',
    'varying float vTint;',

    'vec2 place(vec4 d, vec4 l, vec2 buf) {',
    '  if (d.x < 0.5) {',             // 種類 0：滿天星，位置直接用亂數決定
    '    float par = 0.05 + 0.12 * aSeed.z;',
    '    float x = aSeed.x * uRes.x + sin(uTime * 0.07 + aSeed.w * 40.0) * 8.0;',
    '    float y = fract(aSeed.y - uScroll * par / uRes.y) * uRes.y;',
    '    return vec2(x, y);',
    '  }',
    '  if (d.x < 1.5) return d.yz + buf;',   // 種類 1：排成字，位置從緩衝區讀
    '  float r = pow(aSeed.x, 0.62) * d.w;', // 種類 2：圓盤（一點光、雲、太陽）
    '  float ang = aSeed.y * 6.2831853 + uTime * l.w * (0.25 + aSeed.z);',
    '  return d.yz + vec2(cos(ang), sin(ang)) * r;',
    '}',

    'void main() {',
    '  float st = fract(aSeed.w * 7.13 + aSeed.z * 3.7);',   // 每顆光點出發的時間差一點，才不會像閱兵
    '  float e = clamp(uT * 1.6 - st * 0.6, 0.0, 1.0);',
    '  e = e * e * (3.0 - 2.0 * e);',                        // 慢慢起步、慢慢停下
    '  vec2 p = mix(place(uA, uLA, aPA), place(uB, uLB, aPB), e);',
    '  float ph = aSeed.z * 6.2831853;',
    '  p += vec2(cos(ph), sin(ph)) * sin(e * 3.14159) * (16.0 + 64.0 * aSeed.x);',   // 飛的時候繞一點弧線
    '  p += vec2(sin(uTime * 3.3 + aSeed.x * 50.0), cos(uTime * 2.9 + aSeed.y * 50.0)) * uAgit * (6.0 + 26.0 * aSeed.z);',
    '  vec4 l = mix(uLA, uLB, e);',
    '  float vis = 1.0 - smoothstep(l.x - 0.02, l.x, aSeed.w);',
    '  float tw = 0.72 + 0.28 * sin(uTime * (0.6 + aSeed.z * 2.2) + aSeed.x * 60.0);',  // 閃爍
    '  float sz = fract(aSeed.w * 91.7 + aSeed.y * 17.3);',
    '  float halo = step(0.93, sz);',                       // 少數幾顆特別大、特別柔，當作光暈
    '  vAlpha = vis * l.z * tw * mix(1.0, 0.3, halo);',
    '  vTint = aSeed.z;',
    '  gl_Position = vis < 0.004 ? vec4(2.0, 2.0, 0.0, 1.0)',
    '    : vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);',
    '  gl_PointSize = l.y * (0.6 + 0.9 * sz) * mix(1.0, 3.4, halo) * uDpr;',
    '}'
  ].join('\n');

  // 片段著色器決定「每顆光點長什麼樣子」：一個中間亮、邊緣柔的小圓
  var FRAG = [
    'precision mediump float;',
    'uniform float uDay;',            // 0 是夜晚，1 是白天
    'varying float vAlpha;',
    'varying float vTint;',
    'void main() {',
    '  float d = length(gl_PointCoord - 0.5);',
    '  float soft = 1.0 - smoothstep(0.0, 0.5, d);',
    '  float a = mix(min(1.0, pow(soft, 1.5) * 1.35), 1.0 - smoothstep(0.32, 0.5, d), uDay) * vAlpha;',
    '  vec3 night = mix(vec3(1.0, 0.76, 0.40), vec3(1.0, 0.95, 0.86), vTint);',   // 夜裡是金色的光
    '  vec3 day = mix(vec3(0.80, 0.24, 0.10), vec3(0.93, 0.50, 0.16), vTint);',    // 白天是朱紅的墨點
    '  vec3 col = mix(night, day, uDay);',
    // 夜裡用「相加」的方式疊光（越疊越亮），白天改成一般的蓋印。訣竅在最後這個透明度。
    '  gl_FragColor = vec4(col * a, a * uDay);',
    '}'
  ].join('\n');

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  var prog, loc = {};
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) {
    root.classList.add('no-gl'); SG.sky = stub; return;
  }
  gl.useProgram(prog);
  ['aSeed', 'aPA', 'aPB'].forEach(function (n) { loc[n] = gl.getAttribLocation(prog, n); });
  ['uRes', 'uDpr', 'uTime', 'uT', 'uScroll', 'uAgit', 'uDay', 'uA', 'uB', 'uLA', 'uLB'].forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n); });

  // ── 光點的數量：螢幕越大越多，舊電腦少一點 ──
  var vw = window.innerWidth, vh = window.innerHeight;
  var cores = navigator.hardwareConcurrency || 4;
  var N = Math.round(Math.max(6000, Math.min(16000, vw * vh / 85)));
  if (cores <= 4) N = Math.min(N, 10000);
  var dpr = 1;

  var seeds = new Float32Array(N * 4);
  for (var i = 0; i < N * 4; i++) seeds[i] = Math.random();
  var seedBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, seedBuf);
  gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);

  var zeros = new Float32Array(N * 2);
  // 兩個「隊形槽」：一個放現在的隊形，一個放要去的隊形
  var slots = [{ id: 'none', buf: gl.createBuffer() }, { id: 'none', buf: gl.createBuffer() }];
  slots.forEach(function (s) {
    gl.bindBuffer(gl.ARRAY_BUFFER, s.buf);
    gl.bufferData(gl.ARRAY_BUFFER, zeros, gl.DYNAMIC_DRAW);
  });
  var ia = 0;         // 哪一個槽是 A
  var t = 1;          // 從 A 到 B 走了多少（0 → 1）

  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  // ── 把文字變成一堆座標 ──
  var FAMILY = '"SG Serif", "Noto Serif TC", "Songti TC", "PMingLiU", serif';
  function sampleText(rows, fontPx, gap) {
    var cols = 0;
    rows.forEach(function (r) { cols = Math.max(cols, r.length); });
    var w = cols * fontPx + (cols - 1) * gap + 8;
    var h = rows.length * fontPx + (rows.length - 1) * gap * 0.6 + 8;
    var s = Math.min(1, 1300 / w);                       // 畫布太大就縮小來畫，省記憶體
    var c = document.createElement('canvas');
    c.width = Math.ceil(w * s); c.height = Math.ceil(h * s);
    var x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '900 ' + (fontPx * s) + 'px ' + FAMILY;
    rows.forEach(function (row, r) {
      var rowW = row.length * fontPx + (row.length - 1) * gap;
      for (var k = 0; k < row.length; k++) {
        var cx = (w - rowW) / 2 + fontPx / 2 + k * (fontPx + gap);
        var cy = 4 + fontPx / 2 + r * (fontPx + gap * 0.6);
        x.fillText(row[k], cx * s, cy * s + fontPx * s * 0.03);
      }
    });
    var data = x.getImageData(0, 0, c.width, c.height).data;
    var cand = [];
    for (var py = 0; py < c.height; py += 2) {
      for (var px = 0; px < c.width; px += 2) {
        if (data[(py * c.width + px) * 4 + 3] > 110) cand.push(px, py);   // 這個像素有墨水
      }
    }
    var out = new Float32Array(N * 2);
    var m = cand.length / 2;
    if (!m) return out;
    for (var n = 0; n < N; n++) {
      var j = (Math.random() * m) | 0;                   // 每顆光點隨機挑一個有墨水的位置
      out[n * 2] = (cand[j * 2] + Math.random() * 2) / s - w / 2;
      out[n * 2 + 1] = (cand[j * 2 + 1] + Math.random() * 2) / s - h / 2;
    }
    return out;
  }

  // ── 目前的狀態，由 app.js 透過 SG.sky 的函式來改 ──
  var lamps = 0, charge = 0, agit = 0, day = 0, reduced = root.classList.contains('rm');
  var sun = { x: 0.5, y: 1.2, r: 0.2 };
  var heroStage = document.getElementById('heroStage');
  var emberEl = document.getElementById('ember');
  var stillStage = document.getElementById('stillStage');
  var endDot = document.getElementById('endDot');

  function center(el) {
    var r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height];
  }

  // ── 七種隊形 ──
  var points = {};   // 文字隊形的座標，算好就留著重複用
  var shapes = {
    none: { type: 0, dur: 1, look: function () { return [0, 2, 0, 0]; } },
    ember: {                                   // 開場的一點光
      type: 2, dur: 1.4,
      geo: function () {
        var c = center(emberEl);
        var breath = reduced ? 0 : Math.sin(performance.now() / 900) * 1.2;
        return [c[0], c[1], 5 + breath + charge * 44];
      },
      look: function () { return [0.02 + charge * 0.5, 3.2, 1.0, 1.2 + charge * 5]; }
    },
    title: {                                   // 三好四給
      type: 1, dur: 2.6,
      build: function () {
        var c = center(heroStage);
        var wide = vw > vh * 0.95;
        var size = wide ? Math.min(vw * 0.9 / 4.5, c[3] * 0.56, 300) : Math.min(vw * 0.38, c[3] * 0.36);
        return sampleText(wide ? ['三好四給'] : ['三好', '四給'], size, size * 0.12);
      },
      geo: function () { var c = center(heroStage); return [c[0], c[1] + 24, 1]; },
      look: function () { return [1.05, 3.0, 1.0, 0]; }
    },
    stars: {                                   // 滿天星：你做的好事越多，亮的越多
      type: 0, dur: 2.2,
      geo: function () { return [0, 0, 0]; },
      look: function () { var k = vw < 700 ? 0.5 : 1;           // 小螢幕上星星少一點、小一點，才不會蓋住字
        return [Math.min(0.5, 0.06 + lamps * 0.04) * k, vw < 700 ? 2.3 : 3.0, 0.95, 0]; }
    },
    cloud: {                                   // 存好心：還靜不下來的時候
      type: 2, dur: 1.5,
      geo: function () { var c = center(stillStage); return [c[0], c[1], c[2] * 0.5]; },
      look: function () { return [0.5, 2.6, 0.7, reduced ? 0 : 1.5]; }
    },
    heart: {                                   // 存好心：靜下來之後
      type: 1, dur: 1.6,
      build: function () { var c = center(stillStage); return sampleText(['心'], c[2] * 0.8, 0); },
      geo: function () { var c = center(stillStage); return [c[0], c[1], 1]; },
      look: function () { return [1.05, 2.7, 0.95, 0]; }
    },
    seed: {                                    // 結尾：所有的光，收回成一點，交到你手上
      type: 2, dur: 2.2,
      geo: function () { var c = center(endDot); return [c[0], c[1], 9]; },
      look: function () { return [0.06, 3.2, 1.0, reduced ? 0 : 1.0]; }
    },
    sun: {                                     // 太陽：所有的燈合在一起
      type: 2, dur: 2.4,
      geo: function () { return [sun.x * vw, sun.y * vh, sun.r * Math.min(vw, vh)]; },
      look: function () { return [1.05, 3.4 - day * 0.6, 0.5 + day * 0.25, reduced ? 0 : 0.12]; }
    }
  };

  function load(slot, id) {
    slot.id = id;
    var sh = shapes[id];
    if (sh.type !== 1) return;
    if (!points[id]) points[id] = sh.build();
    gl.bindBuffer(gl.ARRAY_BUFFER, slot.buf);
    gl.bufferData(gl.ARRAY_BUFFER, points[id], gl.DYNAMIC_DRAW);
  }

  var desired = 'ember', manual = null;
  load(slots[1], 'ember');

  function resize() {
    vw = window.innerWidth; vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, vw < 700 ? 2 : 1.6);
    var w = Math.round(vw * dpr), h = Math.round(vh * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
  }
  function rebuild() {            // 視窗大小變了、字型載好了：字的座標要重算
    points = {};
    slots.forEach(function (s) { if (shapes[s.id] && shapes[s.id].type === 1) load(s, s.id); });
  }
  var lastW = 0, lastH = 0, resizeTimer = 0;
  window.addEventListener('resize', function () {
    resize();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      // 寬度變了，或高度變很多，字的大小才需要重算（手機網址列伸縮那一點點不算）
      if (Math.abs(window.innerWidth - lastW) > 2 || Math.abs(window.innerHeight - lastH) > 120) {
        lastW = window.innerWidth; lastH = window.innerHeight; rebuild();
      }
    }, 200);
  });
  resize(); lastW = vw; lastH = vh;
  if (document.fonts && document.fonts.load) {
    document.fonts.load('900 64px "SG Serif"', '三好四給心').then(rebuild, noop);
  }

  // ── 每一格畫面 ──
  function bindAttr(name, buf, size) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc[name]);
    gl.vertexAttribPointer(loc[name], size, gl.FLOAT, false, 0, 0);
  }

  var last = performance.now(), time = 0, lost = false, lastSig = '';
  function frame(now) {
    if (lost) return;                 // 顯示卡把畫布收回去了：停下來，改用 CSS 的版本
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!reduced) time += dt;

    // 決定 t 往哪走：想要的隊形在 B 就前進，在 A 就後退，都不是就先走到最近的一端再換隊形
    var A = slots[ia], B = slots[1 - ia];
    var speed = reduced ? 1000 : 1 / shapes[desired].dur;
    if (B.id === desired) {
      if (manual !== null) t += (manual - t) * Math.min(1, dt * (reduced ? 60 : 3.5));
      else t = Math.min(1, t + dt * speed);
    } else if (A.id === desired) {
      t = Math.max(0, t - dt * speed);
    } else if (t >= 0.999) {
      ia = 1 - ia; t = 0; load(slots[1 - ia], desired);
    } else if (t <= 0.001) {
      t = 0; load(B, desired);
    } else {
      t += (t > 0.5 ? 1 : -1) * dt * speed * 2.5;
      t = Math.max(0, Math.min(1, t));
    }
    A = slots[ia]; B = slots[1 - ia];
    var sa = shapes[A.id], sb = shapes[B.id];
    var ga = sa.geo ? sa.geo() : [0, 0, 0], gb = sb.geo ? sb.geo() : [0, 0, 0];
    var la = sa.look(), lb = sb.look();

    // 減少動態的時候畫面常常是靜止的：跟上一格一模一樣，就不必重畫，讓舊電腦休息
    if (reduced) {
      var sig = [A.id, B.id, t, vw, vh, day, window.pageYOffset | 0].concat(ga, gb, la, lb).join(',');
      if (sig === lastSig) return;
      lastSig = sig;
    } else lastSig = '';

    gl.clear(gl.COLOR_BUFFER_BIT);
    bindAttr('aSeed', seedBuf, 4);
    bindAttr('aPA', A.buf, 2);
    bindAttr('aPB', B.buf, 2);
    gl.uniform2f(loc.uRes, vw, vh);
    gl.uniform1f(loc.uDpr, dpr);
    gl.uniform1f(loc.uTime, time);
    gl.uniform1f(loc.uT, t);
    gl.uniform1f(loc.uScroll, window.pageYOffset || 0);
    gl.uniform1f(loc.uAgit, reduced ? 0 : agit);
    gl.uniform1f(loc.uDay, day);
    gl.uniform4f(loc.uA, sa.type, ga[0], ga[1], ga[2]);
    gl.uniform4f(loc.uB, sb.type, gb[0], gb[1], gb[2]);
    gl.uniform4f(loc.uLA, la[0], la[1], la[2], la[3]);
    gl.uniform4f(loc.uLB, lb[0], lb[1], lb[2], lb[3]);
    gl.drawArrays(gl.POINTS, 0, N);
  }
  requestAnimationFrame(frame);

  canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault(); lost = true; root.classList.add('no-gl');
  });

  // ── 對外的遙控器 ──
  SG.sky = {
    ok: true,
    /* 想要哪個隊形。第二個參數（0–1）可以手動控制走到哪裡，「存好心」那段會用到 */
    want: function (id, m) { desired = id; manual = (typeof m === 'number') ? m : null; },
    /* 現在是不是已經排好某個隊形了 */
    holds: function (id) {
      var A = slots[ia], B = slots[1 - ia];
      return (B.id === id && t >= 0.999) || (A.id === id && (t <= 0.001 || B.id === desired));
    },
    setLamps: function (n) { lamps = n; },
    setCharge: function (c) { charge = c; },
    setAgit: function (v) { agit = v; },
    setDay: function (v) { day = v; },
    setSun: function (x, y, r) { sun.x = x; sun.y = y; sun.r = r; },
    setReduced: function (v) { reduced = !!v; },
    rebuild: rebuild,
    debug: function () { return { A: slots[ia].id, B: slots[1 - ia].id, t: t, desired: desired, N: N }; }
  };
})();
