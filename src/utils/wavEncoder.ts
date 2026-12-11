import {
  ChannelMode,
  clampDbfs,
  clampDurationSec,
  clampFadeMs,
  clampFrequency,
  dbfsToLinear,
  DEFAULT_FADE_MS,
} from './audioMath';

export interface WavEncodeOptions {
  frequencyHz: number;
  dbfs: number;
  durationSec: number;
  sampleRate?: number;
  channelMode?: ChannelMode;
  fadeMs?: number;
}

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function encodeSineWavBuffer(options: WavEncodeOptions): Uint8Array {
  const freq = clampFrequency(options.frequencyHz);
  const amp = dbfsToLinear(options.dbfs);
  const durationSec = clampDurationSec(options.durationSec);
  const sampleRate = Math.max(8000, Math.min(192000, Math.round(options.sampleRate ?? 48000)));
  const channelMode: ChannelMode = options.channelMode ?? 'stereo';
  const fadeMs = clampFadeMs(options.fadeMs ?? DEFAULT_FADE_MS);

  const numChannels = 2;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const totalFrames = Math.max(1, Math.round(sampleRate * durationSec));
  const fadeFrames = Math.min(
    Math.floor(totalFrames / 2),
    Math.round((fadeMs / 1000) * sampleRate),
  );

  const dataByteLength = totalFrames * numChannels * bytesPerSample;
  const headerByteLength = 44;
  const buffer = new ArrayBuffer(headerByteLength + dataByteLength);
  const view = new DataView(buffer);

  // RIFF chunk descriptor
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, 'WAVE');

  // fmt sub-chunk
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // Linear PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, bitsPerSample, true);

  // data sub-chunk
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  const leftGain = channelMode === 'right' ? 0 : 1;
  const rightGain = channelMode === 'left' ? 0 : 1;
  const twoPiFOverSr = (2 * Math.PI * freq) / sampleRate;
  const maxInt16 = 32767;

  let offset = headerByteLength;
  for (let i = 0; i < totalFrames; i++) {
    let env = 1;
    if (fadeFrames > 0) {
      if (i < fadeFrames) {
        env = i / fadeFrames;
      } else if (i >= totalFrames - fadeFrames) {
        env = (totalFrames - 1 - i) / fadeFrames;
      }
    }

    const sampleFloat = amp * env * Math.sin(twoPiFOverSr * i);
    const clampedFloat = Math.max(-1, Math.min(1, sampleFloat));

    const leftVal = Math.round(clampedFloat * leftGain * maxInt16);
    const rightVal = Math.round(clampedFloat * rightGain * maxInt16);

    view.setInt16(offset, leftVal, true);
    view.setInt16(offset + 2, rightVal, true);
    offset += 4;
  }

  return new Uint8Array(buffer);
}

export function buildWavFilename(options: {
  frequencyHz: number;
  dbfs: number;
  durationSec: number;
  channelMode: ChannelMode;
}): string {
  const freq = clampFrequency(options.frequencyHz);
  const db = clampDbfs(options.dbfs).toFixed(1);
  const dur = clampDurationSec(options.durationSec).toFixed(1);
  const ch = options.channelMode === 'left' ? 'L' : options.channelMode === 'right' ? 'R' : 'LR';
  return `sine_${freq}Hz_${db}dBFS_${dur}s_${ch}.wav`;
}
