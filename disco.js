/* Rockola Playmuni - Luces de discoteca sincronizadas */
(function () {
  'use strict';

  const STORAGE_KEY = 'playmuni_disco_lights';
  let enabled = localStorage.getItem(STORAGE_KEY) !== 'off';
  let pausedByScroll = false;
  let scrollTimer = null;
  let lightsRoot = null;
  let btn = null;
  let rafId = null;
  let lastTime = performance.now();
  let smoothPulse = 0;
  let fakeClock = 0;
  let cornerEls = [];
  const cornerVals = [0, 0, 0, 0];

  function findTurntable() {
    return document.querySelector('.turntable') || document.querySelector('.deck-panel');
  }

  function hashRand(seed) {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function injectCSS() {
    if (document.getElementById('discoLightsStyles')) return;
    const css = `
      .disco-lights {
        position: absolute;
        inset: 0;
        pointer-events: none;
        overflow: visible;
        z-index: 7;
        transition: opacity .25s ease;
      }
      .disco-lights.disco-off { display: none; }
      .disco-lights.disco-paused { opacity: .16; }
      .disco-lights.disco-paused .disco-beam { opacity: .06 !important; }
      .disco-lights.disco-paused .disco-lamp {
        opacity: .28 !important;
        transform: scale(.9) !important;
        box-shadow: none !important;
      }

      .disco-corner {
        position: absolute;
        width: 34px;
        height: 34px;
        --p: 0;
        --p2: 0;
        transform: translate(-50%, -50%);
      }
      .disco-corner.disco-tl { left: 2%; top: 2%; }
      .disco-corner.disco-tr { right: 2%; top: 2%; transform: translate(50%, -50%); }
      .disco-corner.disco-bl { left: 2%; bottom: 2%; transform: translate(-50%, 50%); }
      .disco-corner.disco-br { right: 2%; bottom: 2%; transform: translate(50%, 50%); }

      .disco-lamp {
        position: absolute;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 30%, #fff 0%, #ffd1e8 30%, #ff2e88 70%, #7a0f3d 100%);
        box-shadow:
          0 0 calc(6px + 26px * var(--p)) rgba(255, 46, 136, calc(.35 + .65 * var(--p))),
          0 0 calc(12px + 48px * var(--p)) rgba(255, 46, 136, calc(.18 + .35 * var(--p)));
        opacity: calc(.25 + .75 * var(--p));
        transform: scale(calc(.75 + .45 * var(--p)));
        transition: opacity .08s linear, transform .08s linear;
      }
      .disco-corner .disco-lamp-a { left: 2px; top: 2px; }
      .disco-corner .disco-lamp-b {
        right: 2px;
        bottom: 2px;
        background: radial-gradient(circle at 35% 30%, #fff 0%, #d9fff9 30%, #00f5d4 70%, #006b5e 100%);
        box-shadow:
          0 0 calc(6px + 26px * var(--p2)) rgba(0, 245, 212, calc(.35 + .65 * var(--p2))),
          0 0 calc(12px + 48px * var(--p2)) rgba(0, 245, 212, calc(.18 + .35 * var(--p2)));
        opacity: calc(.25 + .75 * var(--p2));
        transform: scale(calc(.75 + .45 * var(--p2)));
      }

      .disco-corner.disco-tr .disco-lamp-a {
        background: radial-gradient(circle at 35% 30%, #fff 0%, #fff0c2 30%, #ffb703 70%, #7a5200 100%);
        box-shadow:
          0 0 calc(6px + 26px * var(--p)) rgba(255, 183, 3, calc(.35 + .65 * var(--p))),
          0 0 calc(12px + 48px * var(--p)) rgba(255, 183, 3, calc(.18 + .35 * var(--p)));
      }
      .disco-corner.disco-tr .disco-lamp-b {
        background: radial-gradient(circle at 35% 30%, #fff 0%, #e3d9ff 30%, #9d7bff 70%, #3c1f7a 100%);
        box-shadow:
          0 0 calc(6px + 26px * var(--p2)) rgba(157, 123, 255, calc(.35 + .65 * var(--p2))),
          0 0 calc(12px + 48px * var(--p2)) rgba(157, 123, 255, calc(.18 + .35 * var(--p2)));
      }

      .disco-corner.disco-bl .disco-lamp-a {
        background: radial-gradient(circle at 35% 30%, #fff 0%, #e3d9ff 30%, #9d7bff 70%, #3c1f7a 100%);
        box-shadow:
          0 0 calc(6px + 26px * var(--p)) rgba(157, 123, 255, calc(.35 + .65 * var(--p))),
          0 0 calc(12px + 48px * var(--p)) rgba(157, 123, 255, calc(.18 + .35 * var(--p)));
      }
      .disco-corner.disco-bl .disco-lamp-b {
        background: radial-gradient(circle at 35% 30%, #fff 0%, #fff0c2 30%, #ffb703 70%, #7a5200 100%);
        box-shadow:
          0 0 calc(6px + 26px * var(--p2)) rgba(255, 183, 3, calc(.35 + .65 * var(--p2))),
          0 0 calc(12px + 48px * var(--p2)) rgba(255, 183, 3, calc(.18 + .35 * var(--p2)));
      }

      .disco-corner.disco-br .disco-lamp-a {
        background: radial-gradient(circle at 35% 30%, #fff 0%, #ffd1e8 30%, #ff2e88 70%, #7a0f3d 100%);
      }
      .disco-corner.disco-br .disco-lamp-b {
        background: radial-gradient(circle at 35% 30%, #fff 0%, #d9fff9 30%, #00f5d4 70%, #006b5e 100%);
      }

      .disco-beam {
        position: absolute;
        width: 150px;
        height: 100px;
        left: 50%;
        top: 50%;
        transform-origin: 0% 0%;
        pointer-events: none;
        opacity: calc(.04 + .55 * var(--p));
        background: linear-gradient(90deg, rgba(255,255,255,.55), rgba(255,46,136,.25) 35%, transparent 75%);
        clip-path: polygon(0 45%, 100% 0, 100% 100%, 0 55%);
        filter: blur(4px);
        mix-blend-mode: screen;
        transition: opacity .08s linear;
      }
      .disco-corner.disco-tl .disco-beam {
        transform: rotate(40deg) scaleX(calc(.6 + .5 * var(--p)));
      }
      .disco-corner.disco-tr .disco-beam {
        transform: rotate(140deg) scaleX(calc(.6 + .5 * var(--p)));
        background: linear-gradient(90deg, rgba(255,255,255,.55), rgba(255,183,3,.25) 35%, transparent 75%);
      }
      .disco-corner.disco-bl .disco-beam {
        transform: rotate(-40deg) scaleX(calc(.6 + .5 * var(--p)));
        background: linear-gradient(90deg, rgba(255,255,255,.55), rgba(157,123,255,.25) 35%, transparent 75%);
      }
      .disco-corner.disco-br .disco-beam {
        transform: rotate(220deg) scaleX(calc(.6 + .5 * var(--p)));
        background: linear-gradient(90deg, rgba(255,255,255,.55), rgba(0,245,212,.25) 35%, transparent 75%);
      }

      #discoToggleBtn {
        position: absolute;
        top: 10px;
        right: 10px;
        width: 38px;
        height: 38px;
        border-radius: 50%;
        border: 1px solid rgba(255,255,255,.25);
        background: rgba(18, 9, 18, .78);
        color: #fff;
        font-size: 1rem;
        cursor: pointer;
        z-index: 20;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 0 12px rgba(255,255,255,.08);
        transition: transform .15s, box-shadow .15s, border-color .15s;
      }
      #discoToggleBtn:hover { transform: scale(1.06); border-color: #ffb703; }
      #discoToggleBtn.on { border-color: #ff2e88; box-shadow: 0 0 14px rgba(255,46,136,.5); }

      @media (max-width: 600px) {
        .disco-lamp { width: 13px; height: 13px; }
        .disco-corner { width: 28px; height: 28px; }
        .disco-beam { width: 110px; height: 76px; }
        #discoToggleBtn { width: 34px; height: 34px; top: 8px; right: 8px; font-size: .92rem; }
      }
    `;
    const styleEl = document.createElement('style');
    styleEl.id = 'discoLightsStyles';
    styleEl.textContent = css;
    document.head.appendChild(styleEl);
  }

  function buildUI() {
    const turntable = findTurntable();
    if (!turntable) return false;
    if (document.getElementById('discoLights')) return true;

    if (getComputedStyle(turntable).position === 'static') {
      turntable.style.position = 'relative';
    }

    const root = document.createElement('div');
    root.id = 'discoLights';
    root.className = 'disco-lights';
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = `
      <div class="disco-corner disco-tl">
        <span class="disco-lamp disco-lamp-a"></span>
        <span class="disco-lamp disco-lamp-b"></span>
        <span class="disco-beam"></span>
      </div>
      <div class="disco-corner disco-tr">
        <span class="disco-lamp disco-lamp-a"></span>
        <span class="disco-lamp disco-lamp-b"></span>
        <span class="disco-beam"></span>
      </div>
      <div class="disco-corner disco-bl">
        <span class="disco-lamp disco-lamp-a"></span>
        <span class="disco-lamp disco-lamp-b"></span>
        <span class="disco-beam"></span>
      </div>
      <div class="disco-corner disco-br">
        <span class="disco-lamp disco-lamp-a"></span>
        <span class="disco-lamp disco-lamp-b"></span>
        <span class="disco-beam"></span>
      </div>
    `;
    turntable.appendChild(root);
    lightsRoot = root;
    cornerEls = Array.from(root.querySelectorAll('.disco-corner'));

    const deckPanel = document.querySelector('.deck-panel') || turntable.parentElement;
    if (deckPanel && !document.getElementById('discoToggleBtn')) {
      if (getComputedStyle(deckPanel).position === 'static') {
        deckPanel.style.position = 'relative';
      }
      const b = document.createElement('button');
      b.id = 'discoToggleBtn';
      b.type = 'button';
      b.title = 'Activar / desactivar luces de discoteca';
      b.setAttribute('aria-label', 'Activar o desactivar luces');
      deckPanel.appendChild(b);
      btn = b;
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        setEnabled(!enabled, true);
      });
    }

    applyEnabledState();
    setupScrollPause();
    return true;
  }

  function applyEnabledState() {
    if (!lightsRoot) return;
    lightsRoot.classList.toggle('disco-off', !enabled);
    if (btn) {
      btn.textContent = enabled ? '💡' : '🌑';
      btn.classList.toggle('on', enabled);
      btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    }
    if (enabled) startLoop();
    else if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function setEnabled(val, persist) {
    enabled = !!val;
    if (persist) localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
    applyEnabledState();
  }

  function setupScrollPause() {
    const pauseNow = function () {
      pausedByScroll = true;
      if (lightsRoot) lightsRoot.classList.add('disco-paused');
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(function () {
        pausedByScroll = false;
        if (lightsRoot) lightsRoot.classList.remove('disco-paused');
      }, 1000);
    };

    const list = document.getElementById('listContainer');
    if (list) list.addEventListener('scroll', pauseNow, { passive: true });
    window.addEventListener('scroll', pauseNow, { passive: true });

    document.addEventListener('touchmove', function (e) {
      const t = e.target;
      if (t && t.closest && (t.closest('#listContainer') || t.closest('.library-panel'))) {
        pauseNow();
      }
    }, { passive: true });

    document.addEventListener('wheel', function (e) {
      const t = e.target;
      if (t && t.closest && (t.closest('#listContainer') || t.closest('.library-panel'))) {
        pauseNow();
      }
    }, { passive: true });
  }

  function isPlayingNow() {
    try {
      if (typeof modoActual !== 'undefined' && modoActual === 'youtube') {
        if (typeof ytReady !== 'undefined' && ytReady &&
            typeof ytPlayer !== 'undefined' && ytPlayer &&
            typeof ytPlayer.getPlayerState === 'function') {
          const st = ytPlayer.getPlayerState();
          return st === 1 || st === 3;
        }
        return false;
      }
      if (typeof modoActual !== 'undefined' && modoActual === 'radio') {
        const audio = document.getElementById('radioAudio');
        return !!audio && !audio.paused && !audio.ended;
      }
    } catch (err) {}
    return false;
  }

  function getBeatTime() {
    try {
      if (typeof modoActual !== 'undefined' && modoActual === 'youtube' &&
          typeof ytReady !== 'undefined' && ytReady &&
          typeof ytPlayer !== 'undefined' && ytPlayer &&
          typeof ytPlayer.getCurrentTime === 'function') {
        return ytPlayer.getCurrentTime() || 0;
      }
    } catch (err) {}
    return fakeClock;
  }

  function updateLights(now) {
    if (!lightsRoot) return;
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    fakeClock += dt;

    const playing = isPlayingNow() && !pausedByScroll;
    const t = getBeatTime();

    const bpm = 118 + Math.floor(((t / 12) % 1) * 16);
    const beatFreq = bpm / 60;
    const phase = (t * beatFreq) % 1;
    const baseBeat = Math.pow(1 - phase, 3);

    const sec = Math.floor(t * 2);
    const strobe = hashRand(sec) > 0.72 ? Math.pow(1 - ((t * 2) % 1), 2) : 0;

    const target = playing ? Math.min(1, baseBeat * 0.85 + strobe * 0.55) : 0;
    smoothPulse += (target - smoothPulse) * Math.min(1, dt * 18);

    const offsets = [0, 0.25, 0.5, 0.75];
    for (let i = 0; i < cornerEls.length; i++) {
      const corner = cornerEls[i];
      const ph = (phase + offsets[i] + i * 0.11) % 1;
      let p = playing ? Math.pow(1 - ph, 2.5) : 0;
      if (strobe > 0) {
        p = Math.max(p, strobe * (0.4 + 0.6 * hashRand(sec + i * 7)));
      }
      const prev = cornerVals[i];
      const val = prev + (p - prev) * Math.min(1, dt * 20);
      cornerVals[i] = val;
      corner.style.setProperty('--p', val.toFixed(3));
      corner.style.setProperty('--p2', Math.max(0, 1 - val).toFixed(3));
    }

    lightsRoot.classList.toggle('disco-playing', playing);
    if (enabled) rafId = requestAnimationFrame(updateLights);
  }

  function startLoop() {
    if (!enabled || rafId) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(updateLights);
  }

  function init() {
    injectCSS();
    if (!buildUI()) {
      let tries = 0;
      const timer = setInterval(function () {
        tries++;
        if (buildUI() || tries > 25) clearInterval(timer);
      }, 300);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.PlaymuniDisco = {
    setEnabled: setEnabled,
    get enabled() { return enabled; }
  };
})();
