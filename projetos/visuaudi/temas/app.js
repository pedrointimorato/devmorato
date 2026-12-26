(() => {
  "use strict";

  const RING = 48000;
  const RADIOS = {
    catedral: {
      mode: "spectrum",
      colors: ["#ffb347", "#ffe0a3", "#ff7a3c"],
      background: "#1a1008",
      glow: 16,
    },
    baquelite: {
      mode: "wave",
      colors: ["#5a3218", "#7c2c22", "#3d4a28"],
      background: "#efe0b8",
      glow: 0,
    },
    transistor: {
      mode: "spectrum",
      colors: ["#d7f58a", "#f0e27a", "#9be07a"],
      background: "#10160e",
      glow: 10,
    },
    digital: {
      mode: "spectrum",
      colors: ["#00f0ff", "#ff2bd6", "#f4e9ff"],
      background: "#070814",
      glow: 18,
    },
    ht380: {
      mode: "wave",
      colors: ["#1c2414", "#243018", "#3a2a10"],
      background: "#9aa484",
      glow: 0,
      lcd: true,
    },
    px497: {
      mode: "spectrum",
      colors: ["#39ff6a", "#b6ff4a", "#7dffc8"],
      background: "#031208",
      glow: 16,
    },
    basek3: {
      mode: "spectrum",
      colors: ["#3a1804", "#5a2208", "#1a0c04"],
      background: "#e3942a",
      glow: 0,
      lcd: true,
    },
  };

  const CB_MHZ = [
    26.965, 26.975, 26.985, 27.005, 27.015, 27.025, 27.035, 27.055, 27.065, 27.075,
    27.085, 27.105, 27.115, 27.125, 27.135, 27.155, 27.165, 27.175, 27.185, 27.205,
    27.215, 27.225, 27.255, 27.235, 27.245, 27.265, 27.275, 27.285, 27.295, 27.305,
    27.315, 27.325, 27.335, 27.345, 27.355, 27.365, 27.375, 27.385, 27.395, 27.405,
  ];

  const els = {
    status: document.getElementById("status"),
    error: document.getElementById("error"),
    btnDemo: document.getElementById("btn-demo"),
    btnMic: document.getElementById("btn-mic"),
    fileInput: document.getElementById("file-input"),
    btnPlay: document.getElementById("btn-play"),
    btnMute: document.getElementById("btn-mute"),
  };

  const radios = [...document.querySelectorAll(".radio")].map((root) => {
    const id = root.dataset.radio;
    const preset = RADIOS[id];
    if (!preset) return null;
    return {
      id,
      root,
      canvas: root.querySelector("canvas"),
      ctx: root.querySelector("canvas").getContext("2d"),
      needle: root.querySelector(".needle"),
      meterNeedle: root.querySelector(".smeter-needle"),
      smeterBar: root.querySelector(".k3-smeter i"),
      tuneBtn: root.querySelector(".tune"),
      readout: root.querySelector(".readout"),
      freqLabel: root.querySelector(".px-freq"),
      powerBtn: root.querySelector(".knob.power"),
      modeBtn: root.querySelector(".knob.mode"),
      toneBtn: root.querySelector(".knob.tone"),
      on: true,
      mode: preset.mode,
      colorIndex: 0,
      colors: preset.colors,
      background: preset.background,
      glow: preset.glow,
      lcd: !!preset.lcd,
      tune: id === "ht380" ? 4 : id === "px497" ? 19 : id === "basek3" ? 14073.44 : 0,
    };
  }).filter((radio) => radio && radio.canvas && radio.powerBtn && radio.modeBtn && radio.toneBtn);

  const state = {
    source: "none",
    sourceLabel: "—",
    muted: false,
    playing: false,
  };

  let audioCtx = null;
  let analyser = null;
  let masterGain = null;
  let monitorGain = null;
  let workletReady = false;
  let micStream = null;
  let currentSource = null;
  let demoBuffer = null;
  let fileBuffer = null;
  let fileName = "";
  let raf = 0;

  const ring = new Float32Array(RING);
  let ringWrite = 0;
  let ringFilled = 0;
  const timeScratch = new Float32Array(2048);
  const freqScratch = new Uint8Array(1024);
  const waveBuf = new Float32Array(2048);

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
      analyser.smoothingTimeConstant = 0.62;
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
      const captureNode = new AudioWorkletNode(audioCtx, "visuaudi-capture");
      captureNode.port.onmessage = (ev) => pushSamples(ev.data);
      const silent = audioCtx.createGain();
      silent.gain.value = 0;
      masterGain.connect(captureNode);
      captureNode.connect(silent);
      silent.connect(audioCtx.destination);
      workletReady = true;
    } catch (_) {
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

  function setPressed(which) {
    els.btnDemo.setAttribute("aria-pressed", which === "demo" ? "true" : "false");
    els.btnMic.setAttribute("aria-pressed", which === "mic" ? "true" : "false");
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
    setStatus("Sinal de demonstração: o mesmo áudio alimenta todos os rádios.");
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
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      });
      connectSource(audioCtx.createMediaStreamSource(micStream));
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
      try { await startDemo(); } catch (_) {}
      setError(
        denied
          ? "Permissão do microfone negada. Você ainda pode usar a demonstração ou enviar um arquivo."
          : "Não foi possível abrir o microfone. Tente a demonstração ou um arquivo de áudio."
      );
      setStatus("Microfone indisponível. A demonstração continua nos rádios.");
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

  function togglePlay() {
    if (state.source !== "file" && state.source !== "demo") return;
    if (state.playing) {
      stopCurrent();
      els.btnPlay.textContent = "Tocar";
      setStatus("Áudio pausado.");
    } else if (state.source === "demo" && demoBuffer) {
      startBuffer(demoBuffer, true);
      setStatus("Sinal de demonstração: o mesmo áudio alimenta todos os rádios.");
    } else if (state.source === "file" && fileBuffer) {
      startBuffer(fileBuffer, false);
      setStatus("Tocando arquivo: " + fileName);
    }
  }

  function toggleMute() {
    state.muted = !state.muted;
    if (monitorGain) monitorGain.gain.value = state.muted || state.source === "mic" ? 0 : 0.9;
    els.btnMute.textContent = state.muted ? "Ouvir" : "Silenciar";
  }

  function resizeCanvas(radio) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = radio.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (radio.canvas.width !== w || radio.canvas.height !== h) {
      radio.canvas.width = w;
      radio.canvas.height = h;
    }
    radio.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w: rect.width, h: rect.height };
  }

  function hexToRgba(hex, a) {
    const h = hex.replace("#", "");
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const n = parseInt(full, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function fillWave(count) {
    const n = Math.min(count, Math.max(1, ringFilled));
    for (let i = 0; i < n; i++) waveBuf[i] = sampleAt(n - 1 - i) * 1.45;
    for (let i = n; i < count; i++) waveBuf[i] = 0;
  }

  function drawRadio(radio, rms) {
    const { w, h } = resizeCanvas(radio);
    const ctx = radio.ctx;
    const color = radio.colors[radio.colorIndex];
    ctx.fillStyle = radio.on ? radio.background : "#050505";
    ctx.fillRect(0, 0, w, h);
    if (!radio.on) return;

    if (radio.lcd) {
      ctx.fillStyle = hexToRgba(radio.id === "ht380" ? "#1c2414" : "#5a2a08", 0.08);
      for (let y = 2; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    }

    if (radio.mode === "spectrum" && analyser) {
      analyser.getByteFrequencyData(freqScratch);
      const bars = radio.id === "transistor" || radio.id === "ht380" ? 28 : radio.id === "basek3" ? 48 : 42;
      const bw = w / bars;
      ctx.shadowColor = color;
      ctx.shadowBlur = radio.glow;
      for (let i = 0; i < bars; i++) {
        const v = freqScratch[Math.floor((i / bars) * 180)] / 255;
        const bh = Math.max(2, v * (h - 10));
        ctx.fillStyle = hexToRgba(color, 0.35 + v * 0.65);
        ctx.fillRect(i * bw + 1, h - bh - 4, Math.max(1, bw - 2), bh);
      }
      ctx.shadowBlur = 0;
    } else {
      const count = 720;
      fillWave(count);
      const mid = h / 2;
      const amp = h * 0.38;
      ctx.strokeStyle = color;
      ctx.lineWidth = radio.id === "baquelite" || radio.lcd ? 1.8 : 2.2;
      ctx.shadowColor = color;
      ctx.shadowBlur = radio.glow;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const x = (i / (count - 1)) * w;
        const y = mid - Math.tanh(waveBuf[i]) * amp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    if (radio.needle) {
      const t = Math.max(0.08, Math.min(0.92, rms * 3.2));
      if (radio.id === "baquelite") {
        radio.needle.style.transform = `rotate(${-70 + t * 140}deg)`;
        radio.needle.style.left = "50%";
      } else {
        radio.needle.style.left = `${8 + t * 84}%`;
        radio.needle.style.transform = "none";
      }
    }

    const level = radio.on ? Math.max(0.06, Math.min(0.94, rms * 3.4)) : 0.06;
    if (radio.meterNeedle) {
      radio.meterNeedle.style.transform = `rotate(${-58 + level * 116}deg)`;
    }
    if (radio.smeterBar) {
      radio.smeterBar.style.width = `${Math.round(level * 100)}%`;
    }
  }

  function formatK3(khz) {
    const mhz = khz / 1000;
    const whole = Math.floor(mhz);
    const frac = Math.round((mhz - whole) * 100000);
    const digits = String(frac).padStart(5, "0");
    return `${whole}.${digits.slice(0, 3)}.${digits.slice(3)} USB`;
  }

  function syncTune(radio) {
    if (radio.id === "ht380" && radio.readout) {
      const ch = String(radio.tune).padStart(2, "0");
      radio.readout.textContent = `CH ${ch} · UHF`;
    } else if (radio.id === "px497") {
      const ch = Math.max(1, Math.min(40, radio.tune));
      if (radio.readout) radio.readout.textContent = String(ch).padStart(2, "0");
      if (radio.freqLabel) radio.freqLabel.textContent = `${CB_MHZ[ch - 1].toFixed(3)} MHz`;
    } else if (radio.id === "basek3" && radio.readout) {
      radio.readout.textContent = formatK3(radio.tune);
    }
    if (radio.tuneBtn) {
      radio.tuneBtn.style.setProperty("--turn", `${(radio.tune * 18) % 360}deg`);
    }
  }

  function stepTune(radio, dir) {
    if (radio.id === "ht380") {
      radio.tune = ((radio.tune - 1 + dir + 16) % 16) + 1;
    } else if (radio.id === "px497") {
      radio.tune = ((radio.tune - 1 + dir + 40) % 40) + 1;
    } else if (radio.id === "basek3") {
      radio.tune = Math.max(14000, Math.min(14350, Math.round((radio.tune + dir * 0.1) * 100) / 100));
    }
    syncTune(radio);
  }

  function drawFrame() {
    raf = requestAnimationFrame(drawFrame);
    if (!workletReady && analyser) {
      analyser.getFloatTimeDomainData(timeScratch);
      pushSamples(timeScratch.subarray(timeScratch.length - 512));
    }
    let rms = 0;
    const n = Math.min(1024, Math.max(1, ringFilled));
    for (let i = 0; i < n; i++) {
      const s = sampleAt(i);
      rms += s * s;
    }
    rms = Math.sqrt(rms / n);
    radios.forEach((radio) => drawRadio(radio, rms));
  }

  function syncModeButton(radio) {
    const spectrum = radio.mode === "spectrum";
    radio.modeBtn.setAttribute("aria-pressed", spectrum ? "true" : "false");
    radio.modeBtn.textContent = spectrum ? "Espectro" : "Onda";
  }

  function bindRadio(radio) {
    syncModeButton(radio);
    radio.powerBtn.addEventListener("click", () => {
      radio.on = !radio.on;
      radio.powerBtn.setAttribute("aria-pressed", radio.on ? "true" : "false");
      radio.powerBtn.textContent = radio.on ? "Liga" : "Desliga";
      radio.root.classList.toggle("is-off", !radio.on);
    });
    radio.modeBtn.addEventListener("click", () => {
      radio.mode = radio.mode === "spectrum" ? "wave" : "spectrum";
      syncModeButton(radio);
    });
    radio.toneBtn.addEventListener("click", () => {
      radio.colorIndex = (radio.colorIndex + 1) % radio.colors.length;
    });
    if (radio.tuneBtn) {
      syncTune(radio);
      radio.tuneBtn.addEventListener("click", () => stepTune(radio, 1));
      radio.tuneBtn.addEventListener("wheel", (ev) => {
        ev.preventDefault();
        stepTune(radio, ev.deltaY > 0 ? -1 : 1);
      }, { passive: false });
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
    radios.forEach(bindRadio);
  }

  function showStartError(err) {
    setError(err && err.message ? err.message : "Não foi possível iniciar o áudio.");
  }

  bind();
  drawFrame();
  startDemo().catch(() => {
    setStatus("Toque em Demonstração para iniciar o áudio neste navegador.");
  });
})();
