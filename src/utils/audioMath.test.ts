import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStartupCalibration,
  clampDbfs,
  clampDurationSec,
  clampFrequency,
  clampVolumePercent,
  dbfsToLinear,
  dbfsToRmsRatio,
  DEFAULT_CONFIG,
  estimateSpl,
  formatDuration,
  generateSinePreviewPoints,
  linearToDbfs,
  parseSavedPresets,
  volumePercentToStep,
} from './audioMath';

test('frequency clamping stays strictly within 1000-2000 Hz', () => {
  assert.equal(clampFrequency(500), 1000);
  assert.equal(clampFrequency(1000), 1000);
  assert.equal(clampFrequency(1523.6), 1524);
  assert.equal(clampFrequency(2500), 2000);
  assert.equal(clampFrequency(Number.NaN), 1000);
});

test('dBFS clamping and linear amplitude conversions are accurate', () => {
  assert.equal(clampDbfs(-80), -60);
  assert.equal(clampDbfs(3), 0);
  assert.equal(clampDbfs(-12.34), -12.3);

  assert.equal(dbfsToLinear(0), 1);
  assert.ok(Math.abs(dbfsToLinear(-20) - 0.1) < 1e-6);
  assert.ok(Math.abs(dbfsToLinear(-6) - 0.501187) < 1e-5);
  assert.ok(Math.abs(dbfsToRmsRatio(0) - Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(linearToDbfs(0.1) - -20) < 0.05);
});

test('duration clamping and formatting work accurately', () => {
  assert.equal(clampDurationSec(0.1), 0.5);
  assert.equal(clampDurationSec(12.34), 12.3);
  assert.equal(clampDurationSec(999), 300);

  assert.equal(formatDuration(5), '00:05.0');
  assert.equal(formatDuration(65.4), '01:05.4');
  assert.equal(formatDuration(-3), '00:00.0');
});

test('SPL estimation adds dBFS to 0 dBFS reference level', () => {
  assert.equal(estimateSpl(-20, 94), 74);
  assert.equal(estimateSpl(-3.5, 90), 86.5);
});

test('sine preview points respect frequency and amplitude', () => {
  const pts = generateSinePreviewPoints(1000, 0, 101, 1.0);
  assert.equal(pts.length, 101);
  assert.ok(Math.abs(pts[0]) < 1e-9);
  // At 0.25 ms of 1000 Hz, sin(pi/2) = 1.0
  assert.ok(Math.abs(pts[25] - 1.0) < 1e-6);
  // At 0.75 ms of 1000 Hz, sin(3pi/2) = -1.0
  assert.ok(Math.abs(pts[75] + 1.0) < 1e-6);
});

test('parseSavedPresets sanitizes invalid entries and clamps out-of-range fields', () => {
  const raw = JSON.stringify([
    {
      id: 'custom-1',
      name: '  测试预设  ',
      frequencyHz: 3000,
      dbfs: 10,
      durationSec: 0.01,
      durationMode: 'timed',
      channelMode: 'left',
    },
    { id: 123, name: '' },
  ]);
  const parsed = parseSavedPresets(raw);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, '测试预设');
  assert.equal(parsed[0].frequencyHz, 2000);
  assert.equal(parsed[0].dbfs, 0);
  assert.equal(parsed[0].durationSec, 0.5);
  assert.equal(parsed[0].channelMode, 'left');
});

test('startup volume helpers clamp percentages, convert steps, and reset launch dBFS', () => {
  assert.equal(clampVolumePercent(-10), 0);
  assert.equal(clampVolumePercent(80.4), 80);
  assert.equal(clampVolumePercent(150), 100);
  assert.equal(volumePercentToStep(80, 15), 12);
  assert.equal(volumePercentToStep(100, 15), 15);
  assert.equal(volumePercentToStep(0, 15), 0);

  const modified = { ...DEFAULT_CONFIG, dbfs: -3.0 };
  const reset = applyStartupCalibration(modified, {
    autoResetDbfsOnLaunch: true,
    startupDbfs: -12.0,
    autoSetAndroidMediaVolume: true,
    targetPhoneVolumePct: 80,
  });
  assert.equal(reset.dbfs, -12.0);

  const preserved = applyStartupCalibration(modified, {
    autoResetDbfsOnLaunch: false,
    startupDbfs: -12.0,
    autoSetAndroidMediaVolume: true,
    targetPhoneVolumePct: 80,
  });
  assert.equal(preserved.dbfs, -3.0);
});
