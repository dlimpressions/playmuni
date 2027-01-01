/* Rockola Playmuni - Modo Piped (audio sin iframe de YouTube) */
(function () {
  'use strict';

  const PIPED_KEY = 'playmuni_piped_mode';
  const PIPED_INSTANCES = [
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de',
    'https://api.piped.yt',
    'https://pipedapi.leptons.xyz',
    'https://pipedapi.drgns.space',
    'https://pipedapi.reallyaweso.me'
  ];

  let pipedOn = localStorage.getItem(PIPED_KEY) === 'on';
  let pipedAudio = null;
  let pipedBtn = null;
  let pipedRequestId = 0;
  let pipedCurrentVideoId = null;
  let pipedOwnsPlayback = false;
  let lastFallbackId = null;

  const original = {
    playYoutubeId: window.playYoutubeId,
    aplicarVolumenYoutube: window.aplicarVolumenYoutube,
    iniciarFadeInYoutube: window.iniciarFadeInYoutube,
    iniciarMonitorFade: window.iniciarMonitorFade,
    detenerFadeMonitors: window.detenerFadeMonitors,
    isPlayingNow: window.isPlayingNow,
    togglePlay: window.togglePlay,
    pausarReproduccionLocal: window.pausarReproduccionLocal,
    reproducirRadio: window.reproducirRadio
  };

  function injectCSS() {
    if (document.getElementById('pipedStyles')) return;
    const css = `
      #pipedToggleBtn {
        position: absolute;
        top: 10px;
        right: 54px;
        width: 38px; height: 38px;
        border-radius: 50%;
        border: 1px solid rgba(255,255,255,.25);
        background: rgba(18,9,18,.78);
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
      #pipedToggleBtn:hover { transform: scale(1.06); border-color: #00e5ff; }
      #pipedToggleBtn.on {
        border-color: #00e5ff;
        color: #00e5ff;
        box-shadow: 0 0 14px rgba(0,229,255,.55);
      }
      #pipedAudio { display: none; }
      @media (max-width: 600px) {
        #pipedToggleBtn { width: 34px; height: 34px; top: 8px; right: 48px; font-size: .9rem; }
      }
    `;
    const styleEl = document.createElement('style');
    styleEl.id = 'pipedStyles';
    styleEl.textContent = css;
    document.head.appendChild(styleEl);
  }

  function buildUI() {
    const deckPanel = document.querySelector('.deck-panel');
    if (!deckPanel) return false;
    if (document.getElementById('pipedToggleBtn')) return true;
    if (getComputedStyle(deckPanel).position === 'static') deckPanel.style.position = 'relative';

    const b = document.createElement('button');
    b.id = 'pipedToggleBtn';
    b.type = 'button';
    b.textContent = '🎧';
    b.title = 'Modo Piped: reproducir solo audio sin iframe de YouTube';
    b.setAttribute('aria-label', 'Activar o desactivar modo Piped');
    deckPanel.appendChild(b);
    pipedBtn = b;
    b.addEventListener('click', function (ev) {
      ev.stopPropagation();
      setPipedOn(!pipedOn);
    });

    if (!document.getElementById('pipedAudio')) {
      const a = document.createElement('audio');
      a.id = 'pipedAudio';
      a.preload = 'none';
      document.body.appendChild(a);
      pipedAudio = a;
      a.addEventListener('ended', onPipedEnded);
      a.addEventListener('error', onPipedError);
      a.addEventListener('playing', onPipedPlaying);
      a.addEventListener('pause', onPipedPaused);
    } else {
      pipedAudio = document.getElementById('pipedAudio');
    }

    applyPipedUI();
    return true;
  }

  function applyPipedUI() {
    if (pipedBtn) {
      pipedBtn.classList.toggle('on', pipedOn);
      pipedBtn.setAttribute('aria-pressed', pipedOn ? 'true' : 'false');
    }
  }

  function setPipedOn(val) {
    pipedOn = !!val;
    localStorage.setItem(PIPED_KEY, pipedOn ? 'on' : 'off');
    applyPipedUI();
    try {
      if (typeof window.mostrarToast === 'function') {
        window.mostrarToast(pipedOn ? '🎧 Modo Piped activado' : '▶ Modo YouTube activado');
      }
    } catch (e) {}
  }

  function pipedVolume() {
    const slider = document.getElementById('volumeSlider');
    return slider ? Math.max(0, Math.min(100, Number(slider.value))) : 85;
  }

  function empalmeActive() {
    const btn = document.getElementById('btnCrossfade');
    return !!(btn && btn.classList.contains('active'));
  }

  function repeatActive() {
    const btn = document.getElementById('btnRepeat');
    return !!(btn && btn.classList.contains('active'));
  }

  async function fetchFromPiped(videoId) {
    for (let i = 0; i < PIPED_INSTANCES.length; i++) {
      const base = PIPED_INSTANCES[i];
      try {
        const res = await fetch(base + '/streams/' + encodeURIComponent(videoId), {
          headers: { 'Accept': 'application/json' }
        });
        if (!res.ok) continue;
        const data = await res.json();
        const audioStreams = data.audioStreams || [];
        if (!audioStreams.length) continue;
        let chosen = audioStreams.find(s => (s.mimeType || '').includes('mp4'));
        if (!chosen) chosen = audioStreams[0];
        const sameType = audioStreams.filter(s => s.mimeType === chosen.mimeType);
        sameType.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
        chosen = sameType[0] || chosen;
        if (chosen && chosen.url) return chosen.url;
      } catch (e) { /* siguiente instancia */ }
    }
    return null;
  }

  function fallbackToYouTube(id) {
    if (lastFallbackId === id) return;
    lastFallbackId = id;
    pipedOwnsPlayback = false;
    if (original.playYoutubeId) {
      try { original.playYoutubeId(id); } catch (e) {}
    }
    try {
      if (typeof window.mostrarToast === 'function') {
        window.mostrarToast('⚠️ Piped falló. Probando con YouTube...');
      }
    } catch (e) {}
  }

  window.playYoutubeId = function (id) {
    if (!id) return;
    if (!pipedOn) {
      pipedOwnsPlayback = false;
      return original.playYoutubeId ? original.playYoutubeId(id) : undefined;
    }
    const seq = ++pipedRequestId;
    pipedCurrentVideoId = id;
    try { if (typeof window.pausarRadio === 'function') window.pausarRadio(); } catch (e) {}
    if (pipedAudio) { try { pipedAudio.pause(); } catch (e) {} }

    fetchFromPiped(id).then(url => {
      if (seq !== pipedRequestId) return;
      if (!url) { fallbackToYouTube(id); return; }
      if (!pipedAudio) return;
      pipedAudio.src = url;
      pipedAudio.volume = empalmeActive() ? 0 : (pipedVolume() / 100);
      pipedAudio.play().then(() => {
        pipedOwnsPlayback = true;
        if (empalmeActive()) {
          try { if (typeof window.iniciarFadeInYoutube === 'function') window.iniciarFadeInYoutube(); } catch (e) {}
        }
        try { if (typeof window.iniciarMonitorFade === 'function') window.iniciarMonitorFade(); } catch (e) {}
      }).catch(() => {
        fallbackToYouTube(id);
      });
    });
  };

  window.aplicarVolumenYoutube = function () {
    if (!pipedOn) {
      return original.aplicarVolumenYoutube ? original.aplicarVolumenYoutube() : undefined;
    }
    if (pipedAudio) pipedAudio.volume = pipedVolume() / 100;
  };

  window.iniciarFadeInYoutube = function () {
    if (!pipedOn) {
      return original.iniciarFadeInYoutube ? original.iniciarFadeInYoutube() : undefined;
    }
    if (!pipedAudio) return;
    if (!empalmeActive()) { pipedAudio.volume = pipedVolume() / 100; return; }
    const target = pipedVolume();
    let v = 0;
    pipedAudio.volume = 0;
    const stepMs = 50;
    const steps = Math.max(1, Math.round(900 / stepMs));
    const inc = target / steps;
    if (window.__pipedFadeInTimer) clearInterval(window.__pipedFadeInTimer);
    window.__pipedFadeInTimer = setInterval(() => {
      if (!pipedAudio || pipedAudio.paused) {
        clearInterval(window.__pipedFadeInTimer);
        window.__pipedFadeInTimer = null;
        return;
      }
      v += inc;
      if (v >= target) {
        v = target;
        clearInterval(window.__pipedFadeInTimer);
        window.__pipedFadeInTimer = null;
      }
      pipedAudio.volume = Math.max(0, Math.min(1, v / 100));
    }, stepMs);
  };

  window.iniciarMonitorFade = function () {
    if (!pipedOn) {
      return original.iniciarMonitorFade ? original.iniciarMonitorFade() : undefined;
    }
    if (window.__pipedFadeMonitor) clearInterval(window.__pipedFadeMonitor);
    window.__pipedFadeMonitor = setInterval(() => {
      if (!pipedAudio) return;
      if (!empalmeActive()) { pipedAudio.volume = pipedVolume() / 100; return; }
      const dur = pipedAudio.duration;
      const cur = pipedAudio.currentTime;
      if (!dur || !isFinite(dur) || dur <= 0) return;
      const rest = dur - cur;
      const FADE_OUT_SECONDS = 5;
      if (rest <= FADE_OUT_SECONDS && rest > 0.15) {
        const factor = Math.max(0, rest / FADE_OUT_SECONDS);
        pipedAudio.volume = Math.max(0, Math.min(1, (pipedVolume() / 100) * factor));
      } else if (rest > FADE_OUT_SECONDS) {
        if (!window.__pipedFadeInTimer) pipedAudio.volume = pipedVolume() / 100;
      }
    }, 200);
  };

  window.detenerFadeMonitors = function () {
    if (window.__pipedFadeMonitor) { clearInterval(window.__pipedFadeMonitor); window.__pipedFadeMonitor = null; }
    if (window.__pipedFadeInTimer) { clearInterval(window.__pipedFadeInTimer); window.__pipedFadeInTimer = null; }
    if (original.detenerFadeMonitors) original.detenerFadeMonitors();
  };

  window.isPlayingNow = function () {
    if (pipedOwnsPlayback && pipedAudio && !pipedAudio.paused && !pipedAudio.ended) return true;
    try { if (original.isPlayingNow) return original.isPlayingNow(); } catch (e) {}
    return false;
  };

  window.togglePlay = function () {
    if (pipedOwnsPlayback && pipedAudio) {
      if (pipedAudio.paused) pipedAudio.play().catch(() => {});
      else pipedAudio.pause();
      return;
    }
    if (original.togglePlay) original.togglePlay();
  };

  window.pausarReproduccionLocal = function () {
    if (pipedAudio) { try { pipedAudio.pause(); } catch (e) {} }
    pipedOwnsPlayback = false;
    if (original.pausarReproduccionLocal) original.pausarReproduccionLocal();
  };

  window.reproducirRadio = function (index) {
    if (pipedAudio) { try { pipedAudio.pause(); } catch (e) {} }
    pipedOwnsPlayback = false;
    if (original.reproducirRadio) return original.reproducirRadio(index);
  };

  function onPipedEnded() {
    if (repeatActive() && pipedAudio) {
      try { pipedAudio.currentTime = 0; pipedAudio.play(); } catch (e) {}
      return;
    }
    pipedOwnsPlayback = false;
    try { if (typeof window.siguiente === 'function') window.siguiente(); } catch (e) {}
  }

  function onPipedError() {
    if (pipedCurrentVideoId) fallbackToYouTube(pipedCurrentVideoId);
  }

  function onPipedPlaying() {
    try { if (typeof window.setEstadoVisual === 'function') window.setEstadoVisual(true); } catch (e) {}
    try { if (typeof window.serviProgramarBroadcast === 'function') window.serviProgramarBroadcast(); } catch (e) {}
  }

  function onPipedPaused() {
    try { if (typeof window.setEstadoVisual === 'function') window.setEstadoVisual(false); } catch (e) {}
    try { if (typeof window.serviProgramarBroadcast === 'function') window.serviProgramarBroadcast(); } catch (e) {}
  }

  function init() {
    injectCSS();
    if (!buildUI()) {
      let tries = 0;
      const timer = setInterval(() => {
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

  window.PlaymuniPiped = {
    setOn: setPipedOn,
    get on() { return pipedOn; }
  };
})();
