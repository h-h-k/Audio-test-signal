import React, { useEffect, useRef, useState } from 'react';
import { dbfsToLinear, generateSinePreviewPoints } from '../utils/audioMath';

interface OscilloscopeCanvasProps {
  frequencyHz: number;
  dbfs: number;
  isPlaying: boolean;
  analyserRef: React.RefObject<AnalyserNode | null>;
}

type ViewMode = 'waveform' | 'spectrum';

export const OscilloscopeCanvas: React.FC<OscilloscopeCanvasProps> = ({
  frequencyHz,
  dbfs,
  isPlaying,
  analyserRef,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('waveform');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let animId = 0;
    let width = container.clientWidth || 640;
    let height = container.clientHeight || 260;

    const timeBuf = new Float32Array(2048);
    const freqBuf = new Uint8Array(1024);

    const drawGrid = (ctx: CanvasRenderingContext2D) => {
      ctx.fillStyle = '#0B0E14';
      ctx.fillRect(0, 0, width, height);

      const cols = 8;
      const rows = 4;
      ctx.strokeStyle = '#182030';
      ctx.lineWidth = 1;

      for (let i = 1; i < cols; i++) {
        const x = Math.round((width / cols) * i) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      for (let j = 1; j < rows; j++) {
        const y = Math.round((height / rows) * j) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Center zero line for waveform or baseline for spectrum
      ctx.strokeStyle = '#25324B';
      ctx.beginPath();
      if (viewMode === 'waveform') {
        const midY = Math.round(height / 2) + 0.5;
        ctx.moveTo(0, midY);
        ctx.lineTo(width, midY);
      } else {
        const baseY = Math.round(height - 24) + 0.5;
        ctx.moveTo(0, baseY);
        ctx.lineTo(width, baseY);
      }
      ctx.stroke();

      // Axis labels
      ctx.fillStyle = '#64748B';
      ctx.font = '11px "JetBrains Mono", monospace';
      if (viewMode === 'waveform') {
        ctx.fillText('+1.0 FS', 10, 16);
        ctx.fillText(' 0.0', 10, height / 2 - 6);
        ctx.fillText('-1.0 FS', 10, height - 10);
        ctx.fillText('2.0 ms / 视窗', width - 92, height - 10);
      } else {
        ctx.fillText('0 Hz', 10, height - 8);
        ctx.fillText('1000 Hz', width * 0.25 - 22, height - 8);
        ctx.fillText('2000 Hz', width * 0.5 - 22, height - 8);
        ctx.fillText('4000 Hz', width - 54, height - 8);
      }
    };

    const drawWaveform = (ctx: CanvasRenderingContext2D) => {
      const padY = 22;
      const usableHalfH = Math.max(20, height / 2 - padY);
      const midY = height / 2;

      const analyser = analyserRef.current;
      let samples: number[] = [];

      if (isPlaying && analyser) {
        analyser.getFloatTimeDomainData(timeBuf);
        const sr = analyser.context.sampleRate || 48000;
        const windowSamples = Math.min(timeBuf.length - 100, Math.round(sr * 0.002));

        // Zero-crossing rising trigger for rock-steady scope trace
        let triggerIdx = 0;
        for (let i = 1; i < timeBuf.length - windowSamples - 1; i++) {
          if (timeBuf[i - 1] < 0 && timeBuf[i] >= 0) {
            triggerIdx = i;
            break;
          }
        }

        // Fallback to analytical sine if analyser buffer is still silent on first frames
        let peak = 0;
        for (let i = 0; i < windowSamples; i++) {
          const val = timeBuf[triggerIdx + i];
          if (Math.abs(val) > peak) peak = Math.abs(val);
          samples.push(val);
        }
        if (peak < 1e-5) {
          samples = generateSinePreviewPoints(frequencyHz, dbfs, 240, 2.0);
        }
      } else {
        samples = generateSinePreviewPoints(frequencyHz, dbfs, 240, 2.0);
      }

      ctx.save();
      ctx.strokeStyle = dbfs > -3 ? '#F59E0B' : '#06B6D4';
      ctx.lineWidth = 2.25;
      ctx.lineJoin = 'round';
      ctx.beginPath();

      const len = samples.length;
      for (let i = 0; i < len; i++) {
        const x = (i / (len - 1)) * width;
        const y = midY - samples[i] * usableHalfH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Subtle fill under positive half / envelope visual cue
      ctx.lineTo(width, midY);
      ctx.lineTo(0, midY);
      ctx.closePath();
      ctx.fillStyle = dbfs > -3 ? 'rgba(245, 158, 11, 0.07)' : 'rgba(6, 182, 212, 0.07)';
      ctx.fill();
      ctx.restore();
    };

    const drawSpectrum = (ctx: CanvasRenderingContext2D) => {
      const baseY = height - 24;
      const topPad = 20;
      const maxH = Math.max(20, baseY - topPad);
      const maxDisplayFreq = 4000;

      // Highlight 1kHz - 2kHz calibration band
      const bandX1 = (1000 / maxDisplayFreq) * width;
      const bandX2 = (2000 / maxDisplayFreq) * width;
      ctx.fillStyle = 'rgba(6, 182, 212, 0.05)';
      ctx.fillRect(bandX1, 0, bandX2 - bandX1, baseY);

      const analyser = analyserRef.current;
      if (isPlaying && analyser) {
        analyser.getByteFrequencyData(freqBuf);
        const sr = analyser.context.sampleRate || 48000;
        const nyquist = sr / 2;
        const binCount = analyser.frequencyBinCount;

        ctx.strokeStyle = dbfs > -3 ? '#F59E0B' : '#06B6D4';
        ctx.lineWidth = 2;
        ctx.beginPath();

        let hasEnergy = false;
        const points = 160;
        for (let i = 0; i <= points; i++) {
          const freq = (i / points) * maxDisplayFreq;
          const bin = Math.min(binCount - 1, Math.round((freq / nyquist) * binCount));
          const mag = freqBuf[bin] / 255;
          if (mag > 0.02) hasEnergy = true;
          const x = (i / points) * width;
          const y = baseY - mag * maxH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        if (hasEnergy) {
          ctx.stroke();
          return;
        }
      }

      // Idle theoretical spectral peak at selected frequency & dBFS
      const amp = dbfsToLinear(dbfs);
      const peakX = (frequencyHz / maxDisplayFreq) * width;
      const peakH = Math.max(6, amp * maxH);

      ctx.strokeStyle = dbfs > -3 ? '#F59E0B' : '#06B6D4';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      ctx.lineTo(Math.max(0, peakX - 10), baseY);
      ctx.lineTo(peakX, baseY - peakH);
      ctx.lineTo(Math.min(width, peakX + 10), baseY);
      ctx.lineTo(width, baseY);
      ctx.stroke();

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillText(
        `${frequencyHz} Hz (${dbfs.toFixed(1)} dBFS)`,
        Math.min(width - 140, peakX + 10),
        Math.max(18, baseY - peakH + 4),
      );
    };

    const drawCurrentFrame = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      drawGrid(ctx);
      if (viewMode === 'waveform') {
        drawWaveform(ctx);
      } else {
        drawSpectrum(ctx);
      }
    };

    const updateSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = container.clientWidth || 640;
      height = container.clientHeight || 260;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      drawCurrentFrame();
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    const renderLoop = () => {
      drawCurrentFrame();
      if (isPlaying) {
        animId = window.requestAnimationFrame(renderLoop);
      }
    };

    if (isPlaying) {
      animId = window.requestAnimationFrame(renderLoop);
    }

    return () => {
      ro.disconnect();
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, [frequencyHz, dbfs, isPlaying, analyserRef, viewMode]);

  return (
    <section
      aria-label="信号波形与频谱监视器"
      className="rounded-2xl border border-[#242D40] bg-[#121722] p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            {viewMode === 'waveform' ? '正弦波形监视' : '频谱纯度校验 (0–4 kHz)'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {isPlaying ? '实时音频缓冲区采样中' : '静态数学预览波形 · 等待输出'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="监视模式切换"
          className="flex items-center gap-1 rounded-lg border border-[#242D40] bg-[#0B0E14] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'waveform'}
            onClick={() => setViewMode('waveform')}
            className={`min-h-[36px] whitespace-nowrap shrink-0 rounded-md px-3 text-xs font-medium transition-colors ${
              viewMode === 'waveform'
                ? 'bg-[#1E293B] text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            时域波形
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'spectrum'}
            onClick={() => setViewMode('spectrum')}
            className={`min-h-[36px] whitespace-nowrap shrink-0 rounded-md px-3 text-xs font-medium transition-colors ${
              viewMode === 'spectrum'
                ? 'bg-[#1E293B] text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            频谱校验
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative h-56 w-full overflow-hidden rounded-xl border border-[#1E293B] bg-[#0B0E14] sm:h-64"
      >
        <canvas
          ref={canvasRef}
          data-testid="oscilloscope-canvas"
          className="block h-full w-full"
        />
      </div>
    </section>
  );
};
