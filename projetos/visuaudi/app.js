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
    ...cloneTheme("radio"),
  };

  let audioCtx = null;
  let analyser = null;
  let masterGain = null;
  let monitorGain = null;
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
    const vintage = id === "radio" || id === "fosforo" || id === "ambar";
    const dial = document.querySelector(".dial-row");
    const vu = document.querySelector(".vu");
    const band = document.querySelector(".band");
    if (dial) dial.hidden = !vintage;
    if (vu) vu.hidden = !vintage;
    if (band) {
      band.textContent = id === "fosforo" ? "CRT · 10×8" : vintage ? "AM · 540–1600" : "";
    }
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
  }

  function applyTheme(id, keepTweaks) {
    if (!THEMES[id]) return;
    state.theme = id;
    applyThemeChrome(id);
    if (!keepTweaks) Object.assign(state, cloneTheme(id));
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
    const cols = 10;
    const rows = 8;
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
    };
    vuCtx.fillStyle = vuFace[state.theme] || "#1a140c";
    vuCtx.beginPath();
    vuCtx.moveTo(8, h - 8);
    vuCtx.arc(w / 2, h - 8, w * 0.46, Math.PI, 0);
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
    vuCtx.lineTo(cx + Math.cos(ang) * w * 0.4, cy + Math.sin(ang) * w * 0.4);
    vuCtx.stroke();

    vuCtx.fillStyle = hexToRgba(state.lineColor, 0.85);
    vuCtx.font = "11px Courier New, monospace";
    vuCtx.fillText("-20", 14, h - 18);
    vuCtx.fillText("0", w / 2 - 6, 18);
    vuCtx.fillText("+3", w - 28, h - 18);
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

    drawVu(rms);
    const db = (20 * Math.log10(rms + 1e-6)).toFixed(1);
    els.readout.textContent = `fonte: ${state.sourceLabel} · ${db} dB · ${state.windowMs} ms`;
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
    document.querySelectorAll(".theme-chip").forEach((btn) => {
      btn.addEventListener("click", () => applyTheme(btn.dataset.theme, false));
    });
    ["lineColor", "bgColor", "glow", "thickness", "gain", "window", "persist", "style", "grid", "spectrum", "trigger"].forEach((id) => {
      els[id].addEventListener("input", readControls);
      els[id].addEventListener("change", readControls);
    });
    els.btnExport.addEventListener("click", exportPng);
    els.btnSave.addEventListener("click", saveSettings);
    els.btnLoad.addEventListener("click", loadSettings);
    els.btnReset.addEventListener("click", () => applyTheme(state.theme, false));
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
