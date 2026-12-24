/**
 * 맵마다 다른 전투 음악과 로비·도시·좀비 모드 음악. 모두 이 게임을 위해 새로 지은 곡이고, 파일 없이 music.js의 악기로 합성한다.
 * 곡은 코드 진행(chords), 베이스·북 줄, 멜로디(16칸 한 마디), 악기 소리로 적는다. 16칸 문자열에서 x는 치는 칸, o는 약하게 치는 칸.
 */
const Q = { m: [0, 3, 7, 12], M: [0, 4, 7, 12], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11], 7: [0, 4, 7, 10], s: [0, 5, 7, 12], d: [0, 3, 6, 9], m9: [0, 3, 10, 14], M9: [0, 4, 11, 14] };

/** 맵 id마다 틀 곡 */
export const MAP_SONG = {
  wide: 'battle', fortress: 'fortress', cloud: 'cloud', rampart: 'rampart', icegrave: 'icegrave', battlefield: 'battlefield', icebreaker: 'icebreaker',
  mall: 'mall', resort: 'resort', dam: 'dam', sands: 'sands', maze: 'maze', highway: 'zombie', lobby: 'lobby', city: 'city',
};

export function makeSongs({ voice, kick, snare, hat, hiss, tom, crash, playLine, bar, midi, noteNum }) {
  const at = (row, pos) => row?.replace(/\s+/g, '')[pos] ?? '.';
  /** 피아노: 해머 소리가 섞인 배음 셋이 서로 다르게 사라진다 */
  const piano = (n, t, dur, v = 1) => {
    const f = midi(n), long = Math.max(0.5, dur * 1.6);
    voice('triangle', f, t, long, 0.95 * v, 2600);
    voice('sine', f * 2.003, t, long * 0.55, 0.36 * v);
    voice('sine', f * 3.01, t, long * 0.25, 0.16 * v);
    hiss(t, 0.012, 2400, 'bandpass', 0.22 * v);
  };
  const pluck = (n, t, dur, v = 1) => { voice('triangle', midi(n), t, Math.max(0.24, dur), 0.8 * v, 3400); voice('sawtooth', midi(n), t, 0.09, 0.3 * v, 2600); };
  const bell = (n, t, dur, v = 1) => { voice('sine', midi(n), t, Math.max(0.9, dur * 2), 0.75 * v); voice('sine', midi(n) * 2.76, t, 0.5, 0.22 * v); voice('sine', midi(n) * 5.4, t, 0.2, 0.09 * v); };
  const brass = (n, t, dur, v = 1) => voice('sawtooth', midi(n), t, dur, 0.8 * v, 1900, { attack: 0.03, detune: 7 });
  const lead = (n, t, dur, v = 1) => voice('square', midi(n), t, dur, 0.5 * v, 3000);
  const soft = (n, t, dur, v = 1) => voice('triangle', midi(n), t, dur, 0.95 * v, 3000, { attack: 0.03 });
  const flute = (n, t, dur, v = 1) => { voice('sine', midi(n), t, dur, 0.95 * v, null, { attack: 0.04 }); hiss(t, 0.07, 3200, 'bandpass', 0.16 * v); };
  const INSTRUMENTS = { piano, pluck, bell, brass, lead, soft, flute };

  /** 적어 둔 곡을 schedule(칸, 시각, 칸 길이)로. arp: 화음을 펼쳐 치는 순서, pad: 받침 화음 악기 세기, swing: 뒷박을 늦추는 정도 */
  function tune({ bpm, chords, melody = [], play = 'lead', bass, bassTone = ['sawtooth', 1.4, 650], drums = {}, arp, arpTone = ['square', 0.3, 2200], pad = 0, stab, swing = 0, extra }) {
    const roots = chords.map((c) => { const [, r, q] = /^([A-G][#b]?-?\d)(.*)$/.exec(c); return [noteNum(r), Q[q || 'M']]; });
    const lines = melody.map(bar), order = arp?.trim().split(/\s+/);
    const [bt, bv, bf] = bassTone, bassRow = bass.trim().split(/\s+/);
    return {
      bpm, bars: chords.length,
      schedule(s, time, len) {
        const pos = s % 16, b = Math.floor(s / 16) % chords.length, [root, iv] = roots[b], t = time + (pos % 2 ? swing * len : 0);
        const hit = (row, f) => { const c = at(Array.isArray(row) ? row[b % row.length] : row, pos); if (c === 'x') f(1); else if (c === 'o') f(0.5); };
        hit(drums.kick, (v) => kick(t, 2.8 * v)); hit(drums.snare, (v) => snare(t, 2.1 * v)); hit(drums.hat, (v) => hat(t, false, 0.8 * v)); hit(drums.open, (v) => hat(t, true, 0.7 * v));
        hit(drums.tom, (v) => tom(t, 110 + (pos % 4) * 26, 2 * v)); hit(drums.brush, (v) => hiss(t, 0.09, 4200, 'bandpass', 0.55 * v)); hit(drums.clap, (v) => hiss(t, 0.09, 1300, 'bandpass', 1.7 * v));
        if (drums.crash && s % (16 * chords.length) === 0) crash(t);
        const n = bassRow[pos % bassRow.length];
        if (n !== '.' && n !== '-') { let k = 1; while (bassRow[pos + k] === '-') k++; voice(bt, midi(root + Number(n)), t, len * (k + 0.7), bv, bf); }
        if (order) { const a = order[pos % order.length]; if (a !== '.') voice(arpTone[0], midi(root + 24 + iv[a % 4] + (a > 3 ? 12 : 0)), t, len * (arpTone[3] ?? 0.9), arpTone[1], arpTone[2]); }
        if (pad && pos === 0) for (const i of iv) voice('sawtooth', midi(root + 24 + i), t, len * 16, pad, 900, { attack: 0.25, detune: 6 });
        if (stab) hit(stab.row, (v) => { for (const i of iv) INSTRUMENTS[stab.play](root + (stab.up ?? 24) + i, t, len * (stab.long ?? 1.5), (stab.v ?? 0.5) * v); });
        if (lines.length) playLine(lines, s, t, len, INSTRUMENTS[play]);
        extra?.({ pos, b, t, len, root, iv, s });
      },
    };
  }

  return {
    // 고공 요새: 첨단 기지를 뛰어다니는 빠른 전자음
    fortress: tune({ bpm: 146, chords: ['E2m', 'E2m', 'C2', 'D2', 'E2m', 'G2', 'A1m', 'B1'], bass: '0 . 0 12 . 0 . 0 0 . 0 12 . 10 7 .', arp: '0 2 4 2 1 2 5 2', pad: 0.12, play: 'brass',
      drums: { kick: 'x...x...x...x...', snare: '....x.......x..o', hat: 'x.xxx.xxx.xxx.xx', crash: true },
      melody: ['E5 - - - . . B4 - D5 - - - B4 - - -', 'G5 - - - F#5 - E5 - D5 - - - B4 - - -', 'E5 - - - . . G5 - C5 - - - - - . .', 'F#5 - - - A5 - - - F#5 - D5 - - - . .',
        'E5 - - - . . B4 - G5 - - - F#5 - E5 -', 'D5 - - - B5 - - - A5 - G5 - D5 - - -', 'C5 - E5 - A5 - - - G5 - E5 - C5 - - -', 'D#5 - - - F#5 - - - B5 - - - - - . .'] }),
    // 구름 위 하얀 섬: 맑은 종소리와 가벼운 박자
    cloud: tune({ bpm: 132, chords: ['G2M9', 'A2', 'B2m7', 'G2M9', 'E2m9', 'A2', 'D2M9', 'D2'], bass: '0 - - . . . 7 - 0 - - . 12 . 7 .', bassTone: ['triangle', 2.2, 700], arp: '0 1 2 3 4 3 2 1', arpTone: ['sine', 0.42, null, 1.8], play: 'bell',
      drums: { kick: 'x.....x.x.......', clap: '....x.......x...', hat: '..x...x...x...x.', brush: 'o.o.o.o.o.o.o.o.' },
      melody: ['F#5 - - - A5 - - - B5 - A5 - F#5 - - -', 'E5 - - - - - . . C#5 - E5 - A5 - - -', 'B5 - - - D6 - - - C#6 - B5 - A5 - F#5 -', 'G5 - - - - - . . F#5 - G5 - A5 - - -',
        'B5 - G5 - E5 - - - F#5 - G5 - B5 - - -', 'C#6 - - - A5 - - - E5 - - - . . . .', 'F#5 - A5 - D6 - - - C#6 - A5 - F#5 - - -', 'E5 - - - D5 - - - - - . . . . . .'] }),
    // 성벽: 류트와 큰북, 피리가 어울린 중세 행진
    rampart: tune({ bpm: 126, chords: ['D2m', 'C2', 'D2m', 'A1m', 'F2', 'C2', 'G1', 'A1s'], bass: '0 - - . 7 - . . 0 - - . 7 . 12 .', bassTone: ['triangle', 2.4, 500], play: 'flute', stab: { row: 'x...o.o.x...o.o.', play: 'pluck', v: 0.42 },
      drums: { tom: 'x..x..x.x..x.oxo', kick: 'x.......x.......', brush: '..o...o...o...o.' },
      melody: ['D5 - - E5 F5 - E5 - D5 - A4 - D5 - - -', 'C5 - - D5 E5 - D5 - C5 - G4 - C5 - - -', 'D5 - E5 - F5 - G5 - A5 - - - F5 - - -', 'E5 - - - C5 - - - A4 - - - . . . .',
        'A5 - - G5 F5 - G5 - A5 - C6 - A5 - - -', 'G5 - - F5 E5 - F5 - G5 - E5 - C5 - - -', 'B4 - D5 - G5 - - F5 D5 - B4 - G4 - - -', 'A4 - D5 - E5 - - - E5 - - - . . . .'] }),
    // 얼음묘지: 느린 종과 유령 같은 화음, 멀리서 우는 바람
    icegrave: tune({ bpm: 100, chords: ['A1m', 'F1M7', 'D2m7', 'E2', 'A1m', 'C2M7', 'B1d', 'E2'], bass: '0 - - - - - . . 0 - . 0 7 - . .', bassTone: ['sine', 3, null], arp: '0 . 2 . 3 . 5 . 6 . 5 . 3 . 2 .', arpTone: ['sine', 0.3, null, 2.6], pad: 0.16, play: 'bell',
      drums: { kick: 'x.....o.x.......', snare: '............o...', hat: '..o...o...o...o.', tom: ['................', '............x.x.'] },
      melody: ['E5 - - - - - A5 - - - G#5 - - - - -', 'A5 - - - C6 - - - B5 - A5 - E5 - - -', 'F5 - - - - - D5 - - - A5 - - - - -', 'G#5 - - - B5 - - - E5 - - - - - . .',
        'C6 - - - B5 - A5 - E5 - - - - - . .', 'G5 - - - E5 - - - B4 - - - C5 - - -', 'D5 - - - F5 - - - G#5 - - - B5 - - -', 'E5 - - - - - - - - - - - . . . .'],
      extra: ({ pos, b, t, len }) => { if (pos === 0 && b % 2 === 0) hiss(t, len * 26, 480 + b * 60, 'bandpass', 0.35); } }),
    // 전쟁터: 행진 북과 낮은 금관
    battlefield: tune({ bpm: 116, chords: ['C2m', 'C2m', 'Ab1', 'G1', 'C2m', 'F1m', 'Ab1', 'G1'], bass: '0 . . 0 0 . 0 . 0 . . 0 0 . 7 .', bassTone: ['sawtooth', 1.7, 420], play: 'brass', pad: 0.14,
      drums: { snare: ['x.ooxoooxxooxoxo', 'x.ooxoooxxxxxoxo'], kick: 'x...x...x...x...', tom: ['x.......x.......', 'x.......x...x.x.'], crash: true },
      melody: ['C4 - - - - - G4 - G4 - - - Eb4 - - -', 'D4 - - - C4 - - - G3 - - - - - . .', 'Ab4 - - - - - C5 - Bb4 - Ab4 - G4 - - -', 'G4 - - - - - - - F4 - Eb4 - D4 - - -',
        'C5 - - - - - G4 - Eb5 - - - D5 - C5 -', 'Ab4 - - - C5 - - - F5 - - - - - . .', 'Eb5 - - - D5 - C5 - Bb4 - - - Ab4 - - -', 'G4 - - - B4 - - - D5 - - - G5 - - -'] }),
    // 쇄빙선: 얼음을 깨는 무거운 박자와 뱃고동
    icebreaker: tune({ bpm: 122, chords: ['F#1m', 'D2', 'A1', 'E2', 'F#1m', 'D2', 'B1m', 'C#2'], bass: '0 . 0 . . 0 . 12 0 . 0 . . 7 . 10', bassTone: ['square', 1.3, 480], arp: '4 . 2 . 1 . 2 .', arpTone: ['triangle', 0.5, 2800, 1.4], play: 'soft', pad: 0.1,
      drums: { kick: 'x..x..x.x..x....', snare: '....x.......x...', hat: 'o.x.o.x.o.x.o.x.', tom: ['................', '..............xx'] },
      melody: ['F#5 - - - C#5 - - - E5 - F#5 - A5 - - -', 'F#5 - - - - - . . D5 - E5 - F#5 - - -', 'E5 - - - C#5 - - - A4 - C#5 - E5 - - -', 'B4 - - - - - - - E5 - D5 - C#5 - B4 -',
        'C#5 - - - F#5 - - - A5 - G#5 - F#5 - - -', 'A5 - - - F#5 - - - D5 - - - . . . .', 'D5 - F#5 - B5 - - - A5 - F#5 - D5 - - -', 'F5 - - - G#5 - - - C#6 - - - - - . .'],
      extra: ({ pos, b, t, len, root }) => { if (pos === 0 && b % 4 === 0) for (const k of [0, 7]) voice('sawtooth', midi(root + k), t, len * 14, 0.9, 320, { attack: 0.3, detune: 9 }); } }),
    // 대형쇼핑몰: 통통 튀는 보사노바
    mall: tune({ bpm: 134, chords: ['F2M7', 'D2m7', 'G2m7', 'C27', 'F2M7', 'A1m7', 'Bb1M7', 'C27'], bass: '0 - - 7 - . 12 . 0 - - 7 - . 7 .', bassTone: ['triangle', 2.3, 700], play: 'soft', stab: { row: 'x..x..x...x..x..', play: 'piano', v: 0.3, long: 1 },
      drums: { kick: 'x..ox..ox..ox..o', brush: 'x.xxx.xxx.xxx.xx', tom: '..............o.', clap: '...x..x....x..x.' },
      melody: ['A5 - - G5 - E5 - C5 - - E5 - G5 - - -', 'F5 - - E5 - D5 - A4 - - - - . . . .', 'Bb4 - D5 - F5 - - A5 - - G5 - F5 - D5 -', 'E5 - - - - G5 - Bb5 - - A5 - G5 - E5 -',
        'C6 - - A5 - G5 - E5 - - G5 - A5 - - -', 'G5 - - E5 - C5 - E5 - - - - . . . .', 'D5 - F5 - A5 - - C6 - - Bb5 - A5 - F5 -', 'G5 - - - E5 - - - C5 - - - . . . .'] }),
    // 리조트: 느긋한 바닷가 우쿨렐레
    resort: tune({ bpm: 112, chords: ['C2M7', 'A1m7', 'D2m7', 'G17', 'E2m7', 'A1m7', 'F1M7', 'G17'], bass: '0 - - . 7 - . . 0 - . 7 12 - 7 .', bassTone: ['triangle', 2.2, 620], play: 'pluck', stab: { row: 'x..x.x.xx..x.x.x', play: 'pluck', v: 0.26 },
      drums: { kick: 'x.....x.x.....x.', brush: 'x.x.x.x.x.x.x.x.', clap: '....x.......x...', tom: '..............o.' },
      melody: ['E5 - - G5 - - C6 - B5 - G5 - E5 - - -', 'C5 - E5 - A5 - - - G5 - - - . . . .', 'F5 - - A5 - - D6 - C6 - A5 - F5 - - -', 'G5 - - - B5 - A5 - G5 - - - . . . .',
        'G5 - - B5 - - E6 - D6 - B5 - G5 - - -', 'E5 - A5 - C6 - - - B5 - A5 - . . . .', 'A5 - - C6 - - A5 - G5 - F5 - E5 - - -', 'D5 - - - F5 - - - G5 - - - - - . .'] }),
    // 댐: 묵직하게 흐르는 물과 기계
    dam: tune({ bpm: 126, chords: ['D2m', 'A#1', 'F2', 'C2', 'D2m', 'G1m', 'A#1', 'A1'], bass: '0 . 0 0 . 0 12 . 0 . 0 0 . 7 10 .', bassTone: ['sawtooth', 1.3, 520], arp: '0 . 2 . 4 . 2 .', arpTone: ['triangle', 0.4, 2400, 1.2], play: 'lead', pad: 0.12,
      drums: { kick: 'x...x...x..xx...', snare: '....x.......x...', hat: 'x.xox.xox.xox.xo', tom: ['................', '............xxxx'] },
      melody: ['D5 - - - A5 - - - F5 - E5 - D5 - - -', 'F5 - - - D5 - - - A#4 - - - . . . .', 'A5 - - - C6 - - - A5 - G5 - F5 - - -', 'G5 - - - E5 - - - C5 - - - - - . .',
        'D5 - F5 - A5 - D6 - - - C6 - A5 - - -', 'A#5 - - - G5 - - - D5 - - - . . . .', 'F5 - A#5 - D6 - - - C6 - A#5 - A5 - - -', 'C#5 - E5 - A5 - - - - - - - . . . .'] }),
    // 마리나 베이 샌즈: 네온 빛 도시의 밤
    sands: tune({ bpm: 120, chords: ['D2M9', 'C#2m7', 'F#1m7', 'B1m7', 'E2m7', 'A17', 'D2M9', 'G1M7'], bass: '0 . 0 . 12 . 0 7 . 0 . 0 12 . 10 .', bassTone: ['sawtooth', 1.4, 800], arp: '0 2 3 5 3 2 4 3', arpTone: ['square', 0.18, 2600], pad: 0.12, play: 'lead', stab: { row: '...x..x.......x.', play: 'soft', v: 0.32 },
      drums: { kick: 'x...x...x...x...', clap: '....x.......x...', open: '..x...x...x...x.', hat: 'xoxoxoxoxoxoxoxo' },
      melody: ['F#5 - - - A5 - C#6 - - - B5 - A5 - - -', 'G#5 - - - E5 - - - C#5 - E5 - G#5 - - -', 'A5 - - - F#5 - - - E5 - C#5 - - - . .', 'D5 - F#5 - A5 - - - B5 - A5 - F#5 - - -',
        'G5 - - - B5 - D6 - - - C#6 - B5 - - -', 'A5 - - - G5 - E5 - C#5 - - - . . . .', 'F#5 - A5 - D6 - - - C#6 - A5 - F#5 - - -', 'E5 - - - D5 - - - B4 - D5 - - - . .'] }),
    // 미로: 태엽 장난감 같은 수수께끼 가락
    maze: tune({ bpm: 138, chords: ['A1m', 'E2', 'A1m', 'D2m', 'F1', 'D2m', 'B1d', 'E2'], bass: '0 . . . 7 . . . 0 . . . 12 . 7 .', bassTone: ['triangle', 2.4, 600], play: 'pluck', arp: '. . 1 . . . 2 .', arpTone: ['triangle', 0.7, 2600, 0.8],
      drums: { kick: 'x.......x.......', brush: '....x.......x...', hat: '..o...o...o...o.', tom: ['................', '..........x.x.x.'] },
      melody: ['A5 . C6 . B5 . A5 . E5 - - - C5 - - -', 'G#5 . B5 . A5 . G#5 . E5 - - - B4 - - -', 'C6 . E6 . D6 . C6 . A5 - - - E5 - - -', 'F5 . A5 . D6 - - - C6 . B5 . A5 - - -',
        'C6 . A5 . F5 . C5 . A4 - - - F5 - - -', 'D5 . F5 . A5 . F5 . D5 - - - . . . .', 'F5 . G#5 . B5 . D6 . B5 . G#5 . F5 - - -', 'E5 - - - G#5 - - - B5 - - - E6 - . .'],
      extra: ({ pos, t }) => { if (pos % 4 === 0) hiss(t, 0.015, 5200, 'bandpass', 0.9); } }),
    // 좀비 모드: 심장 박동과 불협화음
    zombie: tune({ bpm: 142, chords: ['E1m', 'E1m', 'F1', 'E1m', 'G1m', 'F#1d', 'F1', 'E1m'], bass: '0 0 . 0 0 . 0 . 0 0 . 0 1 . 0 .', bassTone: ['sawtooth', 1.8, 420], play: 'brass', pad: 0.18,
      drums: { kick: 'x..x....x..x....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.xxxx', tom: ['................', '............xxxx'], crash: true },
      melody: ['E4 - - - - - F4 - E4 - - - . . . .', 'B4 - - - Bb4 - - - A4 - G#4 - - - . .', 'C5 - - - - - B4 - F4 - - - . . . .', 'E4 - G4 - Bb4 - - - B4 - - - - - . .',
        'D5 - - - C#5 - - - Bb4 - - - G4 - - -', 'C5 - - - - - A4 - F#4 - - - . . . .', 'F5 - - - E5 - - - C5 - - - B4 - - -', 'E5 - - - - - - - D#5 - - - - - . .'],
      extra: ({ pos, b, t, len }) => { if (b % 2 === 1 && pos === 8) voice('sine', 1700, t, len * 7, 0.18, null, { attack: 0.2, detune: 60 }); if (pos === 0 && b === 4) hiss(t, 1.1, 300, 'bandpass', 1.6); } }),
    // 로비: 피아노 재즈. 걷는 베이스와 브러시, 뒷박을 늦춘 스윙
    lobby: tune({ bpm: 108, swing: 0.55, chords: ['D2m7', 'G17', 'C2M7', 'A17', 'D2m7', 'G17', 'C2M7', 'C2M7', 'F2M7', 'B1d', 'E2m7', 'A17', 'D2m7', 'G17', 'C2M7', 'A17'], bass: '0 - - . 4 - - . 7 - - . 9 - - .', bassTone: ['triangle', 2.6, 460], play: 'piano',
      stab: { row: '......x...x.....', play: 'piano', v: 0.42, long: 2.2 }, drums: { brush: 'x...x.o.x...x.o.', hat: '....o.......o...', kick: 'o.......o.......' },
      melody: ['. . F5 - A5 - C6 - B5 A5 - F5 - - - .', 'D5 - F5 - Ab5 - G5 - F5 - D5 - B4 - - -', 'E5 - - - G5 - B5 - A5 - G5 - E5 - - -', '. . C#5 - E5 - G5 - Bb5 - A5 - G5 - E5 -',
        'F5 - - - . . D5 - E5 F5 - A5 - - - -', 'G5 - F5 - D5 - B4 - Ab4 - B4 - D5 - - -', 'C5 - - - E5 - G5 - - - . . . . . .', '. . . . G5 - A5 - C6 - A5 - G5 - E5 -',
        'A5 - - - C6 - E6 - D6 - C6 - A5 - - -', 'F5 - A5 - D6 - - - B5 - A5 - F5 - - -', 'G5 - - - B5 - D6 - B5 - G5 - E5 - - -', 'C#5 - E5 - G5 - - - Bb5 - A5 - G5 - - -',
        '. . F5 - A5 - C6 - E6 - D6 - C6 - A5 -', 'B5 - - - Ab5 - F5 - D5 - - - B4 - - -', 'C5 - E5 - G5 - B5 - - - - - . . . .', '. . . . . . . . E5 - G5 - Bb5 - A5 -'] }),
    // 도시: 느긋한 산책
    city: tune({ bpm: 92, swing: 0.3, chords: ['C2M9', 'A1m9', 'F2M7', 'G27', 'E2m7', 'A1m9', 'D2m7', 'G27'], bass: '0 - - . . . 0 . 7 - - . . 12 . .', bassTone: ['triangle', 2.4, 520], play: 'soft', stab: { row: '....x.....x.....', play: 'piano', v: 0.34, long: 3 },
      drums: { kick: 'x.....x...x.....', clap: '....o.......o...', hat: 'o.o.o.o.o.o.o.oo', brush: '..o...o...o...o.' },
      melody: ['E5 - - - G5 - - - B5 - A5 - G5 - - -', 'C5 - - - - - . . E5 - D5 - C5 - - -', 'A4 - C5 - E5 - - - G5 - - - E5 - - -', 'D5 - - - - - - - . . . . . . . .',
        'G5 - - - B5 - - - A5 - G5 - E5 - - -', 'C5 - E5 - G5 - - - E5 - - - . . . .', 'F5 - - - E5 - D5 - C5 - - - A4 - - -', 'B4 - - - D5 - - - - - - - . . . .'] }),
  };
}
