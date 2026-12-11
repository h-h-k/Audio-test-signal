import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOfflineAppHtml } from './offlineHtmlExporter';

test('buildOfflineAppHtml outputs a complete zero-external-network HTML5 document', () => {
  const html = buildOfflineAppHtml();
  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(html.includes('</html>'));
  assert.ok(!html.includes('https://'), 'Offline HTML must not depend on any external https URLs');
  assert.ok(!html.includes('http://'), 'Offline HTML must not depend on any external http URLs');
  assert.ok(html.includes('AudioContext'));
  assert.ok(html.includes('createOscillator'));
  assert.ok(html.includes('createChannelMerger'));
  assert.ok(html.includes('min="1000" max="2000"'));
  assert.ok(html.includes('每次启动自动校准音量 / 电平'));
  assert.ok(html.includes('soundcal_offline_startup_v1'));
  assert.ok(html.includes('autoResetDbfsOnLaunch'));
});
