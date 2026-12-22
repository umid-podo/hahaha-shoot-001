import test from 'node:test';
import assert from 'node:assert/strict';
import { SONG_IDS } from '../src/audio/music.js';
import { MAP_SONG } from '../src/audio/songs.js';
import { MAPS } from '../src/game/config.js';

test('맵마다 다른 전투 음악이 있고, 로비·도시·좀비 모드 곡도 있다', () => {
  const songs = Object.keys(MAPS).map((id) => MAP_SONG[id]);
  assert.ok(songs.every((s) => SONG_IDS.includes(s)), songs.join());
  assert.equal(new Set(songs).size, songs.length, '맵마다 다른 곡');
  for (const id of ['lobby', 'city', 'highway']) assert.ok(SONG_IDS.includes(MAP_SONG[id]), id);
});
