export const MIN_FREQ_HZ = 1000;
export const MAX_FREQ_HZ = 2000;
export const MIN_DBFS = -60;
export const MAX_DBFS = 0;
export const MIN_DURATION_SEC = 0.5;
export const MAX_DURATION_SEC = 300;
export const DEFAULT_FADE_MS = 15;

export type ChannelMode = 'stereo' | 'left' | 'right';
export type DurationMode = 'timed' | 'continuous';

export interface CalibrationConfig {
  frequencyHz: number;
  dbfs: number;
  durationSec: number;
  durationMode: DurationMode;
  channelMode: ChannelMode;
  fadeMs: number;
  splReferenceAtZeroDbfs: number;
}

export interface CalibrationPreset {
  id: string;
  name: string;
  frequencyHz: number;
  dbfs: number;
  durationSec: number;
  durationMode: DurationMode;
  channelMode: ChannelMode;
  builtin?: boolean;
}

export const DEFAULT_CONFIG: CalibrationConfig = {
  frequencyHz: 1000,
  dbfs: -20.0,
  durationSec: 5.0,
  durationMode: 'timed',
  channelMode: 'stereo',
  fadeMs: DEFAULT_FADE_MS,
  splReferenceAtZeroDbfs: 94.0,
};

export const BUILTIN_PRESETS: CalibrationPreset[] = [
  {
    id: 'builtin-1k-ref',
    name: '1 kHz 标准参考 (-20 dBFS)',
    frequencyHz: 1000,
    dbfs: -20.0,
    durationSec: 10.0,
    durationMode: 'timed',
    channelMode: 'stereo',
    builtin: true,
  },
  {
    id: 'builtin-1k-high',
    name: '1 kHz 满幅校验 (-3 dBFS)',
    frequencyHz: 1000,
    dbfs: -3.0,
    durationSec: 5.0,
    durationMode: 'timed',
    channelMode: 'stereo',
    builtin: true,
  },
  {
    id: 'builtin-1500-mid',
    name: '1.5 kHz 中高频响应 (-12 dBFS)',
    frequencyHz: 1500,
    dbfs: -12.0,
    durationSec: 5.0,
    durationMode: 'timed',
    channelMode: 'stereo',
    builtin: true,
  },
  {
    id: 'builtin-2k-high',
    name: '2 kHz 高频校准 (-10 dBFS)',
    frequencyHz: 2000,
    dbfs: -10.0,
    durationSec: 10.0,
    durationMode: 'timed',
    channelMode: 'stereo',
    builtin: true,
  },
];

export function clampFrequency(hz: number): number {
  if (!Number.isFinite(hz)) return MIN_FREQ_HZ;
  const clamped = Math.min(MAX_FREQ_HZ, Math.max(MIN_FREQ_HZ, hz));
  return Math.round(clamped);
}

export function clampDbfs(db: number): number {
  if (!Number.isFinite(db)) return DEFAULT_CONFIG.dbfs;
  const clamped = Math.min(MAX_DBFS, Math.max(MIN_DBFS, db));
  return Math.round(clamped * 10) / 10;
}

export function clampDurationSec(sec: number): number {
  if (!Number.isFinite(sec)) return DEFAULT_CONFIG.durationSec;
  const clamped = Math.min(MAX_DURATION_SEC, Math.max(MIN_DURATION_SEC, sec));
  return Math.round(clamped * 10) / 10;
}

export function clampFadeMs(ms: number): number {
  if (!Number.isFinite(ms)) return DEFAULT_FADE_MS;
  return Math.round(Math.min(100, Math.max(0, ms)));
}

export function dbfsToLinear(dbfs: number): number {
  const safeDb = clampDbfs(dbfs);
  return Math.pow(10, safeDb / 20);
}

export function linearToDbfs(linear: number): number {
  if (!Number.isFinite(linear) || linear <= 0) return MIN_DBFS;
  return clampDbfs(20 * Math.log10(linear));
}

export function dbfsToRmsRatio(dbfs: number): number {
  return dbfsToLinear(dbfs) / Math.SQRT2;
}

export function estimateSpl(dbfs: number, referenceSplAtZeroDbfs: number): number {
  const safeRef = Number.isFinite(referenceSplAtZeroDbfs) ? referenceSplAtZeroDbfs : 94.0;
  return Math.round((safeRef + clampDbfs(dbfs)) * 10) / 10;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = safe - mins * 60;
  const minStr = String(mins).padStart(2, '0');
  const secStr = secs.toFixed(1).padStart(4, '0');
  return `${minStr}:${secStr}`;
}

export function generateSinePreviewPoints(
  freqHz: number,
  dbfs: number,
  sampleCount: number,
  windowMs = 2.0,
): number[] {
  const count = Math.max(2, Math.floor(sampleCount));
  const f = clampFrequency(freqHz);
  const amp = dbfsToLinear(dbfs);
  const windowSec = Math.max(0.0005, windowMs / 1000);
  const points: number[] = new Array(count);

  for (let i = 0; i < count; i++) {
    const t = (i / (count - 1)) * windowSec;
    points[i] = amp * Math.sin(2 * Math.PI * f * t);
  }
  return points;
}

export function parseSavedPresets(raw: string | null): CalibrationPreset[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: CalibrationPreset[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        item.name.trim().length > 0
      ) {
        valid.push({
          id: item.id,
          name: item.name.trim().slice(0, 48),
          frequencyHz: clampFrequency(Number(item.frequencyHz)),
          dbfs: clampDbfs(Number(item.dbfs)),
          durationSec: clampDurationSec(Number(item.durationSec)),
          durationMode: item.durationMode === 'continuous' ? 'continuous' : 'timed',
          channelMode:
            item.channelMode === 'left' || item.channelMode === 'right'
              ? item.channelMode
              : 'stereo',
          builtin: false,
        });
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export interface StartupCalibrationSettings {
  autoResetDbfsOnLaunch: boolean;
  startupDbfs: number;
  autoSetAndroidMediaVolume: boolean;
  targetPhoneVolumePct: number;
}

export const DEFAULT_STARTUP_SETTINGS: StartupCalibrationSettings = {
  autoResetDbfsOnLaunch: true,
  startupDbfs: -20.0,
  autoSetAndroidMediaVolume: true,
  targetPhoneVolumePct: 80,
};

export function clampVolumePercent(pct: number): number {
  if (!Number.isFinite(pct)) return DEFAULT_STARTUP_SETTINGS.targetPhoneVolumePct;
  return Math.round(Math.min(100, Math.max(0, pct)));
}

export function volumePercentToStep(pct: number, maxSteps: number): number {
  const safeMax = Math.max(1, Math.round(Number.isFinite(maxSteps) ? maxSteps : 15));
  return Math.round((clampVolumePercent(pct) / 100) * safeMax);
}

export function applyStartupCalibration(
  baseConfig: CalibrationConfig,
  startup: StartupCalibrationSettings,
): CalibrationConfig {
  if (!startup.autoResetDbfsOnLaunch) {
    return baseConfig;
  }
  return {
    ...baseConfig,
    dbfs: clampDbfs(startup.startupDbfs),
  };
}

