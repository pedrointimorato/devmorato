(() => {
  "use strict";

  const STORAGE_KEY = "visuaudi-settings-v1";
  const RING = 48000;

  const THEMES = {
    radio: {
      lineColor: "#ffb347",
      background: "#1a1008",
      glow: 18,
      thickness: 2.4,
      gain: 1.55,
      windowMs: 72,
      persist: 0.35,
      style: "line",
      grid: true,
      spectrum: false,
      trigger: true,
      scanlines: true,
      vu: true,
    },
    fosforo: {
      lineColor: "#39ff14",
      background: "#031003",
      glow: 22,
      thickness: 2.2,
      gain: 1.7,
      windowMs: 56,
      persist: 0.55,
      style: "line",
      grid: true,
      spectrum: false,
      trigger: true,
      scanlines: true,
      vu: true,
    },
    ambar: {
      lineColor: "#ff9f1c",
      background: "#140c06",
      glow: 20,
      thickness: 2.6,
      gain: 1.5,
      windowMs: 80,
      persist: 0.28,
      style: "line",
      grid: true,
      spectrum: false,
      trigger: true,
      scanlines: true,
      vu: true,
    },
    neon: {
      lineColor: "#00f0ff",
      background: "#070814",
      glow: 26,
      thickness: 2.4,
      gain: 1.45,
      windowMs: 64,
      persist: 0.22,
      style: "line",
      grid: true,
      spectrum: true,
      trigger: false,
      scanlines: false,
      vu: false,
    },
    terminal: {
      lineColor: "#39ff14",
      background: "#020802",
      glow: 10,
      thickness: 1.8,
      gain: 1.7,
      windowMs: 70,
      persist: 0.2,
      style: "bars",
      grid: true,
      spectrum: false,
      trigger: false,
      scanlines: true,
      vu: false,
    },
    minimal: {
      lineColor: "#1c1a17",
      background: "#f7f3ea",
      glow: 0,
      thickness: 1.6,
      gain: 1.35,
      windowMs: 90,
      persist: 0,
      style: "line",
      grid: false,
      spectrum: false,
      trigger: false,
      scanlines: false,
      vu: false,
    },
    glitch: {
      lineColor: "#f4e9ff",
      background: "#120814",
      glow: 16,
      thickness: 2,
      gain: 1.5,
      windowMs: 60,
      persist: 0.18,
      style: "line",
      grid: true,
      spectrum: true,
      trigger: false,
      scanlines: false,
      vu: false,
    },
    walkie: {
      lineColor: "#c9d36a",
      background: "#141a10",
      glow: 4,
      thickness: 1.7,
      gain: 1.6,
      windowMs: 68,
      persist: 0.08,
      style: "line",
      grid: true,
      spectrum: false,
      trigger: true,
      scanlines: false,
      lcd: true,
      vu: true,
    },
    px: {
      lineColor: "#ff6a2a",
      background: "#160806",
      glow: 16,
      thickness: 2.3,
      gain: 1.55,
      windowMs: 74,
      persist: 0.3,
      style: "line",
      grid: true,
      spectrum: false,
      trigger: true,
      scanlines: true,
      vu: true,
    },
    vhf: {
      lineColor: "#5ce1ff",
      background: "#061018",
      glow: 14,
      thickness: 1.9,
      gain: 1.5,
      windowMs: 60,
      persist: 0.18,
      style: "line",
      grid: true,
      spectrum: false,
      trigger: true,
      scanlines: true,
      vu: true,
    },
    base: {
      lineColor: "#8dffc4",
      background: "#0b1014",
      glow: 10,
      thickness: 1.6,
      gain: 1.45,
      windowMs: 84,
      persist: 0.22,
      style: "line",
      grid: true,
      spectrum: true,
      trigger: true,
      scanlines: false,
      fineGrid: true,
      vu: true,
    },
  };

  const THEME_CHROME = {
    radio: { brand: "VISUAUD", accent: "I", band: "AM · 540–1600", dial: true, vu: true, vuLabel: "VU" },
    fosforo: { brand: "VISUAUD", accent: "I", band: "CRT · 10×8", dial: true, vu: true, vuLabel: "VU" },
    ambar: { brand: "VISUAUD", accent: "I", band: "AM · 540–1600", dial: true, vu: true, vuLabel: "VU" },
    neon: { dial: false, vu: false },
    terminal: { dial: false, vu: false },
    minimal: { dial: false, vu: false },
    glitch: { dial: false, vu: false },
    walkie: { brand: "HT-40", accent: "", band: "CH 04 · UHF 462.637", dial: true, vu: true, vuLabel: "S" },
    px: { brand: "PX-27", accent: "", band: "CH 19 · 27.185 MHz · PX", dial: true, vu: true, vuLabel: "S" },
    vhf: { brand: "VHF-M", accent: "", band: "146.520 MHz · VHF FM", dial: true, vu: true, vuLabel: "S" },
    base: { brand: "BASE", accent: "", band: "7.120 MHz · LSB · BASE", dial: true, vu: true, vuLabel: "S" },
  };

  const els = {
    status: document.getElementById("status"),
    error: document.getElementById("error"),
    btnDemo: document.getElementById("btn-demo"),
    btnMic: document.getElementById("btn-mic"),
    fileInput: document.getElementById("file-input"),
    btnPlay: document.getElementById("btn-play"),
    btnMute: document.getElementById("btn-mute"),
    scope: document.getElementById("scope"),
    vu: document.getElementById("vu"),
    readout: document.getElementById("readout"),
    faceKnobs: document.getElementById("face-knobs"),
    facePlay: document.getElementById("face-play"),
    faceMute: document.getElementById("face-mute"),
    footerMode: document.getElementById("footer-mode"),
    recordMode: document.getElementById("record-mode"),
    btnRecord: document.getElementById("btn-record"),
    recIndicator: document.getElementById("rec-indicator"),
    recTime: document.getElementById("rec-time"),
    lineColor: document.getElementById("line-color"),
    bgColor: document.getElementById("bg-color"),
    glow: document.getElementById("glow"),
    thickness: document.getElementById("thickness"),
    gain: document.getElementById("gain"),
    window: document.getElementById("window"),
    persist: document.getElementById("persist"),
    style: document.getElementById("style"),
    grid: document.getElementById("grid"),
    spectrum: document.getElementById("spectrum"),
    trigger: document.getElementById("trigger"),
    btnExport: document.getElementById("btn-export"),
    btnSave: document.getElementById("btn-save"),
    btnLoad: document.getElementById("btn-load"),
    btnReset: document.getElementById("btn-reset"),
  };

  const scopeCtx = els.scope.getContext("2d");
  const vuCtx = els.vu.getContext("2d");

  const state = {
    theme: "radio",
    source: "none",
    sourceLabel: "—",
    muted: false,
    playing: false,
    footerMode: "text",
    recordMode: "visor",
    ...cloneTheme("radio"),
  };

  let audioCtx = null;
  let analyser = null;
  let masterGain = null;
  let monitorGain = null;
  let recordDest = null;
  let captureNode = null;
  let workletReady = false;
  let micStream = null;
  let currentSource = null;
  let demoBuffer = null;
  let fileBuffer = null;
  let fileName = "";
  let raf = 0;
  let lastVu = 0;
  let glitchTick = 0;
  let recorder = null;
  let recordChunks = [];
  let recordMime = "";
  let recordStartedAt = 0;
  let recordTimer = 0;
  let panelCanvas = null;
  let panelCtx = null;

  const ring = new Float32Array(RING);
  let ringWrite = 0;
  let ringFilled = 0;
  const timeScratch = new Float32Array(2048);
  const freqScratch = new Uint8Array(1024);
  let drawBuf = new Float32Array(4096);

  function cloneTheme(id) {
    return { ...THEMES[id] };
  }

  function setStatus(text) {
    els.status.textContent = text;
  }

  function setError(text) {
    if (!text) {
      els.error.hidden = true;
      els.error.textContent = "";
      return;
    }
    els.error.hidden = false;
    els.error.textContent = text;
  }

  function applyThemeChrome(id) {
    document.body.className = "theme-" + id;
    document.body.dataset.theme = id;
    document.querySelectorAll(".theme-chip").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.theme === id ? "true" : "false");
    });
    const chrome = THEME_CHROME[id] || {};
    const dial = document.querySelector(".dial-row");
    const vu = document.querySelector(".vu");
    const band = document.querySelector(".band");
    const plate = document.querySelector(".brand-plate");
    const vuLabel = vu && vu.querySelector("span");
    if (dial) dial.hidden = !chrome.dial;
    if (vu) vu.hidden = !chrome.vu;
    if (plate && chrome.brand) {
      plate.textContent = "";
      plate.appendChild(document.createTextNode(chrome.brand));
      if (chrome.accent) {
        const mark = document.createElement("span");
        mark.textContent = chrome.accent;
        plate.appendChild(mark);
      }
    }
    if (band) band.textContent = chrome.band || "";
    if (vuLabel) vuLabel.textContent = chrome.vuLabel || "VU";
  }

  function isRoundKnob(id) {
    return id === "radio" || id === "fosforo" || id === "ambar" || id === "px";
  }

  function syncControls() {
    els.lineColor.value = state.lineColor;
    els.bgColor.value = state.background;
    els.glow.value = String(state.glow);
    els.thickness.value = String(state.thickness);
    els.gain.value = String(state.gain);
    els.window.value = String(state.windowMs);
    els.persist.value = String(state.persist);
    els.style.value = state.style;
    els.grid.checked = !!state.grid;
    els.spectrum.checked = !!state.spectrum;
    els.trigger.checked = !!state.trigger;
    els.footerMode.value = state.footerMode === "knobs" ? "knobs" : "text";
    els.recordMode.value = state.recordMode === "painel" ? "painel" : "visor";
    applyFooterMode();
  }

  function readControls() {
    state.lineColor = els.lineColor.value;
    state.background = els.bgColor.value;
    state.glow = Number(els.glow.value);
    state.thickness = Number(els.thickness.value);
    state.gain = Number(els.gain.value);
    state.windowMs = Number(els.window.value);
    state.persist = Number(els.persist.value);
    state.style = els.style.value;
    state.grid = els.grid.checked;
    state.spectrum = els.spectrum.checked;
    state.trigger = els.trigger.checked;
    state.footerMode = els.footerMode.value === "knobs" ? "knobs" : "text";
    state.recordMode = els.recordMode.value === "painel" ? "painel" : "visor";
    applyFooterMode();
  }

  function applyFooterMode() {
    const knobs = state.footerMode === "knobs";
    els.readout.hidden = knobs;
    els.faceKnobs.hidden = !knobs;
    syncFaceButtons();
  }

  function syncFaceButtons() {
    const canPause = state.source === "demo" || state.source === "file";
    els.facePlay.disabled = state.source === "mic";
    if (state.source === "mic") els.facePlay.textContent = "Ao vivo";
    else if (state.playing) els.facePlay.textContent = "Pausar";
    else els.facePlay.textContent = "Retomar";
    els.faceMute.textContent = state.muted ? "Com som" : "Silenciar";
    els.faceMute.disabled = state.source === "mic";
    if (!canPause && state.source !== "mic" && state.source !== "none") {
      els.facePlay.disabled = false;
    }
  }

  function applyTheme(id, keepTweaks) {
    if (!THEMES[id]) return;
    state.theme = id;
    applyThemeChrome(id);
    if (!keepTweaks) {
      const footerMode = state.footerMode;
      const recordMode = state.recordMode;
      Object.assign(state, cloneTheme(id));
      state.footerMode = footerMode === "knobs" ? "knobs" : "text";
      state.recordMode = recordMode === "painel" ? "painel" : "visor";
    }
    syncControls();
  }

  function snapshot() {
    readControls();
    return {
      theme: state.theme,
      lineColor: state.lineColor,
      background: state.background,
      glow: state.glow,
      thickness: state.thickness,
      gain: state.gain,
      windowMs: state.windowMs,
      persist: state.persist,
      style: state.style,
      grid: state.grid,
      spectrum: state.spectrum,
      trigger: state.trigger,
      footerMode: state.footerMode,
      recordMode: state.recordMode,
    };
  }

  function restore(data) {
    if (!data || typeof data !== "object") return false;
    const theme = THEMES[data.theme] ? data.theme : "radio";
    applyTheme(theme, true);
    Object.assign(state, {
      lineColor: data.lineColor || state.lineColor,
      background: data.background || state.background,
      glow: num(data.glow, state.glow),
      thickness: num(data.thickness, state.thickness),
      gain: num(data.gain, state.gain),
      windowMs: num(data.windowMs, state.windowMs),
      persist: num(data.persist, state.persist),
      style: data.style || state.style,
      grid: data.grid !== undefined ? !!data.grid : state.grid,
      spectrum: data.spectrum !== undefined ? !!data.spectrum : state.spectrum,
      trigger: data.trigger !== undefined ? !!data.trigger : state.trigger,
      footerMode: data.footerMode === "knobs" ? "knobs" : "text",
      recordMode: data.recordMode === "painel" ? "painel" : "visor",
    });
    syncControls();
    return true;
  }

  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function pushSamples(chunk) {
    for (let i = 0; i < chunk.length; i++) {
      ring[ringWrite] = chunk[i];
      ringWrite = (ringWrite + 1) % RING;
      if (ringFilled < RING) ringFilled++;
    }
  }

  function sampleAt(indexFromEnd) {
    const idx = (ringWrite - 1 - indexFromEnd + RING * 4) % RING;
    return ring[idx];
  }

  async function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) throw new Error("Este navegador não tem Web Audio API.");
      audioCtx = new Ctx();
      masterGain = audioCtx.createGain();
      monitorGain = audioCtx.createGain();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.55;
      masterGain.connect(analyser);
      analyser.connect(monitorGain);
      monitorGain.connect(audioCtx.destination);
      recordDest = audioCtx.createMediaStreamDestination();
      analyser.connect(recordDest);
      await setupCapture();
    }
    if (audioCtx.state === "suspended") await audioCtx.resume();
    monitorGain.gain.value = state.muted || state.source === "mic" ? 0 : 0.9;
  }

  async function setupCapture() {
    const code = `
      class VisuaudiCapture extends AudioWorkletProcessor {
        process(inputs) {
          const ch = inputs[0] && inputs[0][0];
          if (ch && ch.length) this.port.postMessage(ch);
          return true;
        }
      }
      registerProcessor("visuaudi-capture", VisuaudiCapture);
    `;
    try {
      const blob = new Blob([code], { type: "application/javascript" });
      const url = URL.createObjectURL(blob);
      await audioCtx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      captureNode = new AudioWorkletNode(audioCtx, "visuaudi-capture");
      captureNode.port.onmessage = (ev) => pushSamples(ev.data);
      const silent = audioCtx.createGain();
      silent.gain.value = 0;
      masterGain.connect(captureNode);
      captureNode.connect(silent);
      silent.connect(audioCtx.destination);
      workletReady = true;
    } catch (err) {
      workletReady = false;
    }
  }

  function stopCurrent() {
    if (currentSource) {
      try { currentSource.stop(); } catch (_) {}
      try { currentSource.disconnect(); } catch (_) {}
      currentSource = null;
    }
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      micStream = null;
    }
    state.playing = false;
    syncFaceButtons();
  }

  function connectSource(node) {
    node.connect(masterGain);
    currentSource = node;
  }

  function makeDemoBuffer(ctx) {
    const seconds = 4;
    const sr = ctx.sampleRate;
    const n = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const syl = 0.5 + 0.5 * Math.sin(2 * Math.PI * 3.1 * t);
      const gate = syl > 0.32 ? 1 : 0.1;
      const f0 = 118 + 16 * Math.sin(2 * Math.PI * 0.65 * t);
      let s = 0;
      for (let h = 1; h <= 14; h++) {
        const freq = f0 * h;
        const form =
          Math.exp(-Math.pow((freq - 720) / 190, 2)) +
          0.72 * Math.exp(-Math.pow((freq - 1240) / 230, 2)) +
          0.38 * Math.exp(-Math.pow((freq - 2550) / 420, 2));
        s += (form / h) * Math.sin(2 * Math.PI * freq * t + h);
      }
      const noise = (Math.random() * 2 - 1) * (syl < 0.42 ? 0.16 : 0.025);
      d[i] = Math.tanh((s * 0.92 + noise) * gate * 1.7);
    }
    return buf;
  }

  function startBuffer(buffer, loop) {
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.loop = !!loop;
    connectSource(src);
    src.start();
    src.onended = () => {
      if (currentSource === src && !src.loop) {
        state.playing = false;
        els.btnPlay.textContent = "Tocar";
      }
    };
    state.playing = true;
    els.btnPlay.hidden = false;
    els.btnPlay.textContent = "Pausar";
    els.btnMute.hidden = false;
    syncFaceButtons();
  }

  async function startDemo() {
    setError("");
    await ensureAudio();
    stopCurrent();
    if (!demoBuffer) demoBuffer = makeDemoBuffer(audioCtx);
    state.source = "demo";
    state.sourceLabel = "demonstração";
    startBuffer(demoBuffer, true);
    monitorGain.gain.value = state.muted ? 0 : 0.9;
    setPressed("demo");
    setStatus("Sinal de demonstração: voz sintetizada em loop.");
  }

  async function startMic() {
    setError("");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("Este navegador não libera o microfone. Use a demonstração ou um arquivo.");
      return;
    }
    try {
      await ensureAudio();
      stopCurrent();
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });
      const src = audioCtx.createMediaStreamSource(micStream);
      connectSource(src);
      state.source = "mic";
      state.sourceLabel = "microfone";
      state.playing = true;
      monitorGain.gain.value = 0;
      els.btnPlay.hidden = true;
      els.btnMute.hidden = true;
      setPressed("mic");
      setStatus("Microfone ativo. Fale perto do aparelho.");
      syncFaceButtons();
    } catch (err) {
      const denied = err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
      try {
        await startDemo();
      } catch (_) {}
      setError(
        denied
          ? "Permissão do microfone negada. Você ainda pode usar a demonstração ou enviar um arquivo."
          : "Não foi possível abrir o microfone. Tente a demonstração ou um arquivo de áudio."
      );
      setStatus("Microfone indisponível. A demonstração continua no oscilograma.");
    }
  }

  async function startFile(file) {
    setError("");
    await ensureAudio();
    const raw = await file.arrayBuffer();
    try {
      fileBuffer = await audioCtx.decodeAudioData(raw.slice(0));
    } catch (_) {
      setError("Não consegui ler esse arquivo de áudio. Tente wav, mp3, ogg ou m4a.");
      return;
    }
    stopCurrent();
    fileName = file.name;
    state.source = "file";
    state.sourceLabel = file.name;
    startBuffer(fileBuffer, false);
    monitorGain.gain.value = state.muted ? 0 : 0.9;
    setPressed("file");
    setStatus("Tocando arquivo: " + file.name);
  }

  function setPressed(which) {
    els.btnDemo.setAttribute("aria-pressed", which === "demo" ? "true" : "false");
    els.btnMic.setAttribute("aria-pressed", which === "mic" ? "true" : "false");
  }

  function togglePlay() {
    if (state.source !== "file" && state.source !== "demo") return;
    if (state.playing) {
      stopCurrent();
      els.btnPlay.textContent = "Tocar";
      setStatus("Áudio pausado. O último traço permanece na tela.");
      syncFaceButtons();
    } else if (state.source === "demo" && demoBuffer) {
      startBuffer(demoBuffer, true);
      setStatus("Sinal de demonstração: voz sintetizada em loop.");
    } else if (state.source === "file" && fileBuffer) {
      startBuffer(fileBuffer, false);
      setStatus("Tocando arquivo: " + fileName);
    }
  }

  function toggleMute() {
    state.muted = !state.muted;
    if (monitorGain) {
      monitorGain.gain.value = state.muted || state.source === "mic" ? 0 : 0.9;
    }
    els.btnMute.textContent = state.muted ? "Ouvir" : "Silenciar";
    syncFaceButtons();
  }

  function faceTogglePlay() {
    if (state.source === "none") {
      startDemo().catch(showStartError);
      return;
    }
    togglePlay();
  }

  function resizeCanvas(canvas, ctx) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w: rect.width, h: rect.height, dpr };
  }

  function fillWindow(count) {
    if (drawBuf.length !== count) drawBuf = new Float32Array(count);
    const available = Math.max(1, ringFilled);
    const n = Math.min(count, available);
    let startLag = n - 1;
    if (state.trigger && n > 24) {
      const search = Math.min(available - 1, n + 400);
      for (let lag = n; lag < search; lag++) {
        const a = sampleAt(lag);
        const b = sampleAt(lag - 1);
        if (a <= 0 && b > 0) {
          startLag = lag;
          break;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      drawBuf[i] = sampleAt(startLag - i) * state.gain;
    }
    for (let i = n; i < count; i++) drawBuf[i] = 0;
    return n;
  }

  function hexToRgba(hex, a) {
    const h = hex.replace("#", "");
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const n = parseInt(full, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r},${g},${b},${a})`;
  }

  function drawGrid(ctx, w, h, color) {
    ctx.save();
    ctx.strokeStyle = hexToRgba(color, 0.22);
    ctx.lineWidth = 1;
    const fine = !!(THEMES[state.theme] && THEMES[state.theme].fineGrid);
    const cols = fine ? 20 : 10;
    const rows = fine ? 12 : 8;
    ctx.beginPath();
    for (let i = 0; i <= cols; i++) {
      const x = (w * i) / cols;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let j = 0; j <= rows; j++) {
      const y = (h * j) / rows;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.strokeStyle = hexToRgba(color, 0.4);
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    if (fine) {
      ctx.strokeStyle = hexToRgba(color, 0.28);
      ctx.beginPath();
      for (let i = 0; i <= cols; i++) {
        const x = (w * i) / cols;
        ctx.moveTo(x, h / 2 - 4);
        ctx.lineTo(x, h / 2 + 4);
      }
      for (let j = 0; j <= rows; j++) {
        const y = (h * j) / rows;
        ctx.moveTo(w / 2 - 4, y);
        ctx.lineTo(w / 2 + 4, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLcdMatrix(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
    for (let y = 0; y < h; y += 3) {
      for (let x = 0; x < w; x += 3) ctx.fillRect(x + 2, y + 2, 1, 1);
    }
    ctx.restore();
  }

  function drawScanlines(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    ctx.restore();
  }

  function yOf(sample, mid, amp) {
    return mid - Math.tanh(sample) * amp;
  }

  function strokeWave(ctx, w, waveH, color, width, glow) {
    const mid = waveH / 2;
    const amp = waveH * 0.42;
    const count = drawBuf.length;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.shadowColor = color;
    ctx.shadowBlur = glow;

    if (state.style === "filled" || state.style === "mirror") {
      ctx.beginPath();
      ctx.moveTo(0, mid);
      for (let i = 0; i < count; i++) {
        const x = (i / (count - 1)) * w;
        ctx.lineTo(x, yOf(drawBuf[i], mid, amp));
      }
      if (state.style === "mirror") {
        for (let i = count - 1; i >= 0; i--) {
          const x = (i / (count - 1)) * w;
          ctx.lineTo(x, yOf(-drawBuf[i], mid, amp));
        }
      } else {
        ctx.lineTo(w, mid);
      }
      ctx.closePath();
      ctx.globalAlpha = 0.28;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (state.style === "dots") {
      const step = Math.max(1, Math.floor(count / Math.max(40, w / 6)));
      for (let i = 0; i < count; i += step) {
        const x = (i / (count - 1)) * w;
        ctx.beginPath();
        ctx.arc(x, yOf(drawBuf[i], mid, amp), Math.max(1.2, width), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (state.style === "bars") {
      const bars = Math.min(96, Math.floor(w / 6));
      const bw = w / bars;
      for (let b = 0; b < bars; b++) {
        const i = Math.floor((b / bars) * (count - 1));
        const y = yOf(drawBuf[i], mid, amp);
        ctx.fillRect(b * bw + 1, Math.min(y, mid), Math.max(1, bw - 2), Math.abs(y - mid));
      }
    } else {
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const x = (i / (count - 1)) * w;
        const y = yOf(drawBuf[i], mid, amp);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      if (state.style === "mirror") {
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const x = (i / (count - 1)) * w;
          const y = yOf(-drawBuf[i], mid, amp);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawSpectrum(ctx, w, y0, h) {
    if (!analyser) return;
    analyser.getByteFrequencyData(freqScratch);
    const bars = 64;
    const bw = w / bars;
    ctx.save();
    ctx.shadowBlur = state.glow * 0.4;
    ctx.shadowColor = state.lineColor;
    for (let i = 0; i < bars; i++) {
      const v = freqScratch[Math.floor((i / bars) * freqScratch.length)] / 255;
      const bh = v * (h - 8);
      ctx.fillStyle = hexToRgba(state.lineColor, 0.35 + v * 0.65);
      ctx.fillRect(i * bw + 1, y0 + h - bh, Math.max(1, bw - 2), bh);
    }
    ctx.restore();
  }

  function drawVu(rms) {
    const { w, h } = resizeCanvas(els.vu, vuCtx);
    vuCtx.clearRect(0, 0, w, h);
    const vuFace = {
      radio: "#1a140c",
      fosforo: "#041004",
      ambar: "#1a1008",
      walkie: "#10160c",
      px: "#1a0a08",
      vhf: "#07141c",
      base: "#0c1216",
    };
    vuCtx.fillStyle = vuFace[state.theme] || "#1a140c";
    const radius = Math.min(w * 0.46, Math.max(24, h - 16));
    vuCtx.beginPath();
    vuCtx.moveTo(w / 2 - radius, h - 8);
    vuCtx.arc(w / 2, h - 8, radius, Math.PI, 0);
    vuCtx.closePath();
    vuCtx.fill();
    vuCtx.strokeStyle = state.lineColor;
    vuCtx.lineWidth = 2;
    vuCtx.stroke();

    const db = Math.max(-20, Math.min(3, 20 * Math.log10(rms + 1e-6)));
    const t = (db + 20) / 23;
    lastVu += (t - lastVu) * 0.18;
    const ang = Math.PI + lastVu * Math.PI;
    const cx = w / 2;
    const cy = h - 8;
    vuCtx.strokeStyle = lastVu > 0.82 ? "#e23b2f" : state.lineColor;
    vuCtx.lineWidth = 2.4;
    vuCtx.beginPath();
    vuCtx.moveTo(cx, cy);
    vuCtx.lineTo(cx + Math.cos(ang) * radius * 0.86, cy + Math.sin(ang) * radius * 0.86);
    vuCtx.stroke();

    vuCtx.fillStyle = hexToRgba(state.lineColor, 0.9);
    vuCtx.font = Math.max(10, Math.round(w * 0.055)) + "px Courier New, monospace";
    vuCtx.textAlign = "center";
    vuCtx.textBaseline = "middle";
    vuCtx.fillText("-20", cx - radius * 0.62, cy - radius * 0.22);
    vuCtx.fillText("0", cx, cy - radius * 0.72);
    vuCtx.fillText("+3", cx + radius * 0.62, cy - radius * 0.22);
    vuCtx.textAlign = "start";
    vuCtx.textBaseline = "alphabetic";
  }

  function drawFrame() {
    raf = requestAnimationFrame(drawFrame);
    if (!workletReady && analyser) {
      analyser.getFloatTimeDomainData(timeScratch);
      pushSamples(timeScratch.subarray(timeScratch.length - 512));
    }

    const { w, h } = resizeCanvas(els.scope, scopeCtx);
    const persist = Math.max(0, Math.min(0.92, state.persist));
    scopeCtx.fillStyle = hexToRgba(state.background, persist > 0 ? 1 - persist : 1);
    scopeCtx.fillRect(0, 0, w, h);

    const sr = audioCtx ? audioCtx.sampleRate : 48000;
    const count = Math.max(64, Math.min(RING - 2, Math.round((state.windowMs / 1000) * sr)));
    fillWindow(count);

    let rms = 0;
    for (let i = 0; i < count; i++) rms += drawBuf[i] * drawBuf[i];
    rms = Math.sqrt(rms / count);

    const waveH = state.spectrum ? h * 0.68 : h;
    if (state.grid) drawGrid(scopeCtx, w, waveH, state.lineColor);

    if (state.theme === "glitch") {
      glitchTick++;
      strokeWave(scopeCtx, w, waveH, "#ff2a6d", state.thickness + 0.4, state.glow);
      scopeCtx.save();
      scopeCtx.translate(glitchTick % 17 === 0 ? 5 : 2.5, glitchTick % 11 === 0 ? 1 : 0);
      strokeWave(scopeCtx, w, waveH, "#2de2ff", state.thickness + 0.4, state.glow);
      scopeCtx.restore();
      if (glitchTick % 23 === 0) {
        const gy = Math.random() * waveH;
        scopeCtx.drawImage(els.scope, 0, gy, w, 10, 6, gy, w, 10);
      }
    }

    strokeWave(scopeCtx, w, waveH, state.lineColor, state.thickness, state.glow);
    if (state.spectrum) drawSpectrum(scopeCtx, w, waveH, h - waveH);
    if (THEMES[state.theme] && THEMES[state.theme].scanlines) drawScanlines(scopeCtx, w, h);
    if (THEMES[state.theme] && THEMES[state.theme].lcd) drawLcdMatrix(scopeCtx, w, h);

    drawVu(rms);
    const db = (20 * Math.log10(rms + 1e-6)).toFixed(1);
    els.readout.textContent = `fonte: ${state.sourceLabel} · ${db} dB · ${state.windowMs} ms`;
    if (recorder && state.recordMode === "painel") drawPanel();
  }

  function recordingSupported() {
    return !!(
      window.MediaRecorder &&
      window.HTMLCanvasElement &&
      HTMLCanvasElement.prototype.captureStream &&
      window.AudioContext &&
      AudioContext.prototype.createMediaStreamDestination
    );
  }

  function pickRecordMime() {
    const types = [
      "video/mp4",
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    for (let i = 0; i < types.length; i++) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(types[i])) return types[i];
    }
    return "";
  }

  function formatRecordTime(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = String(Math.floor(total / 60)).padStart(2, "0");
    const s = String(total % 60).padStart(2, "0");
    return m + ":" + s;
  }

  function solidCssColor(value, fallback) {
    const v = (value || "").trim();
    if (!v || v === "transparent" || v === "rgba(0, 0, 0, 0)") return fallback;
    if (v.charAt(0) === "#" || v.indexOf("rgb") === 0 || v.indexOf("hsl") === 0) return v;
    return fallback;
  }

  function themePaint() {
    const body = getComputedStyle(document.body);
    const cabinet = getComputedStyle(document.querySelector(".cabinet"));
    const pageFallback = {
      radio: "#2a1a10",
      fosforo: "#0c120e",
      ambar: "#1a120c",
      neon: "#070814",
      terminal: "#020802",
      minimal: "#f4f1ea",
      glitch: "#120814",
      walkie: "#1a1d18",
      px: "#1a1c1f",
      vhf: "#12161a",
      base: "#161a1e",
    };
    const cabinetFallback = {
      radio: "#3d2616",
      fosforo: "#121a13",
      ambar: "#2a1a10",
      neon: "#0a0e1c",
      terminal: "#041004",
      minimal: "#fffdf8",
      glitch: "#1a0c20",
      walkie: "#2a2e28",
      px: "#2a2d32",
      vhf: "#1c2329",
      base: "#2a3138",
    };
    return {
      page: solidCssColor(body.backgroundColor, solidCssColor(body.getPropertyValue("--page"), pageFallback[state.theme] || "#1a120c")),
      ink: body.color || "#f6ead4",
      muted: body.getPropertyValue("--muted").trim() || "#d7c2a2",
      accent: body.getPropertyValue("--accent").trim() || state.lineColor,
      cabinet: solidCssColor(cabinet.backgroundColor, solidCssColor(body.getPropertyValue("--panel"), cabinetFallback[state.theme] || "#2a1a10")),
      cabinetImage: cabinet.backgroundImage || "none",
      border: cabinet.borderTopColor || "#c9a36a",
      btn: body.getPropertyValue("--btn").trim() || "#3b2718",
      btnInk: body.getPropertyValue("--btn-ink").trim() || "#f6ead4",
    };
  }

  function fillCabinetFace(ctx, w, h, paint) {
    if (state.theme === "radio") {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#6b4428");
      g.addColorStop(0.18, "#3d2616");
      g.addColorStop(1, "#2a1a10");
      ctx.fillStyle = g;
      return;
    }
    if (state.theme === "fosforo") {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#1a241c");
      g.addColorStop(1, "#0e140f");
      ctx.fillStyle = g;
      return;
    }
    if (state.theme === "ambar") {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#3a2416");
      g.addColorStop(1, "#1c120c");
      ctx.fillStyle = g;
      return;
    }
    if (state.theme === "walkie") {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#3a3f36");
      g.addColorStop(1, "#1c201b");
      ctx.fillStyle = g;
      return;
    }
    if (state.theme === "px") {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#4a5058");
      g.addColorStop(0.12, "#2c3036");
      g.addColorStop(1, "#1a1d22");
      ctx.fillStyle = g;
      return;
    }
    if (state.theme === "vhf") {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#2a333b");
      g.addColorStop(1, "#141a1f");
      ctx.fillStyle = g;
      return;
    }
    if (state.theme === "base") {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#3d464e");
      g.addColorStop(1, "#1c2228");
      ctx.fillStyle = g;
      return;
    }
    ctx.fillStyle = paint.cabinet;
  }

  function boxOf(el, origin) {
    const r = el.getBoundingClientRect();
    return {
      x: r.left - origin.left,
      y: r.top - origin.top,
      w: r.width,
      h: r.height,
    };
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawPanel() {
    if (!panelCanvas) {
      panelCanvas = document.createElement("canvas");
      panelCanvas.setAttribute("aria-hidden", "true");
      panelCanvas.style.cssText = "position:fixed;left:-10000px;top:0;pointer-events:none;";
      document.body.appendChild(panelCanvas);
      panelCtx = panelCanvas.getContext("2d");
    }
    const cabinet = document.querySelector(".cabinet");
    const origin = cabinet.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.round(origin.width));
    const h = Math.max(240, Math.round(origin.height));
    const recording = !!(recorder && recorder.state === "recording");
    if (!recording && (panelCanvas.width !== Math.round(w * dpr) || panelCanvas.height !== Math.round(h * dpr))) {
      panelCanvas.width = Math.round(w * dpr);
      panelCanvas.height = Math.round(h * dpr);
    }
    const drawW = panelCanvas.width / dpr;
    const drawH = panelCanvas.height / dpr;
    panelCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const paint = themePaint();
    panelCtx.fillStyle = paint.page;
    panelCtx.fillRect(0, 0, drawW, drawH);
    fillCabinetFace(panelCtx, drawW, drawH, paint);
    panelCtx.strokeStyle = paint.border;
    panelCtx.lineWidth = 2;
    drawRoundRect(panelCtx, 1, 1, drawW - 2, drawH - 2, 18);
    panelCtx.fill();
    panelCtx.stroke();

    const dial = document.querySelector(".dial-row");
    if (dial && !dial.hidden) {
      const brand = document.querySelector(".brand-plate");
      const band = document.querySelector(".band");
      const brandBox = boxOf(brand, origin);
      const bandBox = boxOf(band, origin);
      const chrome = THEME_CHROME[state.theme] || {};
      const brandFont = state.theme === "radio" || state.theme === "fosforo" || state.theme === "ambar"
        ? "700 13px Palatino, Georgia, serif"
        : "700 13px Courier New, monospace";
      panelCtx.font = brandFont;
      panelCtx.textBaseline = "middle";
      if ("letterSpacing" in panelCtx) {
        panelCtx.letterSpacing = chrome.accent ? "0.28em" : "0.12em";
      }
      panelCtx.fillStyle = paint.ink;
      panelCtx.fillText(chrome.brand || brand.textContent, brandBox.x, brandBox.y + brandBox.h / 2);
      if (chrome.accent) {
        const brandW = panelCtx.measureText(chrome.brand || "").width;
        panelCtx.fillStyle = paint.accent;
        panelCtx.fillText(chrome.accent, brandBox.x + brandW, brandBox.y + brandBox.h / 2);
      }
      if ("letterSpacing" in panelCtx) panelCtx.letterSpacing = "0px";
      panelCtx.fillStyle = getComputedStyle(band).color || paint.muted;
      panelCtx.font = "12px Courier New, monospace";
      panelCtx.textAlign = "right";
      panelCtx.fillText(band.textContent, bandBox.x + bandBox.w, bandBox.y + bandBox.h / 2);
      panelCtx.textAlign = "start";
    }

    const scopeBox = boxOf(els.scope, origin);
    panelCtx.drawImage(els.scope, scopeBox.x, scopeBox.y, scopeBox.w, scopeBox.h);

    const vu = document.querySelector(".vu");
    if (vu && !vu.hidden) {
      const vuBox = boxOf(els.vu, origin);
      panelCtx.drawImage(els.vu, vuBox.x, vuBox.y, vuBox.w, vuBox.h);
      const vuLabel = vu.querySelector("span");
      if (vuLabel) {
        const labelBox = boxOf(vuLabel, origin);
        panelCtx.fillStyle = paint.muted;
        panelCtx.font = "11px Courier New, monospace";
        panelCtx.textAlign = "center";
        panelCtx.textBaseline = "middle";
        panelCtx.fillText(vuLabel.textContent || "VU", labelBox.x + labelBox.w / 2, labelBox.y + labelBox.h / 2);
        panelCtx.textAlign = "start";
      }
    }

    if (state.footerMode === "knobs") {
      [els.facePlay, els.faceMute].forEach((btn) => {
        const b = boxOf(btn, origin);
        panelCtx.beginPath();
        if (isRoundKnob(state.theme)) {
          const cx = b.x + b.w / 2;
          const cy = b.y + b.h / 2;
          const radius = Math.min(b.w, b.h) / 2;
          const knob = panelCtx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.35, radius * 0.1, cx, cy, radius);
          if (state.theme === "fosforo") {
            knob.addColorStop(0, "#d7ffd0");
            knob.addColorStop(0.46, "#3d8a38");
            knob.addColorStop(1, "#102010");
          } else if (state.theme === "ambar") {
            knob.addColorStop(0, "#ffe0b0");
            knob.addColorStop(0.46, "#b86a1c");
            knob.addColorStop(1, "#3a1c08");
          } else if (state.theme === "px") {
            knob.addColorStop(0, "#f4f7fa");
            knob.addColorStop(0.42, "#9aa3ad");
            knob.addColorStop(1, "#4d555e");
          } else {
            knob.addColorStop(0, "#f0d7a8");
            knob.addColorStop(0.44, "#8a6230");
            knob.addColorStop(1, "#3a2414");
          }
          panelCtx.arc(cx, cy, radius, 0, Math.PI * 2);
          panelCtx.fillStyle = knob;
          panelCtx.fill();
          panelCtx.fillStyle = state.theme === "fosforo" ? "#041004" : state.theme === "px" ? "#1a1d22" : "#1a120c";
        } else {
          const radius = state.theme === "minimal" ? 999 : state.theme === "walkie" ? 8 : state.theme === "vhf" ? 6 : state.theme === "base" ? 4 : 10;
          drawRoundRect(panelCtx, b.x, b.y, b.w, b.h, radius);
          if (state.theme === "base") {
            const metal = panelCtx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
            metal.addColorStop(0, "#c5ccd3");
            metal.addColorStop(0.48, "#7d868f");
            metal.addColorStop(1, "#4c545c");
            panelCtx.fillStyle = metal;
          } else {
            panelCtx.fillStyle = paint.btn;
          }
          panelCtx.fill();
          panelCtx.strokeStyle = paint.border;
          panelCtx.stroke();
          panelCtx.fillStyle = state.theme === "base" ? "#12161a" : paint.btnInk;
        }
        panelCtx.font = "700 11px sans-serif";
        panelCtx.textAlign = "center";
        panelCtx.textBaseline = "middle";
        panelCtx.fillText(btn.textContent, b.x + b.w / 2, b.y + b.h / 2);
      });
      panelCtx.textAlign = "start";
    } else if (!els.readout.hidden) {
      const rb = boxOf(els.readout, origin);
      panelCtx.fillStyle = paint.muted;
      panelCtx.font = "12px Courier New, monospace";
      panelCtx.textAlign = "right";
      panelCtx.textBaseline = "middle";
      panelCtx.fillText(els.readout.textContent, rb.x + rb.w, rb.y + rb.h / 2);
      panelCtx.textAlign = "start";
    }
    panelCtx.textBaseline = "alphabetic";
  }

  async function startRecording() {
    setError("");
    if (!recordingSupported()) {
      setError("Este navegador não grava vídeo com áudio. Tente um Chrome, Edge ou Firefox atualizado.");
      return;
    }
    try {
      if (state.source === "none") await startDemo();
      else await ensureAudio();
    } catch (err) {
      setError(err && err.message ? err.message : "Não foi possível iniciar o áudio para gravar.");
      return;
    }
    if (!recordDest) {
      setError("Não foi possível ligar o áudio à gravação.");
      return;
    }
    readControls();
    if (state.recordMode === "painel") drawPanel();
    const canvas = state.recordMode === "painel" ? panelCanvas : els.scope;
    let videoStream;
    try {
      videoStream = canvas.captureStream(30);
    } catch (_) {
      setError("Este navegador não consegue capturar o visor em vídeo.");
      return;
    }
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const mixed = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...recordDest.stream.getAudioTracks(),
    ]);
    recordMime = pickRecordMime();
    recordChunks = [];
    try {
      recorder = recordMime ? new MediaRecorder(mixed, { mimeType: recordMime }) : new MediaRecorder(mixed);
    } catch (_) {
      setError("Este navegador não conseguiu iniciar a gravação de vídeo.");
      recorder = null;
      return;
    }
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size) recordChunks.push(ev.data);
    };
    recorder.onstop = () => {
      const type = (recorder && recorder.mimeType) || recordMime || "video/webm";
      const blob = new Blob(recordChunks, { type });
      videoStream.getTracks().forEach((track) => track.stop());
      recorder = null;
      stopRecordUi();
      if (!blob.size) {
        setError("A gravação ficou vazia. Tente de novo com o áudio tocando.");
        return;
      }
      const ext = type.indexOf("mp4") >= 0 ? "mp4" : "webm";
      const link = document.createElement("a");
      link.download = "visuaudi-gravacao." + ext;
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
      setStatus("Vídeo gravado e baixado.");
    };
    recorder.start(250);
    recordStartedAt = Date.now();
    els.btnRecord.textContent = "Parar gravação";
    els.btnRecord.setAttribute("aria-pressed", "true");
    els.recordMode.disabled = true;
    els.recIndicator.hidden = false;
    els.recTime.textContent = "00:00";
    recordTimer = window.setInterval(() => {
      els.recTime.textContent = formatRecordTime(Date.now() - recordStartedAt);
    }, 250);
    setStatus(state.recordMode === "painel" ? "Gravando o painel inteiro com áudio." : "Gravando o visor com áudio.");
  }

  function stopRecordUi() {
    if (recordTimer) {
      clearInterval(recordTimer);
      recordTimer = 0;
    }
    els.btnRecord.textContent = "Gravar vídeo";
    els.btnRecord.setAttribute("aria-pressed", "false");
    els.recordMode.disabled = false;
    els.recIndicator.hidden = true;
  }

  function stopRecording() {
    if (recorder && recorder.state !== "inactive") recorder.stop();
    else stopRecordUi();
  }

  function toggleRecording() {
    if (recorder && recorder.state === "recording") stopRecording();
    else startRecording().catch(showStartError);
  }

  function exportPng() {
    const link = document.createElement("a");
    link.download = "visuaudi-quadro.png";
    link.href = els.scope.toDataURL("image/png");
    link.click();
    setStatus("Quadro exportado em PNG.");
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot()));
      setStatus("Ajustes salvos neste navegador.");
    } catch (_) {
      setError("Não foi possível salvar os ajustes neste navegador.");
    }
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setError("Ainda não há ajustes salvos.");
        return;
      }
      restore(JSON.parse(raw));
      setError("");
      setStatus("Ajustes carregados.");
    } catch (_) {
      setError("Não foi possível carregar os ajustes salvos.");
    }
  }

  function bind() {
    els.btnDemo.addEventListener("click", () => startDemo().catch(showStartError));
    els.btnMic.addEventListener("click", () => startMic().catch(showStartError));
    els.fileInput.addEventListener("change", () => {
      const file = els.fileInput.files && els.fileInput.files[0];
      if (file) startFile(file).catch(showStartError);
    });
    els.btnPlay.addEventListener("click", togglePlay);
    els.btnMute.addEventListener("click", toggleMute);
    els.facePlay.addEventListener("click", faceTogglePlay);
    els.faceMute.addEventListener("click", toggleMute);
    els.btnRecord.addEventListener("click", toggleRecording);
    document.querySelectorAll(".theme-chip").forEach((btn) => {
      btn.addEventListener("click", () => applyTheme(btn.dataset.theme, false));
    });
    ["lineColor", "bgColor", "glow", "thickness", "gain", "window", "persist", "style", "grid", "spectrum", "trigger", "footerMode", "recordMode"].forEach((id) => {
      els[id].addEventListener("input", readControls);
      els[id].addEventListener("change", readControls);
    });
    els.btnExport.addEventListener("click", exportPng);
    els.btnSave.addEventListener("click", saveSettings);
    els.btnLoad.addEventListener("click", loadSettings);
    els.btnReset.addEventListener("click", () => {
      state.footerMode = "text";
      state.recordMode = "visor";
      applyTheme(state.theme, false);
    });
    window.addEventListener("resize", () => {});
  }

  function showStartError(err) {
    setError(err && err.message ? err.message : "Não foi possível iniciar o áudio.");
  }

  function boot() {
    bind();
    applyTheme("radio", false);
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) restore(JSON.parse(raw));
    } catch (_) {}
    drawFrame();
    startDemo().catch(() => {
      setStatus("Toque em Demonstração para iniciar o áudio neste navegador.");
    });
  }

  boot();
})();
