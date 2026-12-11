import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalibrationConfig,
  ChannelMode,
  dbfsToLinear,
} from '../utils/audioMath';

export interface EngineState {
  isPlaying: boolean;
  elapsedSec: number;
  remainingSec: number;
  sampleRate: number | null;
  errorMessage: string | null;
  wakeLockActive: boolean;
}

interface ActiveNodes {
  ctx: AudioContext;
  osc: OscillatorNode;
  envelopeGain: GainNode;
  leftGain: GainNode;
  rightGain: GainNode;
  analyser: AnalyserNode;
  startTime: number;
  stopTime: number | null;
}

export function useSineCalibrationEngine(config: CalibrationConfig) {
  const [state, setState] = useState<EngineState>({
    isPlaying: false,
    elapsedSec: 0,
    remainingSec: config.durationSec,
    sampleRate: null,
    errorMessage: null,
    wakeLockActive: false,
  });

  const nodesRef = useRef<ActiveNodes | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const timerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const configRef = useRef<CalibrationConfig>(config);
  configRef.current = config;

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore release errors when document visibility changes
      }
      wakeLockRef.current = null;
      setState((prev) => ({ ...prev, wakeLockActive: false }));
    }
  }, []);

  const clearProgressTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    clearProgressTimer();
    const active = nodesRef.current;
    nodesRef.current = null;

    if (active) {
      const { ctx, osc, envelopeGain } = active;
      const now = ctx.currentTime;
      const fadeSec = Math.max(0.005, configRef.current.fadeMs / 1000);
      try {
        envelopeGain.gain.cancelScheduledValues(now);
        envelopeGain.gain.setValueAtTime(envelopeGain.gain.value, now);
        envelopeGain.gain.linearRampToValueAtTime(0, now + fadeSec);
        osc.onended = null;
        osc.stop(now + fadeSec + 0.015);
      } catch {
        try {
          osc.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
    }

    void releaseWakeLock();
    setState((prev) => ({
      ...prev,
      isPlaying: false,
      elapsedSec: 0,
      remainingSec: configRef.current.durationSec,
    }));
  }, [clearProgressTimer, releaseWakeLock]);

  const applyChannelGains = (
    leftGain: GainNode,
    rightGain: GainNode,
    mode: ChannelMode,
    time: number,
  ) => {
    const l = mode === 'right' ? 0 : 1;
    const r = mode === 'left' ? 0 : 1;
    leftGain.gain.setTargetAtTime(l, time, 0.012);
    rightGain.gain.setTargetAtTime(r, time, 0.012);
  };

  const start = useCallback(async () => {
    // Stop any previous playback cleanly before starting a fresh calibrated run
    if (nodesRef.current) {
      stop();
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        setState((prev) => ({
          ...prev,
          errorMessage: '当前浏览器不支持 Web Audio API，无法生成测试正弦波。',
        }));
        return;
      }

      let ctx = ctxRef.current;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx({ latencyHint: 'playback' });
        ctxRef.current = ctx;
      }
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const currentCfg = configRef.current;
      const now = ctx.currentTime;
      const fadeSec = Math.max(0.002, currentCfg.fadeMs / 1000);
      const targetAmp = dbfsToLinear(currentCfg.dbfs);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(currentCfg.frequencyHz, now);

      const envelopeGain = ctx.createGain();
      envelopeGain.gain.setValueAtTime(0, now);
      envelopeGain.gain.linearRampToValueAtTime(targetAmp, now + Math.min(fadeSec, currentCfg.durationSec * 0.25));

      const leftGain = ctx.createGain();
      const rightGain = ctx.createGain();
      leftGain.gain.setValueAtTime(currentCfg.channelMode === 'right' ? 0 : 1, now);
      rightGain.gain.setValueAtTime(currentCfg.channelMode === 'left' ? 0 : 1, now);

      const merger = ctx.createChannelMerger(2);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.72;
      analyserRef.current = analyser;

      osc.connect(envelopeGain);
      envelopeGain.connect(leftGain);
      envelopeGain.connect(rightGain);
      leftGain.connect(merger, 0, 0);
      rightGain.connect(merger, 0, 1);
      merger.connect(analyser);
      analyser.connect(ctx.destination);

      let stopTime: number | null = null;
      if (currentCfg.durationMode === 'timed') {
        const dur = currentCfg.durationSec;
        stopTime = now + dur;
        const fadeOutStart = Math.max(now + fadeSec, stopTime - fadeSec);
        envelopeGain.gain.setValueAtTime(targetAmp, fadeOutStart);
        envelopeGain.gain.linearRampToValueAtTime(0, stopTime);
      }

      const active: ActiveNodes = {
        ctx,
        osc,
        envelopeGain,
        leftGain,
        rightGain,
        analyser,
        startTime: now,
        stopTime,
      };
      nodesRef.current = active;

      osc.onended = () => {
        if (nodesRef.current === active) {
          nodesRef.current = null;
          clearProgressTimer();
          void releaseWakeLock();
          setState((prev) => ({
            ...prev,
            isPlaying: false,
            elapsedSec: 0,
            remainingSec: configRef.current.durationSec,
          }));
        }
      };

      osc.start(now);
      if (stopTime !== null) {
        osc.stop(stopTime + 0.02);
      }

      // Request screen wake lock on Android so calibration doesn't pause mid-measurement
      if ('wakeLock' in navigator && navigator.wakeLock) {
        try {
          const sentinel = await navigator.wakeLock.request('screen');
          wakeLockRef.current = sentinel;
          setState((prev) => ({ ...prev, wakeLockActive: true }));
        } catch {
          // Wake lock optional; ignore if denied
        }
      }

      setState({
        isPlaying: true,
        elapsedSec: 0,
        remainingSec: currentCfg.durationMode === 'timed' ? currentCfg.durationSec : 0,
        sampleRate: ctx.sampleRate,
        errorMessage: null,
        wakeLockActive: Boolean(wakeLockRef.current),
      });

      clearProgressTimer();
      timerRef.current = window.setInterval(() => {
        const cur = nodesRef.current;
        if (!cur) return;
        const elapsed = Math.max(0, cur.ctx.currentTime - cur.startTime);
        const remaining =
          cur.stopTime !== null ? Math.max(0, cur.stopTime - cur.ctx.currentTime) : 0;
        setState((prev) => ({
          ...prev,
          elapsedSec: elapsed,
          remainingSec: remaining,
        }));
      }, 50);
    } catch (err) {
      setState((prev) => ({
        ...prev,
        isPlaying: false,
        errorMessage:
          err instanceof Error
            ? `音频引擎启动失败：${err.message}`
            : '音频引擎启动失败，请检查设备音频权限。',
      }));
    }
  }, [clearProgressTimer, releaseWakeLock, stop]);

  // Smooth real-time updates while playing for frequency, dBFS, and channel routing
  useEffect(() => {
    const active = nodesRef.current;
    if (!active) return;

    const now = active.ctx.currentTime;
    active.osc.frequency.setTargetAtTime(config.frequencyHz, now, 0.012);

    const targetAmp = dbfsToLinear(config.dbfs);
    // Avoid overriding scheduled fade-out if less than 50ms remaining
    if (active.stopTime === null || active.stopTime - now > 0.08) {
      active.envelopeGain.gain.cancelScheduledValues(now);
      active.envelopeGain.gain.setTargetAtTime(targetAmp, now, 0.015);
      if (active.stopTime !== null) {
        const fadeSec = Math.max(0.002, config.fadeMs / 1000);
        const fadeOutStart = Math.max(now + 0.03, active.stopTime - fadeSec);
        active.envelopeGain.gain.setValueAtTime(targetAmp, fadeOutStart);
        active.envelopeGain.gain.linearRampToValueAtTime(0, active.stopTime);
      }
    }

    applyChannelGains(active.leftGain, active.rightGain, config.channelMode, now);
  }, [config.frequencyHz, config.dbfs, config.channelMode, config.fadeMs]);

  // Keep remainingSec synced when idle and user adjusts duration
  useEffect(() => {
    if (!state.isPlaying) {
      setState((prev) => ({
        ...prev,
        remainingSec: config.durationSec,
      }));
    }
  }, [config.durationSec, state.isPlaying]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearProgressTimer();
      if (nodesRef.current) {
        try {
          nodesRef.current.osc.stop();
        } catch {
          // Ignore
        }
        nodesRef.current = null;
      }
      if (ctxRef.current && ctxRef.current.state !== 'closed') {
        void ctxRef.current.close();
      }
      void releaseWakeLock();
    };
  }, [clearProgressTimer, releaseWakeLock]);

  return {
    engineState: state,
    analyserRef,
    start,
    stop,
  };
}
