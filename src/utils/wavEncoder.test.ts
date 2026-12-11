import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWavFilename, encodeSineWavBuffer } from './wavEncoder';

test('encodeSineWavBuffer generates valid RIFF/WAVE PCM header and expected byte length', () => {
  const sampleRate = 48000;
  const durationSec = 1.0;
  const bytes = encodeSineWavBuffer({
    frequencyHz: 1000,
    dbfs: -20,
    durationSec,
    sampleRate,
    channelMode: 'stereo',
    fadeMs: 10,
  });

  const expectedDataSize = sampleRate * durationSec * 2 * 2;
  assert.equal(bytes.length, 44 + expectedDataSize);

  const view = new DataView(bytes.buffer);
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const wave = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  assert.equal(riff, 'RIFF');
  assert.equal(wave, 'WAVE');
  assert.equal(view.getUint32(4, true), 36 + expectedDataSize);
  assert.equal(view.getUint16(20, true), 1); // PCM
  assert.equal(view.getUint16(22, true), 2); // Stereo
  assert.equal(view.getUint32(24, true), 48000);
  assert.equal(view.getUint16(34, true), 16); // 16-bit
  assert.equal(view.getUint32(40, true), expectedDataSize);
});

test('encodeSineWavBuffer isolates left and right channels correctly', () => {
  const bytesLeft = encodeSineWavBuffer({
    frequencyHz: 1500,
    dbfs: -6,
    durationSec: 0.5,
    sampleRate: 48000,
    channelMode: 'left',
    fadeMs: 0,
  });
  const view = new DataView(bytesLeft.buffer);
  let hasLeftEnergy = false;
  let rightMax = 0;

  for (let frame = 0; frame < 200; frame++) {
    const offset = 44 + frame * 4;
    const l = Math.abs(view.getInt16(offset, true));
    const r = Math.abs(view.getInt16(offset + 2, true));
    if (l > 1000) hasLeftEnergy = true;
    if (r > rightMax) rightMax = r;
  }

  assert.equal(hasLeftEnergy, true);
  assert.equal(rightMax, 0);
});

test('buildWavFilename formats parameters predictably', () => {
  const name = buildWavFilename({
    frequencyHz: 1250,
    dbfs: -12.5,
    durationSec: 5.0,
    channelMode: 'right',
  });
  assert.equal(name, 'sine_1250Hz_-12.5dBFS_5.0s_R.wav');
});
