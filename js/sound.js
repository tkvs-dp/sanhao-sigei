/* ══════════════════════════════════════════════════════════
   sound.js ── 聲音
   這裡沒有任何錄音檔。每一個聲音，都是瀏覽器當場用「振盪器」算出來的。
   聲音預設關閉，等你說開才開。這也是一種給人方便。
   ══════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var SG = window.SG = window.SG || {};

  var ctx = null;      // AudioContext：瀏覽器的「音響」
  var master = null;   // 總音量
  var out = null;      // 最後一道閘門：關掉聲音時，連還在響的餘音也一起收掉
  var on = false;
  var listeners = [];

  function ensure() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      // 一點點回音，讓聲音像在一個安靜的房間裡
      var delay = ctx.createDelay(1);
      var fb = ctx.createGain();
      var wet = ctx.createGain();
      delay.delayTime.value = 0.31;
      fb.gain.value = 0.28;
      wet.gain.value = 0.22;
      out = ctx.createGain();
      out.gain.value = 1;
      out.connect(ctx.destination);
      master.connect(out);
      master.connect(delay);
      delay.connect(fb); fb.connect(delay);
      delay.connect(wet); wet.connect(out);
    } catch (e) { ctx = null; return false; }
    return true;
  }

  /* 一個會自己慢慢消失的音。freq：頻率，dur：長度（秒），vol：音量，type：波形 */
  function tone(freq, dur, vol, type, when) {
    if (!on || !ctx) return;
    var t = ctx.currentTime + (when || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  /* 缽聲：一個基音，加上幾個不成整數倍的泛音。
     每個泛音都配一個差一點點的雙胞胎，兩個音互相干擾，就有「嗡──」的起伏。 */
  function bowl(freq, vol) {
    if (!on || !ctx) return;
    var v = vol || 0.2;
    var partials = [[1, 1, 7], [2.71, 0.45, 5], [5.15, 0.2, 3.2], [8.3, 0.08, 1.8]];
    partials.forEach(function (p) {
      tone(freq * p[0], p[2], v * p[1], 'sine');
      tone(freq * p[0] * 1.004, p[2], v * p[1] * 0.7, 'sine');
    });
  }

  /* 五聲音階：宮 商 角 徵 羽。只用這五個音，怎麼按都和諧。 */
  var PENTA = [0, 2, 4, 7, 9];
  function note(i, octave) {
    var step = PENTA[((i % 5) + 5) % 5] + 12 * (octave || 0);
    var f = 293.66 * Math.pow(2, step / 12);
    tone(f, 1.6, 0.16, 'triangle');
    tone(f * 2, 0.9, 0.05, 'sine');
  }

  SG.sound = {
    isOn: function () { return on; },
    set: function (value) {
      if (value && !ensure()) { value = false; }
      on = !!value;
      if (on && ctx && ctx.state === 'suspended') ctx.resume();
      if (ctx && out) {                       // 開：淡入；關：很快地淡出，不留餘音
        out.gain.cancelScheduledValues(ctx.currentTime);
        out.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, on ? 0.02 : 0.05);
      }
      listeners.forEach(function (fn) { fn(on); });
      if (on) note(0, 0);     // 打開時輕輕響一聲，讓你知道「真的開了」
    },
    onChange: function (fn) { listeners.push(fn); },
    bowl: bowl,
    note: note,
    /* 一小段上行的音，用在「做到了」的時候 */
    rise: function () { [0, 2, 4].forEach(function (n, k) { if (on && ctx) { var f = 293.66 * Math.pow(2, PENTA[n] / 12) * 2; tone(f, 1.4, 0.12, 'triangle', k * 0.13); } }); },
    /* 很輕的一聲，用在按鈕 */
    tick: function () { tone(880, 0.18, 0.05, 'sine'); }
  };
})();
