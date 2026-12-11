export function buildOfflineAppHtml(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<title>声准校准 · 离线版</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: #0B0E14;
    color: #F1F5F9;
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    padding-bottom: 88px;
  }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-variant-numeric: tabular-nums; }
  header {
    position: sticky; top: 0; z-index: 20;
    background: rgba(11, 14, 20, 0.94);
    border-bottom: 1px solid #242D40;
    padding: 12px 16px;
    display: flex; align-items: center; justify-content: space-between;
  }
  header .brand { font-size: 16px; font-weight: 700; }
  header .meta { font-size: 12px; color: #94A3B8; }
  main { max-width: 920px; margin: 0 auto; padding: 16px; display: grid; gap: 16px; }
  .card {
    background: #121722;
    border: 1px solid #242D40;
    border-radius: 16px;
    padding: 16px;
  }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .label { font-size: 12px; color: #94A3B8; font-weight: 600; }
  .big { font-size: 32px; font-weight: 700; margin-top: 4px; }
  .unit { font-size: 13px; color: #94A3B8; margin-left: 6px; }
  .stepper { display: flex; align-items: center; gap: 6px; }
  button {
    font-family: inherit;
    cursor: pointer;
    border: 1px solid #2A364F;
    background: #0B0E14;
    color: #E2E8F0;
    border-radius: 10px;
    min-height: 44px;
    padding: 0 12px;
    font-size: 13px;
    font-weight: 500;
  }
  button.active {
    background: #06B6D4;
    border-color: #06B6D4;
    color: #020617;
    font-weight: 700;
  }
  button.amber {
    background: #F59E0B;
    border-color: #F59E0B;
    color: #020617;
    font-weight: 700;
  }
  input[type="number"] {
    width: 84px;
    min-height: 44px;
    border-radius: 10px;
    border: 1px solid #2A364F;
    background: #0B0E14;
    color: #F1F5F9;
    text-align: center;
    font-size: 14px;
    font-weight: 600;
  }
  input[type="range"] {
    width: 100%;
    height: 36px;
    accent-color: #06B6D4;
    margin: 8px 0 4px;
  }
  .grid5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-top: 8px; }
  .grid5 button { padding: 0 4px; font-size: 12px; white-space: nowrap; }
  .grid6 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 8px; }
  .grid4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 6px; }
  .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 6px; }
  button.switch-on {
    border-color: rgba(6, 182, 212, 0.5);
    background: rgba(6, 182, 212, 0.15);
    color: #67E8F9;
  }
  @media (min-width: 640px) {
    .grid6 { grid-template-columns: repeat(6, 1fr); }
  }
  canvas {
    width: 100%;
    height: 200px;
    display: block;
    background: #0B0E14;
    border: 1px solid #1E293B;
    border-radius: 12px;
    margin-top: 10px;
  }
  .progress { height: 6px; background: #0B0E14; border-radius: 99px; overflow: hidden; margin-top: 12px; }
  .progress-bar { height: 100%; width: 0%; background: #06B6D4; transition: width 75ms linear; }
  .warn { color: #FBBF24; font-size: 12px; margin-top: 8px; display: none; }
  .sticky-bar {
    position: fixed; bottom: 0; left: 0; right: 0; z-index: 30;
    background: rgba(11, 14, 20, 0.96);
    border-top: 1px solid #242D40;
    padding: 10px 16px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
  }
  .primary-btn {
    min-height: 48px;
    padding: 0 24px;
    border: none;
    border-radius: 12px;
    background: #06B6D4;
    color: #020617;
    font-size: 15px;
    font-weight: 700;
  }
  .primary-btn.stop {
    background: #F43F5E;
    color: #FFFFFF;
  }
  .sub-meta { font-size: 12px; color: #94A3B8; margin-top: 6px; }
</style>
</head>
<body>
<header>
  <span class="brand">声准校准 · 离线单文件版</span>
  <span class="meta mono" id="srLabel">48000 Hz · 无需联网</span>
</header>

<main>
  <section class="card">
    <div class="row">
      <div>
        <div class="label" id="statusText">待机就绪 · 点击开始发声</div>
        <div class="big mono" id="timerDisplay">00:05.0</div>
      </div>
      <div class="stepper">
        <button type="button" id="exportWavBtn">导出 WAV</button>
      </div>
    </div>
    <div class="progress"><div class="progress-bar" id="progressBar"></div></div>
    <canvas id="scopeCanvas"></canvas>
  </section>

  <section class="card">
    <div class="row">
      <div>
        <div class="label">输出频率 (1000 – 2000 Hz)</div>
        <div class="big mono"><span id="freqVal">1000</span><span class="unit">Hz</span></div>
      </div>
      <div class="stepper">
        <button type="button" id="freqMinus10">-10</button>
        <input type="number" class="mono" id="freqInput" min="1000" max="2000" step="1" value="1000" aria-label="频率 Hz" />
        <button type="button" id="freqPlus10">+10</button>
      </div>
    </div>
    <input type="range" id="freqSlider" min="1000" max="2000" step="1" value="1000" aria-label="频率滑动调节" />
    <div class="grid5" id="freqQuick"></div>
    <div class="row" style="margin-top:8px;">
      <span class="label">1 Hz 微调</span>
      <div class="stepper">
        <button type="button" id="freqMinus1">-1 Hz</button>
        <button type="button" id="freqPlus1">+1 Hz</button>
      </div>
    </div>
  </section>

  <section class="card">
    <div class="row">
      <div>
        <div class="label">输出电平 (-60.0 – 0.0 dBFS)</div>
        <div class="big mono"><span id="dbVal">-20.0</span><span class="unit">dBFS</span></div>
      </div>
      <div class="stepper">
        <button type="button" id="dbMinus1">-1 dB</button>
        <input type="number" class="mono" id="dbInput" min="-60" max="0" step="0.5" value="-20.0" aria-label="电平 dBFS" />
        <button type="button" id="dbPlus1">+1 dB</button>
      </div>
    </div>
    <input type="range" id="dbSlider" min="-60" max="0" step="0.5" value="-20" aria-label="电平滑动调节" />
    <div class="sub-meta mono" id="ampMeta">振幅 0.1000 · RMS 0.0707</div>
    <div class="grid6" id="dbQuick"></div>
    <div class="warn" id="highDbWarn">高电平警告：接近 0 dBFS 满幅输出，请注意保护听力与测试设备。</div>
  </section>

  <section class="card">
    <div class="row">
      <span class="label">发声时长模式</span>
      <div class="stepper">
        <button type="button" id="modeTimed" class="active">定时输出</button>
        <button type="button" id="modeCont">连续输出</button>
      </div>
    </div>
    <div id="timedBox" style="margin-top:10px;">
      <div class="row">
        <div class="big mono"><span id="durVal">5.0</span><span class="unit">秒 (s)</span></div>
        <div class="stepper">
          <button type="button" id="durMinus1">-1 s</button>
          <input type="number" class="mono" id="durInput" min="0.5" max="300" step="0.5" value="5.0" aria-label="发声时长秒" />
          <button type="button" id="durPlus1">+1 s</button>
        </div>
      </div>
      <input type="range" id="durSlider" min="0.5" max="120" step="0.5" value="5" aria-label="发声时长滑动调节" />
      <div class="grid6" id="durQuick"></div>
    </div>

    <div style="margin-top:14px; border-top:1px solid #1E293B; padding-top:12px;">
      <div class="label">声道路由</div>
      <div class="grid3">
        <button type="button" data-ch="stereo" class="active">L+R 立体声</button>
        <button type="button" data-ch="left">左声道 L</button>
        <button type="button" data-ch="right">右声道 R</button>
      </div>
    </div>
  </section>

  <section class="card" aria-label="启动音量自动校准设置">
    <div class="row">
      <div>
        <div class="label" style="color:#CBD5E1;">每次启动自动校准音量 / 电平</div>
        <div class="sub-meta">保证每次打开程序都从固定、一致的音量基准开始测试</div>
      </div>
      <button type="button" id="autoStartupBtn" role="switch" aria-checked="true" class="switch-on">已开启启动归位</button>
    </div>
    <div id="startupConfigBox" style="margin-top:12px; border-top:1px solid #1E293B; padding-top:12px;">
      <div class="row">
        <span class="label">启动固定数字电平 (dBFS)</span>
        <span class="mono" style="font-size:13px;font-weight:700;color:#67E8F9;" id="startupDbVal">-20.0 dBFS</span>
      </div>
      <div class="grid5" id="startupDbQuick"></div>

      <div style="margin-top:12px; border-top:1px solid #1E293B; padding-top:12px;">
        <div class="row">
          <label for="startupVolSlider" class="label">手机硬件媒体音量目标 (原生安卓 APK)</label>
          <span class="mono" style="font-size:13px;font-weight:700;" id="startupVolVal">80% (约 12 / 15 档)</span>
        </div>
        <input type="range" id="startupVolSlider" min="0" max="100" step="5" value="80" />
        <div class="grid4" id="startupVolQuick"></div>
        <div class="sub-meta" id="startupNote">
          注：浏览器沙盒限制网页直接更改系统硬件音量；离线 HTML 版每次启动会自动将数字电平复位为 -20.0 dBFS，原生安卓 APK（/android）则会在每次打开时自动将手机系统媒体音量调至 80%。
        </div>
      </div>
    </div>
  </section>
</main>

<div class="sticky-bar">
  <div>
    <div class="mono" style="font-size:13px;font-weight:700;" id="barSummary">1000 Hz · -20.0 dBFS</div>
    <div class="mono" style="font-size:11px;color:#94A3B8;" id="barSub">定时 5.0 s · L+R</div>
  </div>
  <button type="button" class="primary-btn" id="playStopBtn">开始发声</button>
</div>

<script>
(function () {
  const STARTUP_KEY = "soundcal_offline_startup_v1";
  const LAST_KEY = "soundcal_offline_last_v1";

  const $ = (id) => document.getElementById(id);
  const clampFreq = (v) => Math.round(Math.min(2000, Math.max(1000, Number.isFinite(v) ? v : 1000)));
  const clampDb = (v) => Math.round(Math.min(0, Math.max(-60, Number.isFinite(v) ? v : -20)) * 10) / 10;
  const clampDur = (v) => Math.round(Math.min(300, Math.max(0.5, Number.isFinite(v) ? v : 5)) * 10) / 10;
  const clampVol = (v) => Math.round(Math.min(100, Math.max(0, Number.isFinite(v) ? v : 80)));
  const dbToLin = (db) => Math.pow(10, clampDb(db) / 20);
  const fmtTime = (sec) => {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const r = s - m * 60;
    return String(m).padStart(2, "0") + ":" + r.toFixed(1).padStart(4, "0");
  };

  let startup = { autoResetDbfsOnLaunch: true, startupDbfs: -20.0, targetPhoneVolumePct: 80 };
  try {
    const rawStartup = localStorage.getItem(STARTUP_KEY);
    if (rawStartup) {
      const p = JSON.parse(rawStartup);
      startup = {
        autoResetDbfsOnLaunch: p.autoResetDbfsOnLaunch !== false,
        startupDbfs: clampDb(Number(p.startupDbfs)),
        targetPhoneVolumePct: clampVol(Number(p.targetPhoneVolumePct)),
      };
    }
  } catch (e) {}

  let initial = { freq: 1000, dbfs: -20.0, dur: 5.0, mode: "timed", channel: "stereo" };
  try {
    const rawLast = localStorage.getItem(LAST_KEY);
    if (rawLast) {
      const p = JSON.parse(rawLast);
      initial = {
        freq: clampFreq(Number(p.freq)),
        dbfs: clampDb(Number(p.dbfs)),
        dur: clampDur(Number(p.dur)),
        mode: p.mode === "continuous" ? "continuous" : "timed",
        channel: p.channel === "left" || p.channel === "right" ? p.channel : "stereo",
      };
    }
  } catch (e) {}

  if (startup.autoResetDbfsOnLaunch) {
    initial.dbfs = startup.startupDbfs;
  }

  const state = {
    freq: initial.freq,
    dbfs: initial.dbfs,
    dur: initial.dur,
    mode: initial.mode,
    channel: initial.channel,
    fadeMs: 15,
    playing: false,
  };

  function persistAll() {
    try {
      localStorage.setItem(STARTUP_KEY, JSON.stringify(startup));
      localStorage.setItem(LAST_KEY, JSON.stringify({
        freq: state.freq,
        dbfs: state.dbfs,
        dur: state.dur,
        mode: state.mode,
        channel: state.channel,
      }));
    } catch (e) {}
  }

  let audioCtx = null;
  let activeNodes = null;
  let timerId = null;
  let rafId = 0;
  let wakeLock = null;

  function drawScope() {
    const canvas = $("scopeCanvas");
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(240, rect.width || 320);
    const h = Math.max(160, rect.height || 200);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = "#0B0E14";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#182030";
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const x = Math.round((w / 8) * i) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let j = 1; j < 4; j++) {
      const y = Math.round((h / 4) * j) + 0.5;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.strokeStyle = "#25324B";
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();

    const amp = dbToLin(state.dbfs);
    const halfH = h / 2 - 18;
    ctx.strokeStyle = state.dbfs > -3 ? "#F59E0B" : "#06B6D4";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const pts = 200;
    for (let i = 0; i < pts; i++) {
      const t = (i / (pts - 1)) * 0.002;
      const y = h / 2 - amp * Math.sin(2 * Math.PI * state.freq * t) * halfH;
      const x = (i / (pts - 1)) * w;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    if (state.playing) rafId = requestAnimationFrame(drawScope);
  }

  function renderUI() {
    $("freqVal").textContent = state.freq;
    $("freqInput").value = state.freq;
    $("freqSlider").value = state.freq;

    $("dbVal").textContent = state.dbfs.toFixed(1);
    $("dbInput").value = state.dbfs.toFixed(1);
    $("dbSlider").value = state.dbfs;
    const amp = dbToLin(state.dbfs);
    $("ampMeta").textContent = "振幅 " + amp.toFixed(4) + " · RMS " + (amp / Math.SQRT2).toFixed(4);
    $("highDbWarn").style.display = state.dbfs > -3 ? "block" : "none";

    $("durVal").textContent = state.dur.toFixed(1);
    $("durInput").value = state.dur.toFixed(1);
    $("durSlider").value = Math.min(120, state.dur);
    $("timedBox").style.display = state.mode === "timed" ? "block" : "none";
    $("modeTimed").className = state.mode === "timed" ? "active" : "";
    $("modeCont").className = state.mode === "continuous" ? "active" : "";

    const chName = state.channel === "left" ? "左声道 L" : state.channel === "right" ? "右声道 R" : "L+R";
    $("barSummary").textContent = state.freq + " Hz · " + state.dbfs.toFixed(1) + " dBFS";
    $("barSub").textContent = (state.mode === "continuous" ? "连续输出" : "定时 " + state.dur.toFixed(1) + " s") + " · " + chName;

    document.querySelectorAll("#freqQuick button").forEach((b) => {
      b.className = Number(b.dataset.f) === state.freq ? "active mono" : "mono";
    });
    document.querySelectorAll("#dbQuick button").forEach((b) => {
      const val = Number(b.dataset.db);
      const match = Math.abs(val - state.dbfs) < 0.05;
      b.className = match ? (val > -3 ? "amber mono" : "active mono") : "mono";
    });
    document.querySelectorAll("#durQuick button").forEach((b) => {
      b.className = Math.abs(Number(b.dataset.d) - state.dur) < 0.05 ? "active mono" : "mono";
    });
    document.querySelectorAll("[data-ch]").forEach((b) => {
      b.className = b.dataset.ch === state.channel ? "active" : "";
    });

    const autoBtn = $("autoStartupBtn");
    autoBtn.setAttribute("aria-checked", startup.autoResetDbfsOnLaunch ? "true" : "false");
    autoBtn.className = startup.autoResetDbfsOnLaunch ? "switch-on" : "";
    autoBtn.textContent = startup.autoResetDbfsOnLaunch ? "已开启启动归位" : "已关闭启动归位";
    $("startupConfigBox").style.display = startup.autoResetDbfsOnLaunch ? "block" : "none";
    $("startupDbVal").textContent = startup.startupDbfs.toFixed(1) + " dBFS";
    document.querySelectorAll("#startupDbQuick button").forEach((b) => {
      b.className = Math.abs(Number(b.dataset.sdb) - startup.startupDbfs) < 0.05 ? "active mono" : "mono";
    });
    const approxStep = Math.round((startup.targetPhoneVolumePct / 100) * 15);
    $("startupVolVal").textContent = startup.targetPhoneVolumePct + "% (约 " + approxStep + " / 15 档)";
    $("startupVolSlider").value = startup.targetPhoneVolumePct;
    document.querySelectorAll("#startupVolQuick button").forEach((b) => {
      b.className = Number(b.dataset.vol) === startup.targetPhoneVolumePct ? "active mono" : "mono";
    });
    $("startupNote").textContent =
      "注：浏览器沙盒限制网页直接更改系统硬件音量；离线 HTML 版每次启动会自动将数字电平复位为 " +
      startup.startupDbfs.toFixed(1) +
      " dBFS，原生安卓 APK（/android）则会在每次打开时自动将手机系统媒体音量调至 " +
      startup.targetPhoneVolumePct +
      "%。";

    if (!state.playing) {
      $("timerDisplay").textContent = state.mode === "continuous" ? "00:00.0" : fmtTime(state.dur);
      $("statusText").textContent = "待机就绪 · 点击开始发声";
      $("progressBar").style.width = "0%";
      $("playStopBtn").textContent = "开始发声";
      $("playStopBtn").className = "primary-btn";
    } else {
      $("statusText").textContent = "正在输出 " + state.freq + " Hz 正弦波";
      $("playStopBtn").textContent = "停止输出";
      $("playStopBtn").className = "primary-btn stop";
    }

    if (activeNodes) {
      const now = activeNodes.ctx.currentTime;
      activeNodes.osc.frequency.setTargetAtTime(state.freq, now, 0.012);
      activeNodes.env.gain.setTargetAtTime(dbToLin(state.dbfs), now, 0.015);
      activeNodes.lGain.gain.setTargetAtTime(state.channel === "right" ? 0 : 1, now, 0.012);
      activeNodes.rGain.gain.setTargetAtTime(state.channel === "left" ? 0 : 1, now, 0.012);
    }

    persistAll();
    drawScope();
  }

  function stopTone() {
    if (timerId) { clearInterval(timerId); timerId = null; }
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (activeNodes) {
      const { ctx, osc, env } = activeNodes;
      activeNodes = null;
      try {
        const now = ctx.currentTime;
        env.gain.cancelScheduledValues(now);
        env.gain.setValueAtTime(env.gain.value, now);
        env.gain.linearRampToValueAtTime(0, now + 0.015);
        osc.onended = null;
        osc.stop(now + 0.025);
      } catch (e) {}
    }
    if (wakeLock) { try { wakeLock.release(); } catch (e) {} wakeLock = null; }
    state.playing = false;
    renderUI();
  }

  async function startTone() {
    if (activeNodes) stopTone();
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!audioCtx || audioCtx.state === "closed") {
      audioCtx = new Ctx({ latencyHint: "playback" });
    }
    if (audioCtx.state === "suspended") await audioCtx.resume();
    $("srLabel").textContent = audioCtx.sampleRate + " Hz · 离线可用";

    const now = audioCtx.currentTime;
    const fadeSec = state.fadeMs / 1000;
    const amp = dbToLin(state.dbfs);

    const osc = audioCtx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(state.freq, now);

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(amp, now + Math.min(fadeSec, state.dur * 0.25));

    const lGain = audioCtx.createGain();
    const rGain = audioCtx.createGain();
    lGain.gain.setValueAtTime(state.channel === "right" ? 0 : 1, now);
    rGain.gain.setValueAtTime(state.channel === "left" ? 0 : 1, now);

    const merger = audioCtx.createChannelMerger(2);
    osc.connect(env);
    env.connect(lGain); env.connect(rGain);
    lGain.connect(merger, 0, 0); rGain.connect(merger, 0, 1);
    merger.connect(audioCtx.destination);

    let stopTime = null;
    if (state.mode === "timed") {
      stopTime = now + state.dur;
      env.gain.setValueAtTime(amp, Math.max(now + fadeSec, stopTime - fadeSec));
      env.gain.linearRampToValueAtTime(0, stopTime);
    }

    const run = { ctx: audioCtx, osc, env, lGain, rGain, startTime: now, stopTime };
    activeNodes = run;
    osc.onended = () => { if (activeNodes === run) stopTone(); };
    osc.start(now);
    if (stopTime !== null) osc.stop(stopTime + 0.02);

    try { if (navigator.wakeLock) wakeLock = await navigator.wakeLock.request("screen"); } catch (e) {}

    state.playing = true;
    renderUI();
    timerId = setInterval(() => {
      if (!activeNodes) return;
      const elapsed = Math.max(0, activeNodes.ctx.currentTime - activeNodes.startTime);
      if (activeNodes.stopTime !== null) {
        const rem = Math.max(0, activeNodes.stopTime - activeNodes.ctx.currentTime);
        $("timerDisplay").textContent = fmtTime(rem);
        $("progressBar").style.width = Math.min(100, (elapsed / state.dur) * 100) + "%";
      } else {
        $("timerDisplay").textContent = fmtTime(elapsed);
      }
    }, 50);
  }

  function exportWav() {
    const sr = audioCtx ? audioCtx.sampleRate : 48000;
    const dur = state.mode === "continuous" ? 10 : state.dur;
    const frames = Math.round(sr * dur);
    const fadeFrames = Math.min(Math.floor(frames / 2), Math.round(0.015 * sr));
    const dataLen = frames * 4;
    const buf = new ArrayBuffer(44 + dataLen);
    const view = new DataView(buf);
    const str = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
    str(0, "RIFF"); view.setUint32(4, 36 + dataLen, true); str(8, "WAVE");
    str(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, 2, true); view.setUint32(24, sr, true); view.setUint32(28, sr * 4, true);
    view.setUint16(32, 4, true); view.setUint16(34, 16, true);
    str(36, "data"); view.setUint32(40, dataLen, true);
    const amp = dbToLin(state.dbfs);
    const lM = state.channel === "right" ? 0 : 1;
    const rM = state.channel === "left" ? 0 : 1;
    const k = (2 * Math.PI * state.freq) / sr;
    let off = 44;
    for (let i = 0; i < frames; i++) {
      let env = 1;
      if (i < fadeFrames) env = i / fadeFrames;
      else if (i >= frames - fadeFrames) env = (frames - 1 - i) / fadeFrames;
      const s = Math.max(-1, Math.min(1, amp * env * Math.sin(k * i)));
      view.setInt16(off, Math.round(s * lM * 32767), true);
      view.setInt16(off + 2, Math.round(s * rM * 32767), true);
      off += 4;
    }
    const blob = new Blob([buf], { type: "audio/wav" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "sine_" + state.freq + "Hz_" + state.dbfs.toFixed(1) + "dBFS_" + dur.toFixed(1) + "s.wav";
    a.click();
  }

  [1000, 1250, 1500, 1750, 2000].forEach((f) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.f = f; b.textContent = f + " Hz";
    b.onclick = () => { state.freq = f; renderUI(); };
    $("freqQuick").appendChild(b);
  });
  [-40, -20, -12, -6, -3, 0].forEach((db) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.db = db; b.textContent = db === 0 ? "0 dBFS" : db + " dB";
    b.onclick = () => { state.dbfs = db; renderUI(); };
    $("dbQuick").appendChild(b);
  });
  [1, 3, 5, 10, 30, 60].forEach((d) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.d = d; b.textContent = d + " s";
    b.onclick = () => { state.dur = d; renderUI(); };
    $("durQuick").appendChild(b);
  });
  [-40, -20, -12, -6, 0].forEach((sdb) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.sdb = sdb; b.textContent = sdb === 0 ? "0 dB" : String(sdb);
    b.onclick = () => { startup.startupDbfs = sdb; renderUI(); };
    $("startupDbQuick").appendChild(b);
  });
  [50, 75, 80, 100].forEach((vol) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.vol = vol; b.textContent = vol + "%";
    b.onclick = () => { startup.targetPhoneVolumePct = vol; renderUI(); };
    $("startupVolQuick").appendChild(b);
  });
  $("autoStartupBtn").onclick = () => { startup.autoResetDbfsOnLaunch = !startup.autoResetDbfsOnLaunch; renderUI(); };
  $("startupVolSlider").oninput = (e) => { startup.targetPhoneVolumePct = clampVol(Number(e.target.value)); renderUI(); };

  $("freqMinus10").onclick = () => { state.freq = clampFreq(state.freq - 10); renderUI(); };
  $("freqPlus10").onclick = () => { state.freq = clampFreq(state.freq + 10); renderUI(); };
  $("freqMinus1").onclick = () => { state.freq = clampFreq(state.freq - 1); renderUI(); };
  $("freqPlus1").onclick = () => { state.freq = clampFreq(state.freq + 1); renderUI(); };
  $("freqSlider").oninput = (e) => { state.freq = clampFreq(Number(e.target.value)); renderUI(); };
  $("freqInput").onchange = (e) => { state.freq = clampFreq(Number(e.target.value)); renderUI(); };

  $("dbMinus1").onclick = () => { state.dbfs = clampDb(state.dbfs - 1); renderUI(); };
  $("dbPlus1").onclick = () => { state.dbfs = clampDb(state.dbfs + 1); renderUI(); };
  $("dbSlider").oninput = (e) => { state.dbfs = clampDb(Number(e.target.value)); renderUI(); };
  $("dbInput").onchange = (e) => { state.dbfs = clampDb(Number(e.target.value)); renderUI(); };

  $("durMinus1").onclick = () => { state.dur = clampDur(state.dur - 1); renderUI(); };
  $("durPlus1").onclick = () => { state.dur = clampDur(state.dur + 1); renderUI(); };
  $("durSlider").oninput = (e) => { state.dur = clampDur(Number(e.target.value)); renderUI(); };
  $("durInput").onchange = (e) => { state.dur = clampDur(Number(e.target.value)); renderUI(); };

  $("modeTimed").onclick = () => { state.mode = "timed"; renderUI(); };
  $("modeCont").onclick = () => { state.mode = "continuous"; renderUI(); };
  document.querySelectorAll("[data-ch]").forEach((b) => {
    b.onclick = () => { state.channel = b.dataset.ch; renderUI(); };
  });

  $("playStopBtn").onclick = () => { if (state.playing) stopTone(); else startTone(); };
  $("exportWavBtn").onclick = exportWav;
  window.addEventListener("resize", drawScope);
  renderUI();
})();
</script>
</body>
</html>
`;
}
