import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileCode2,
  Minus,
  Play,
  Plus,
  SlidersHorizontal,
  Smartphone,
  Square,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { OscilloscopeCanvas } from './components/OscilloscopeCanvas';
import { PresetPanel } from './components/PresetPanel';
import { PWAInstallModal } from './components/PWAInstallModal';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useSineCalibrationEngine } from './hooks/useSineCalibrationEngine';
import {
  applyStartupCalibration,
  BUILTIN_PRESETS,
  CalibrationConfig,
  CalibrationPreset,
  ChannelMode,
  clampDbfs,
  clampDurationSec,
  clampFrequency,
  clampVolumePercent,
  dbfsToLinear,
  dbfsToRmsRatio,
  DEFAULT_CONFIG,
  DEFAULT_STARTUP_SETTINGS,
  DurationMode,
  estimateSpl,
  formatDuration,
  MAX_DBFS,
  MAX_DURATION_SEC,
  MAX_FREQ_HZ,
  MIN_DBFS,
  MIN_DURATION_SEC,
  MIN_FREQ_HZ,
  parseSavedPresets,
  StartupCalibrationSettings,
  volumePercentToStep,
} from './utils/audioMath';
import { buildWavFilename, encodeSineWavBuffer } from './utils/wavEncoder';
import { buildOfflineAppHtml } from './utils/offlineHtmlExporter';

const PRESET_STORAGE_KEY = 'soundcal_custom_presets_v1';
const CONFIG_STORAGE_KEY = 'soundcal_last_config_v1';
const STARTUP_STORAGE_KEY = 'soundcal_startup_v1';

const FREQ_QUICK_MARKS = [1000, 1250, 1500, 1750, 2000];
const DBFS_QUICK_MARKS = [-40, -20, -12, -6, -3, 0];
const DURATION_QUICK_MARKS = [1, 3, 5, 10, 30, 60];

export default function App() {
  const [startupSettings, setStartupSettings] = useState<StartupCalibrationSettings>(() => {
    try {
      const saved = localStorage.getItem(STARTUP_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          autoResetDbfsOnLaunch: parsed.autoResetDbfsOnLaunch !== false,
          startupDbfs: clampDbfs(Number(parsed.startupDbfs)),
          autoSetAndroidMediaVolume: parsed.autoSetAndroidMediaVolume !== false,
          targetPhoneVolumePct: clampVolumePercent(Number(parsed.targetPhoneVolumePct)),
        };
      }
    } catch {
      // Ignore malformed startup settings
    }
    return DEFAULT_STARTUP_SETTINGS;
  });

  const [config, setConfig] = useState<CalibrationConfig>(() => {
    let base = DEFAULT_CONFIG;
    try {
      const saved = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        base = {
          frequencyHz: clampFrequency(Number(parsed.frequencyHz)),
          dbfs: clampDbfs(Number(parsed.dbfs)),
          durationSec: clampDurationSec(Number(parsed.durationSec)),
          durationMode: parsed.durationMode === 'continuous' ? 'continuous' : 'timed',
          channelMode:
            parsed.channelMode === 'left' || parsed.channelMode === 'right'
              ? parsed.channelMode
              : 'stereo',
          fadeMs: [0, 15, 30].includes(Number(parsed.fadeMs)) ? Number(parsed.fadeMs) : 15,
          splReferenceAtZeroDbfs: Number.isFinite(Number(parsed.splReferenceAtZeroDbfs))
            ? Math.min(130, Math.max(50, Number(parsed.splReferenceAtZeroDbfs)))
            : DEFAULT_CONFIG.splReferenceAtZeroDbfs,
        };
      }
    } catch {
      // Ignore malformed storage
    }
    let startup = DEFAULT_STARTUP_SETTINGS;
    try {
      const savedStartup = localStorage.getItem(STARTUP_STORAGE_KEY);
      if (savedStartup) {
        const p = JSON.parse(savedStartup);
        startup = {
          autoResetDbfsOnLaunch: p.autoResetDbfsOnLaunch !== false,
          startupDbfs: clampDbfs(Number(p.startupDbfs)),
          autoSetAndroidMediaVolume: p.autoSetAndroidMediaVolume !== false,
          targetPhoneVolumePct: clampVolumePercent(Number(p.targetPhoneVolumePct)),
        };
      }
    } catch {
      // Ignore
    }
    return applyStartupCalibration(base, startup);
  });

  const [customPresets, setCustomPresets] = useState<CalibrationPreset[]>(() => {
    try {
      return parseSavedPresets(localStorage.getItem(PRESET_STORAGE_KEY));
    } catch {
      return [];
    }
  });

  const [freqDraft, setFreqDraft] = useState<string>(String(config.frequencyHz));
  const [dbDraft, setDbDraft] = useState<string>(config.dbfs.toFixed(1));
  const [durDraft, setDurDraft] = useState<string>(config.durationSec.toFixed(1));
  const [showSplCal, setShowSplCal] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const { engineState, analyserRef, start, stop } = useSineCalibrationEngine(config);
  const { canPromptInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();

  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(STARTUP_STORAGE_KEY, JSON.stringify(startupSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [startupSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(customPresets));
    } catch {
      // Ignore storage quota errors
    }
  }, [customPresets]);

  useEffect(() => {
    setFreqDraft(String(config.frequencyHz));
  }, [config.frequencyHz]);

  useEffect(() => {
    setDbDraft(config.dbfs.toFixed(1));
  }, [config.dbfs]);

  useEffect(() => {
    setDurDraft(config.durationSec.toFixed(1));
  }, [config.durationSec]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const allPresets = useMemo(
    () => [...BUILTIN_PRESETS, ...customPresets],
    [customPresets],
  );

  const linearPeak = useMemo(() => dbfsToLinear(config.dbfs), [config.dbfs]);
  const rmsRatio = useMemo(() => dbfsToRmsRatio(config.dbfs), [config.dbfs]);
  const estimatedSpl = useMemo(
    () => estimateSpl(config.dbfs, config.splReferenceAtZeroDbfs),
    [config.dbfs, config.splReferenceAtZeroDbfs],
  );

  const updateFrequency = (hz: number) => {
    const clamped = clampFrequency(hz);
    setConfig((prev) => ({ ...prev, frequencyHz: clamped }));
  };

  const updateDbfs = (db: number) => {
    const clamped = clampDbfs(db);
    setConfig((prev) => ({ ...prev, dbfs: clamped }));
  };

  const updateDuration = (sec: number) => {
    const clamped = clampDurationSec(sec);
    setConfig((prev) => ({ ...prev, durationSec: clamped }));
  };

  const handleSelectPreset = (preset: CalibrationPreset) => {
    setConfig((prev) => ({
      ...prev,
      frequencyHz: preset.frequencyHz,
      dbfs: preset.dbfs,
      durationSec: preset.durationSec,
      durationMode: preset.durationMode,
      channelMode: preset.channelMode,
    }));
  };

  const handleSavePreset = (name: string) => {
    const entry: CalibrationPreset = {
      id: `custom-${Date.now()}`,
      name,
      frequencyHz: config.frequencyHz,
      dbfs: config.dbfs,
      durationSec: config.durationSec,
      durationMode: config.durationMode,
      channelMode: config.channelMode,
      builtin: false,
    };
    setCustomPresets((prev) => [...prev, entry]);
  };

  const handleDeletePreset = (id: string) => {
    setCustomPresets((prev) => prev.filter((item) => item.id !== id));
  };

  const handleExportWav = () => {
    const exportDur = config.durationMode === 'continuous' ? 10 : config.durationSec;
    const sampleRate = engineState.sampleRate ?? 48000;
    const bytes = encodeSineWavBuffer({
      frequencyHz: config.frequencyHz,
      dbfs: config.dbfs,
      durationSec: exportDur,
      sampleRate,
      channelMode: config.channelMode,
      fadeMs: config.fadeMs,
    });
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const filename = buildWavFilename({
      frequencyHz: config.frequencyHz,
      dbfs: config.dbfs,
      durationSec: exportDur,
      channelMode: config.channelMode,
    });
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    setExportNotice(`已导出 ${filename} (${sampleRate / 1000} kHz 16-bit)`);
    window.setTimeout(() => setExportNotice(null), 5000);
  };

  const handleDownloadOfflineHtml = () => {
    const html = buildOfflineAppHtml();
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const filename = '声准校准_安卓离线版.html';
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    setExportNotice(`已导出 ${filename}，发送到安卓手机并用浏览器打开即可完全离线使用`);
    window.setTimeout(() => setExportNotice(null), 6000);
  };

  const handleInstallAction = async () => {
    if (canPromptInstall) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        setShowInstallModal(false);
        return;
      }
    }
    setShowInstallModal(true);
  };

  const progressPercent =
    engineState.isPlaying && config.durationMode === 'timed' && config.durationSec > 0
      ? Math.min(100, Math.max(0, (engineState.elapsedSec / config.durationSec) * 100))
      : 0;

  const isHighOutput = config.dbfs > -3.0;

  return (
    <div className="min-h-screen bg-[#0B0E14] pb-24 text-slate-100 lg:pb-10">
      {/* Zone-contracted sticky top bar (52px height) */}
      <header className="sticky top-0 z-30 border-b border-[#242D40] bg-[#0B0E14]/90 backdrop-blur-md">
        <div className="mx-auto flex h-[52px] max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          <a
            href="#top"
            className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 sm:text-lg"
          >
            声准校准
          </a>

          <nav
            aria-label="主导航"
            className="hidden items-center gap-6 text-sm font-medium text-slate-400 md:flex"
          >
            <a
              href="#controls"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-100"
            >
              信号控制
            </a>
            <a
              href="#monitor"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-100"
            >
              波形校验
            </a>
            <a
              href="#presets"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-100"
            >
              校准预设
            </a>
            <a
              href="#guide"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-100"
            >
              测试规范
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            {!isInstalled ? (
              <button
                type="button"
                onClick={() => void handleInstallAction()}
                className="flex min-h-[38px] items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/20"
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                手机离线版
              </button>
            ) : (
              <button
                type="button"
                onClick={handleExportWav}
                className="flex min-h-[38px] items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-[#2A364F] bg-[#181F2E] px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#1E293B]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                导出 WAV
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:pt-7">
        {/* Compact page intro line with unboxed metadata */}
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3 border-b border-[#182030] pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
              正弦波音频校准控制台
            </h1>
            <p className="mt-1 text-xs text-slate-400 sm:text-sm">
              1000 Hz – 2000 Hz 纯净正弦波 · 数字满刻度电平 (dBFS) · 硬件时钟定时输出
            </p>
          </div>

          <div className="font-mono-tabular text-xs text-slate-400">
            <span>{engineState.sampleRate ? `${engineState.sampleRate} Hz` : '48000 Hz 就绪'}</span>
            <span className="mx-2 text-slate-600" aria-hidden="true">
              /
            </span>
            <span>正弦波 THD ≈ 0%</span>
            <span className="mx-2 text-slate-600" aria-hidden="true">
              /
            </span>
            <span>淡入淡出 {config.fadeMs} ms</span>
          </div>
        </div>

        {/* Error banner if Web Audio blocked or unavailable */}
        {engineState.errorMessage && (
          <div
            role="alert"
            className="mb-5 flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{engineState.errorMessage}</span>
          </div>
        )}

        {/* Export feedback notice */}
        {exportNotice && (
          <div
            role="status"
            className="mb-5 flex items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-cyan-950/25 px-4 py-2.5 text-xs text-cyan-200"
          >
            <span>{exportNotice}</span>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              className="text-cyan-400 hover:text-cyan-200"
            >
              关闭
            </button>
          </div>
        )}

        {/* Main Asymmetric Split Console */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Parameter Column (5 cols on desktop, order-2 on mobile) */}
          <div id="controls" className="order-2 space-y-5 lg:order-1 lg:col-span-5">
            {/* Frequency Panel */}
            <section
              aria-label="频率调节"
              className="rounded-2xl border border-[#242D40] bg-[#121722] p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <label
                    htmlFor="freq-number-input"
                    className="text-xs font-semibold tracking-wider text-slate-400"
                  >
                    输出频率 (1 kHz – 2 kHz)
                  </label>
                  <div className="mt-1 flex items-baseline">
                    <span
                      data-testid="freq-readout"
                      className="font-mono-tabular text-3xl font-bold tracking-tight text-slate-100 sm:text-4xl"
                    >
                      {config.frequencyHz}
                    </span>
                    <span className="font-mono-tabular ml-2 text-xs font-medium text-slate-400">
                      Hz
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="频率减少 10 Hz"
                    onClick={() => updateFrequency(config.frequencyHz - 10)}
                    disabled={config.frequencyHz <= MIN_FREQ_HZ}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#2A364F] bg-[#0B0E14] text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300 disabled:opacity-35"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <input
                    id="freq-number-input"
                    type="number"
                    min={MIN_FREQ_HZ}
                    max={MAX_FREQ_HZ}
                    step={1}
                    value={freqDraft}
                    onChange={(e) => {
                      setFreqDraft(e.target.value);
                      const num = Number(e.target.value);
                      if (e.target.value !== '' && num >= MIN_FREQ_HZ && num <= MAX_FREQ_HZ) {
                        updateFrequency(num);
                      }
                    }}
                    onBlur={() => {
                      const num = Number(freqDraft);
                      const clamped = clampFrequency(num);
                      updateFrequency(clamped);
                      setFreqDraft(String(clamped));
                    }}
                    className="font-mono-tabular min-h-[44px] w-20 rounded-xl border border-[#2A364F] bg-[#0B0E14] px-2 text-center text-sm font-semibold text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="频率增加 10 Hz"
                    onClick={() => updateFrequency(config.frequencyHz + 10)}
                    disabled={config.frequencyHz >= MAX_FREQ_HZ}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#2A364F] bg-[#0B0E14] text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300 disabled:opacity-35"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="mt-2">
                <input
                  aria-label="频率滑动调节"
                  type="range"
                  min={MIN_FREQ_HZ}
                  max={MAX_FREQ_HZ}
                  step={1}
                  value={config.frequencyHz}
                  onChange={(e) => updateFrequency(Number(e.target.value))}
                  className="cal-slider"
                />
                <div className="font-mono-tabular -mt-1 flex justify-between text-[11px] text-slate-500">
                  <span>1000 Hz</span>
                  <span>1500 Hz</span>
                  <span>2000 Hz</span>
                </div>
              </div>

              {/* Fine 1Hz steppers + 5 balanced calibration frequency presets */}
              <div className="mt-3 space-y-2">
                <div className="grid grid-cols-5 gap-1.5">
                  {FREQ_QUICK_MARKS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => updateFrequency(f)}
                      className={`font-mono-tabular min-h-[40px] whitespace-nowrap shrink-0 rounded-lg px-1.5 text-xs font-medium transition-colors ${
                        config.frequencyHz === f
                          ? 'bg-cyan-500 font-semibold text-slate-950'
                          : 'border border-[#242D40] bg-[#0B0E14] text-slate-300 hover:border-cyan-500/40'
                      }`}
                    >
                      {f} Hz
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span>1 Hz 微调</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateFrequency(config.frequencyHz - 1)}
                      disabled={config.frequencyHz <= MIN_FREQ_HZ}
                      className="font-mono-tabular min-h-[38px] whitespace-nowrap shrink-0 rounded-lg border border-[#242D40] bg-[#0B0E14] px-3 text-xs text-slate-300 hover:border-slate-500 disabled:opacity-35"
                    >
                      -1 Hz
                    </button>
                    <button
                      type="button"
                      onClick={() => updateFrequency(config.frequencyHz + 1)}
                      disabled={config.frequencyHz >= MAX_FREQ_HZ}
                      className="font-mono-tabular min-h-[38px] whitespace-nowrap shrink-0 rounded-lg border border-[#242D40] bg-[#0B0E14] px-3 text-xs text-slate-300 hover:border-slate-500 disabled:opacity-35"
                    >
                      +1 Hz
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* dBFS Level Panel */}
            <section
              aria-label="输出电平调节"
              className="rounded-2xl border border-[#242D40] bg-[#121722] p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <label
                    htmlFor="dbfs-number-input"
                    className="text-xs font-semibold tracking-wider text-slate-400"
                  >
                    输出电平 (-60.0 – 0.0 dBFS)
                  </label>
                  <div className="mt-1 flex items-baseline">
                    <span
                      data-testid="dbfs-readout"
                      className={`font-mono-tabular text-3xl font-bold tracking-tight sm:text-4xl ${
                        isHighOutput ? 'text-amber-400' : 'text-slate-100'
                      }`}
                    >
                      {config.dbfs.toFixed(1)}
                    </span>
                    <span className="font-mono-tabular ml-2 text-xs font-medium text-slate-400">
                      dBFS
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="电平降低 1.0 dB"
                    onClick={() => updateDbfs(config.dbfs - 1.0)}
                    disabled={config.dbfs <= MIN_DBFS}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#2A364F] bg-[#0B0E14] text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300 disabled:opacity-35"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <input
                    id="dbfs-number-input"
                    type="number"
                    min={MIN_DBFS}
                    max={MAX_DBFS}
                    step={0.5}
                    value={dbDraft}
                    onChange={(e) => {
                      setDbDraft(e.target.value);
                      const num = Number(e.target.value);
                      if (e.target.value !== '' && num >= MIN_DBFS && num <= MAX_DBFS) {
                        updateDbfs(num);
                      }
                    }}
                    onBlur={() => {
                      const num = Number(dbDraft);
                      const clamped = clampDbfs(num);
                      updateDbfs(clamped);
                      setDbDraft(clamped.toFixed(1));
                    }}
                    className="font-mono-tabular min-h-[44px] w-20 rounded-xl border border-[#2A364F] bg-[#0B0E14] px-2 text-center text-sm font-semibold text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="电平升高 1.0 dB"
                    onClick={() => updateDbfs(config.dbfs + 1.0)}
                    disabled={config.dbfs >= MAX_DBFS}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#2A364F] bg-[#0B0E14] text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300 disabled:opacity-35"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="mt-2">
                <input
                  aria-label="电平 dBFS 滑动调节"
                  type="range"
                  min={MIN_DBFS}
                  max={MAX_DBFS}
                  step={0.5}
                  value={config.dbfs}
                  onChange={(e) => updateDbfs(Number(e.target.value))}
                  className={`cal-slider ${isHighOutput ? 'amber-thumb' : ''}`}
                />
                <div className="font-mono-tabular -mt-1 flex justify-between text-[11px] text-slate-500">
                  <span>-60.0 dB</span>
                  <span>-30.0 dB</span>
                  <span>0.0 dBFS</span>
                </div>
              </div>

              {/* Unboxed quantitative readout */}
              <div className="font-mono-tabular mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E293B] pt-3 text-xs text-slate-400">
                <span>
                  振幅 {linearPeak.toFixed(4)} · RMS {rmsRatio.toFixed(4)}
                </span>
                <button
                  type="button"
                  onClick={() => setShowSplCal((v) => !v)}
                  className="flex items-center gap-1.5 text-cyan-400 hover:text-cyan-300"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  估算声压 {estimatedSpl.toFixed(1)} dB SPL
                </button>
              </div>

              {showSplCal && (
                <div className="mt-3 rounded-xl border border-[#242D40] bg-[#0B0E14] p-3 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="spl-ref-input" className="text-slate-300">
                      0 dBFS 基准声压 (dB SPL)
                    </label>
                    <input
                      id="spl-ref-input"
                      type="number"
                      min={50}
                      max={130}
                      step={0.5}
                      value={config.splReferenceAtZeroDbfs}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v)) {
                          setConfig((prev) => ({
                            ...prev,
                            splReferenceAtZeroDbfs: Math.min(130, Math.max(50, v)),
                          }));
                        }
                      }}
                      className="font-mono-tabular min-h-[38px] w-20 rounded-lg border border-[#2A364F] bg-[#121722] px-2 text-center text-slate-100"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                    使用外部声级计测得当前安卓设备在 0 dBFS 下的实际声压级后填入此处，即可换算各电平档位的目标 dB SPL。
                  </p>
                </div>
              )}

              <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {DBFS_QUICK_MARKS.map((db) => (
                  <button
                    key={db}
                    type="button"
                    onClick={() => updateDbfs(db)}
                    className={`font-mono-tabular min-h-[40px] whitespace-nowrap shrink-0 rounded-lg px-2 text-xs font-medium transition-colors ${
                      Math.abs(config.dbfs - db) < 0.05
                        ? db > -3
                          ? 'bg-amber-500 font-semibold text-slate-950'
                          : 'bg-cyan-500 font-semibold text-slate-950'
                        : 'border border-[#242D40] bg-[#0B0E14] text-slate-300 hover:border-cyan-500/40'
                    }`}
                  >
                    {db === 0 ? '0 dBFS' : `${db} dB`}
                  </button>
                ))}
              </div>

              {isHighOutput && (
                <p className="mt-3 flex items-center gap-2 text-xs text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>高电平输出警告：接近 0 dBFS 满幅，注意保护听觉与测试单元。</span>
                </p>
              )}
            </section>

            {/* Duration & Channel Routing Panel */}
            <section
              aria-label="发声时长与声道控制"
              className="rounded-2xl border border-[#242D40] bg-[#121722] p-4 sm:p-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wider text-slate-400">
                  发声时长模式
                </span>
                <div
                  role="group"
                  aria-label="定时或连续模式"
                  className="flex items-center gap-1 rounded-lg border border-[#242D40] bg-[#0B0E14] p-1"
                >
                  {(['timed', 'continuous'] as DurationMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, durationMode: mode }))}
                      className={`min-h-[36px] whitespace-nowrap shrink-0 rounded-md px-3 text-xs font-medium transition-colors ${
                        config.durationMode === mode
                          ? 'bg-[#1E293B] text-cyan-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {mode === 'timed' ? '定时输出' : '连续输出'}
                    </button>
                  ))}
                </div>
              </div>

              {config.durationMode === 'timed' ? (
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex items-baseline">
                      <span
                        data-testid="duration-readout"
                        className="font-mono-tabular text-2xl font-bold text-slate-100 sm:text-3xl"
                      >
                        {config.durationSec.toFixed(1)}
                      </span>
                      <span className="font-mono-tabular ml-2 text-xs font-medium text-slate-400">
                        秒 (s)
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="时长减少 1 秒"
                        onClick={() => updateDuration(config.durationSec - 1)}
                        disabled={config.durationSec <= MIN_DURATION_SEC}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#2A364F] bg-[#0B0E14] text-slate-200 hover:border-cyan-500/50 disabled:opacity-35"
                      >
                        <Minus className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <label htmlFor="duration-number-input" className="sr-only">
                        发声时长（秒）
                      </label>
                      <input
                        id="duration-number-input"
                        type="number"
                        min={MIN_DURATION_SEC}
                        max={MAX_DURATION_SEC}
                        step={0.5}
                        value={durDraft}
                        onChange={(e) => {
                          setDurDraft(e.target.value);
                          const num = Number(e.target.value);
                          if (
                            e.target.value !== '' &&
                            num >= MIN_DURATION_SEC &&
                            num <= MAX_DURATION_SEC
                          ) {
                            updateDuration(num);
                          }
                        }}
                        onBlur={() => {
                          const num = Number(durDraft);
                          const clamped = clampDurationSec(num);
                          updateDuration(clamped);
                          setDurDraft(clamped.toFixed(1));
                        }}
                        className="font-mono-tabular min-h-[44px] w-20 rounded-xl border border-[#2A364F] bg-[#0B0E14] px-2 text-center text-sm font-semibold text-slate-100 focus:border-cyan-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label="时长增加 1 秒"
                        onClick={() => updateDuration(config.durationSec + 1)}
                        disabled={config.durationSec >= MAX_DURATION_SEC}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#2A364F] bg-[#0B0E14] text-slate-200 hover:border-cyan-500/50 disabled:opacity-35"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <input
                    aria-label="发声时长滑动调节"
                    type="range"
                    min={MIN_DURATION_SEC}
                    max={120}
                    step={0.5}
                    value={Math.min(120, config.durationSec)}
                    onChange={(e) => updateDuration(Number(e.target.value))}
                    className="cal-slider mt-1"
                  />

                  <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                    {DURATION_QUICK_MARKS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => updateDuration(sec)}
                        className={`font-mono-tabular min-h-[40px] whitespace-nowrap shrink-0 rounded-lg px-2 text-xs font-medium transition-colors ${
                          Math.abs(config.durationSec - sec) < 0.05
                            ? 'bg-cyan-500 font-semibold text-slate-950'
                            : 'border border-[#242D40] bg-[#0B0E14] text-slate-300 hover:border-cyan-500/40'
                        }`}
                      >
                        {sec} s
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="rounded-xl border border-[#242D40] bg-[#0B0E14] px-3.5 py-3 text-xs leading-relaxed text-slate-300">
                  连续输出模式将持续稳定发出 {config.frequencyHz} Hz 正弦波直至手动停止，并自动申请安卓屏幕常亮以防系统休眠中断测试。
                </p>
              )}

              {/* Channel Routing & Envelope */}
              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#1E293B] pt-4 sm:grid-cols-2">
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-slate-400">
                    声道路由
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#242D40] bg-[#0B0E14] p-1">
                    {(
                      [
                        { id: 'stereo', label: 'L+R' },
                        { id: 'left', label: '左 L' },
                        { id: 'right', label: '右 R' },
                      ] as { id: ChannelMode; label: string }[]
                    ).map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, channelMode: ch.id }))}
                        className={`min-h-[38px] whitespace-nowrap shrink-0 rounded-lg text-xs font-medium transition-colors ${
                          config.channelMode === ch.id
                            ? 'bg-[#1E293B] text-cyan-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {ch.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-slate-400">
                    无爆音淡入淡出
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#242D40] bg-[#0B0E14] p-1">
                    {[0, 15, 30].map((ms) => (
                      <button
                        key={ms}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, fadeMs: ms }))}
                        className={`font-mono-tabular min-h-[38px] whitespace-nowrap shrink-0 rounded-lg text-xs font-medium transition-colors ${
                          config.fadeMs === ms
                            ? 'bg-[#1E293B] text-cyan-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {ms} ms
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Startup Volume & Level Calibration Card */}
            <section
              aria-label="启动音量自动校准设置"
              className="rounded-2xl border border-[#242D40] bg-[#121722] p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-semibold tracking-wider text-slate-300">
                    每次启动自动校准音量 / 电平
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    保证每次打开程序都从固定、一致的音量基准开始测试
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={startupSettings.autoResetDbfsOnLaunch}
                  onClick={() =>
                    setStartupSettings((prev) => ({
                      ...prev,
                      autoResetDbfsOnLaunch: !prev.autoResetDbfsOnLaunch,
                    }))
                  }
                  className={`min-h-[38px] whitespace-nowrap shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors ${
                    startupSettings.autoResetDbfsOnLaunch
                      ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                      : 'border-[#242D40] bg-[#0B0E14] text-slate-400'
                  }`}
                >
                  {startupSettings.autoResetDbfsOnLaunch ? '已开启启动归位' : '已关闭启动归位'}
                </button>
              </div>

              {startupSettings.autoResetDbfsOnLaunch && (
                <div className="mt-3 space-y-3 border-t border-[#1E293B] pt-3">
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">启动固定数字电平 (dBFS)</span>
                      <span className="font-mono-tabular font-semibold text-cyan-300">
                        {startupSettings.startupDbfs.toFixed(1)} dBFS
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-5 gap-1.5">
                      {[-40, -20, -12, -6, 0].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            setStartupSettings((prev) => ({
                              ...prev,
                              startupDbfs: val,
                            }))
                          }
                          className={`font-mono-tabular min-h-[38px] whitespace-nowrap shrink-0 rounded-lg px-1 text-xs font-medium transition-colors ${
                            Math.abs(startupSettings.startupDbfs - val) < 0.05
                              ? 'bg-cyan-500 font-semibold text-slate-950'
                              : 'border border-[#242D40] bg-[#0B0E14] text-slate-300 hover:border-cyan-500/40'
                          }`}
                        >
                          {val === 0 ? '0 dB' : `${val}`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-[#1E293B] pt-3">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="startup-phone-vol" className="text-slate-300">
                        手机硬件媒体音量目标 (原生安卓 APK)
                      </label>
                      <span className="font-mono-tabular font-semibold text-slate-100">
                        {startupSettings.targetPhoneVolumePct}% (约{' '}
                        {volumePercentToStep(startupSettings.targetPhoneVolumePct, 15)} / 15 档)
                      </span>
                    </div>
                    <input
                      id="startup-phone-vol"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={startupSettings.targetPhoneVolumePct}
                      onChange={(e) =>
                        setStartupSettings((prev) => ({
                          ...prev,
                          targetPhoneVolumePct: clampVolumePercent(Number(e.target.value)),
                        }))
                      }
                      className="cal-slider mt-1"
                    />
                    <div className="mt-1 grid grid-cols-4 gap-1.5">
                      {[50, 75, 80, 100].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() =>
                            setStartupSettings((prev) => ({
                              ...prev,
                              targetPhoneVolumePct: pct,
                            }))
                          }
                          className={`font-mono-tabular min-h-[38px] whitespace-nowrap shrink-0 rounded-lg text-xs font-medium transition-colors ${
                            startupSettings.targetPhoneVolumePct === pct
                              ? 'bg-[#1E293B] text-cyan-300 border border-cyan-500/40'
                              : 'border border-[#242D40] bg-[#0B0E14] text-slate-300'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                      注：浏览器沙盒限制网页直接更改系统硬件音量；网页/离线 HTML 版每次启动会自动将数字电平复位为{' '}
                      {startupSettings.startupDbfs.toFixed(1)} dBFS，原生安卓 APK（/android）则会在每次打开时自动将手机系统媒体音量调至{' '}
                      {startupSettings.targetPhoneVolumePct}%。
                    </p>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Right Live Stage & Primary Trigger (7 cols on desktop, order-1 on mobile) */}
          <div id="monitor" className="order-1 space-y-5 lg:order-2 lg:col-span-7">
            {/* Primary Output Status & Action Card */}
            <section
              aria-label="信号输出控制台"
              className="rounded-2xl border border-[#242D40] bg-[#121722] p-4 sm:p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    {engineState.isPlaying ? (
                      <span
                        data-testid="engine-status"
                        className="flex items-center gap-2 text-cyan-300"
                      >
                        <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
                        正在输出 {config.frequencyHz} Hz 正弦波
                      </span>
                    ) : (
                      <span
                        data-testid="engine-status"
                        className="flex items-center gap-2 text-slate-400"
                      >
                        <Volume2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        待机就绪 · 点击开始校准发声
                      </span>
                    )}
                  </div>

                  <div className="font-mono-tabular mt-2 flex items-baseline gap-4">
                    <span
                      data-testid="timer-readout"
                      className="text-3xl font-bold tracking-tight text-slate-100 sm:text-4xl"
                    >
                      {config.durationMode === 'continuous'
                        ? formatDuration(engineState.elapsedSec)
                        : engineState.isPlaying
                          ? formatDuration(engineState.remainingSec)
                          : formatDuration(config.durationSec)}
                    </span>
                    <span className="text-xs text-slate-400">
                      {config.durationMode === 'continuous'
                        ? '已连续输出'
                        : engineState.isPlaying
                          ? `剩余时间 / 总长 ${config.durationSec.toFixed(1)} s`
                          : `定时长度 (${config.channelMode === 'left' ? '左声道' : config.channelMode === 'right' ? '右声道' : '立体声'})`}
                    </span>
                  </div>
                </div>

                {/* Desktop & Tablet Action Buttons (Thumb bar handles mobile) */}
                <div className="hidden items-center gap-2.5 lg:flex">
                  <button
                    type="button"
                    onClick={handleDownloadOfflineHtml}
                    className="flex min-h-[48px] items-center gap-2 whitespace-nowrap shrink-0 rounded-xl border border-[#2A364F] bg-[#0B0E14] px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300"
                  >
                    <FileCode2 className="h-4 w-4" aria-hidden="true" />
                    下载离线版
                  </button>

                  <button
                    type="button"
                    onClick={handleExportWav}
                    className="flex min-h-[48px] items-center gap-2 whitespace-nowrap shrink-0 rounded-xl border border-[#2A364F] bg-[#0B0E14] px-4 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    导出 WAV
                  </button>

                  {!engineState.isPlaying ? (
                    <button
                      type="button"
                      onClick={() => void start()}
                      className="flex min-h-[48px] items-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-cyan-500 px-6 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/15 transition-colors hover:bg-cyan-400"
                    >
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                      开始发声
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stop}
                      className="flex min-h-[48px] items-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-rose-500 px-6 text-sm font-bold text-white shadow-lg shadow-rose-500/15 transition-colors hover:bg-rose-400"
                    >
                      <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                      停止输出
                    </button>
                  )}
                </div>
              </div>

              {/* Timed progress bar */}
              {config.durationMode === 'timed' && (
                <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#0B0E14]">
                  <div
                    className="h-full bg-cyan-400 transition-[width] duration-75"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              )}

              {/* 4-column unboxed precision readout */}
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#1E293B] pt-4 sm:grid-cols-4">
                <div>
                  <div className="text-[11px] text-slate-500">基准频率</div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-semibold text-slate-100">
                    {config.frequencyHz} Hz
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">数字电平</div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-semibold text-slate-100">
                    {config.dbfs.toFixed(1)} dBFS
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">峰值 / RMS</div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-semibold text-slate-100">
                    {linearPeak.toFixed(3)} / {rmsRatio.toFixed(3)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">估算声压</div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-semibold text-cyan-300">
                    {estimatedSpl.toFixed(1)} dB SPL
                  </div>
                </div>
              </div>
            </section>

            {/* Oscilloscope / Spectrum Stage */}
            <OscilloscopeCanvas
              frequencyHz={config.frequencyHz}
              dbfs={config.dbfs}
              isPlaying={engineState.isPlaying}
              analyserRef={analyserRef}
            />

            {/* Mobile secondary offline HTML & WAV export triggers */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#242D40] bg-[#121722] p-4 lg:hidden">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-100">离线导出工具</div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  导出 48 kHz WAV 测试音频或纯本地单文件 HTML 应用
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadOfflineHtml}
                  className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#2A364F] bg-[#0B0E14] px-3 text-xs font-semibold text-slate-200"
                >
                  <FileCode2 className="h-4 w-4" aria-hidden="true" />
                  离线 HTML
                </button>
                <button
                  type="button"
                  onClick={handleExportWav}
                  className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#2A364F] bg-[#0B0E14] px-3 text-xs font-semibold text-cyan-300"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  导出 WAV
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Presets Library */}
        <div className="mt-6">
          <PresetPanel
            presets={allPresets}
            currentConfig={config}
            onSelectPreset={handleSelectPreset}
            onSavePreset={handleSavePreset}
            onDeletePreset={handleDeletePreset}
          />
        </div>

        {/* Android Calibration Notes */}
        <section
          id="guide"
          aria-label="安卓设备音频校准使用建议"
          className="mt-6 rounded-2xl border border-[#242D40] bg-[#121722] p-4 sm:p-5"
        >
          <h2 className="text-sm font-semibold text-slate-100">安卓音频测试校准操作建议</h2>
          <div className="mt-3 grid grid-cols-1 gap-4 text-xs leading-relaxed text-slate-400 md:grid-cols-3">
            <div>
              <h3 className="font-semibold text-slate-200">01. 关闭系统音频后处理</h3>
              <p className="mt-1">
                在安卓系统设置中关闭「杜比全景声」「空间音频」「均衡器 EQ」与「音量自动平衡」，防止手机系统对 1kHz–2kHz 校准波形施加额外动态压缩或频响染色。
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-slate-200">02. 区分 dBFS 与 dB SPL</h3>
              <p className="mt-1">
                本工具精确控制数字域满刻度电平（dBFS，0 dBFS 为数字最大无失真峰值）。如需绝对声压校准，建议先固定安卓媒体音量并用声级计标定 0 dBFS 基准声压。
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-slate-200">03. 安装为安卓独立应用</h3>
              <p className="mt-1">
                点击顶部「安装安卓应用」即可将本工具添加到手机桌面，以全屏独立模式离线运行；发声期间自动保持屏幕常亮并采用硬件音频时钟保证时长精度。
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Mobile Ergonomic Thumb-Zone Sticky Bar (<= 70px height, total sticky <= 14.5% of 844px) */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#242D40] bg-[#0B0E14]/95 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono-tabular truncate text-xs font-semibold text-slate-100">
              {config.frequencyHz} Hz · {config.dbfs.toFixed(1)} dBFS
            </div>
            <div className="font-mono-tabular text-[11px] text-slate-400">
              {config.durationMode === 'continuous'
                ? engineState.isPlaying
                  ? `连续输出 ${formatDuration(engineState.elapsedSec)}`
                  : '连续输出模式'
                : engineState.isPlaying
                  ? `剩余 ${formatDuration(engineState.remainingSec)}`
                  : `定时 ${config.durationSec.toFixed(1)} s`}
            </div>
          </div>

          {!engineState.isPlaying ? (
            <button
              type="button"
              onClick={() => void start()}
              className="flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-cyan-500 px-6 text-sm font-bold text-slate-950 active:scale-[0.98]"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              开始发声
            </button>
          ) : (
            <button
              type="button"
              onClick={stop}
              className="flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-rose-500 px-6 text-sm font-bold text-white active:scale-[0.98]"
            >
              <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              停止输出
            </button>
          )}
        </div>
      </div>

      {/* Offline state indicator */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-20 left-4 z-40 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-[#121722] px-3 py-2 text-xs font-medium text-amber-300 shadow-lg lg:bottom-4"
        >
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>离线模式 · 本地音频引擎可用</span>
        </div>
      )}

      {/* Android Offline & PWA Install Modal */}
      <PWAInstallModal
        isOpen={showInstallModal}
        onClose={() => setShowInstallModal(false)}
        canPromptInstall={canPromptInstall}
        isIOS={isIOS}
        onTriggerInstall={async () => {
          const res = await promptInstall();
          if (res === 'accepted') {
            setShowInstallModal(false);
          }
        }}
        onDownloadOfflineHtml={handleDownloadOfflineHtml}
      />
    </div>
  );
}
