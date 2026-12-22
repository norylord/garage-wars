export type SoundName = 'step' | 'pick' | 'drop' | 'putBack' | 'install' | 'cash' | 'fail' | 'push' | 'fall' | 'steal' | 'break' | 'alarm' | 'camera' | 'sign' | 'crash' | 'wheelOff' | 'fly' | 'splat' | 'trap' | 'lock' | 'horn' | 'limoSoon' | 'limoLive' | 'hook' | 'unhook' | 'win' | 'roundStart' | 'roundEnd' | 'tick' | 'click'
  | 'check' | 'checkFail' | 'safeOpen' | 'boom' | 'spray' | 'glue' | 'phone' | 'powerOff' | 'powerOn'
  | 'coins' | 'raceSoon' | 'gate' | 'vip' | 'paint' | 'magnet' | 'nails' | 'cuffs' | 'contract'
  | 'owl' | 'thunder' | 'skunk' | 'upgrade';
export type LoopName = 'engine' | 'skid' | 'repair' | 'siren' | 'rats' | 'nitro' | 'forest' | 'rain' | 'crickets' | 'dial';
export interface Place { volume: number; pan: number }

const tau = 2 * Math.PI;
const clamp = (x: number, min: number, max: number) =>
  Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : min;
const jitter = (width: number) => 1 + (Math.random() * 2 - 1) * width;

interface Instrument {
  tone(hz: number, endHz: number, length: number, level: number, at?: number, wave?: OscillatorType): void;
  dust(hz: number, endHz: number, length: number, level: number, at?: number): void;
  brass(notes: number[], beat: number): void;
}

const score: Record<SoundName, (i: Instrument) => void> = {
  step: ({ dust, tone }) => { dust(620, 220, .07, .16); tone(95, 55, .065, .09); },
  pick: ({ tone }) => { tone(330, 470, .065, .11); tone(655, 665, .11, .073, .045); },
  drop: ({ tone, dust }) => { dust(1400, 340, .07, .19); tone(167, 95, .14, .16); tone(330, 240, .08, .08, .105); },
  putBack: ({ tone }) => { tone(520, 335, .07, .12); tone(260, 210, .08, .1, .073); },
  install: ({ dust, tone }) => { dust(2100, 680, .08, .21); tone(392, 392, .1, .13, .065); tone(587, 587, .18, .12, .13); },
  cash: ({ dust, tone }) => {
    dust(1550, 420, .13, .28); tone(190, 85, .08, .16);
    tone(988, 986, .38, .16, .08, 'sine'); tone(1556, 1550, .23, .066, .08, 'sine');
    dust(2200, 800, .055, .14, .22);
  },
  fail: ({ tone }) => { tone(246, 210, .13, .16); tone(185, 125, .27, .17, .14); },
  push: ({ dust, tone }) => { dust(520, 1150, .09, .24); tone(156, 62, .12, .18, .046); },
  fall: ({ tone, dust }) => { tone(430, 95, .21, .14); dust(740, 180, .17, .28, .18); tone(99, 46, .18, .21, .18); },
  steal: ({ tone }) => { tone(300, 455, .09, .13); tone(415, 700, .16, .115, .085); },
  break: ({ dust, tone }) => { dust(2600, 610, .14, .34); tone(660, 322, .08, .11); dust(1340, 410, .11, .23, .085); },
  alarm: ({ brass }) => brass([622, 466, 622, 466], .125),
  camera: ({ tone }) => { tone(880, 880, .055, .1, 0, 'sine'); tone(659, 659, .11, .12, .08, 'sine'); },
  sign: ({ tone, dust }) => { tone(185, 255, .13, .1, 0, 'sawtooth'); dust(830, 420, .065, .22, .13); },
  crash: ({ dust, tone }) => { tone(132, 43, .32, .36); dust(2300, 260, .32, .48); dust(3200, 1150, .17, .21, .105); },
  wheelOff: ({ tone }) => { tone(470, 190, .16, .17); tone(200, 80, .18, .16, .16); tone(160, 92, .1, .09, .36); },
  fly: ({ tone, dust }) => { tone(270, 940, .29, .13, 0, 'sine'); tone(940, 300, .24, .085, .28, 'sine'); dust(600, 1500, .4, .11); },
  splat: ({ dust, tone }) => { dust(1400, 190, .18, .34); tone(200, 52, .15, .19); tone(320, 100, .09, .095, .08); },
  trap: ({ dust, tone }) => { dust(2600, 480, .085, .38); tone(610, 245, .19, .16); },
  lock: ({ tone, dust }) => { tone(375, 315, .055, .13); dust(1800, 440, .045, .18, .075); tone(181, 145, .08, .14, .075); },
  horn: ({ tone }) => { tone(196, 194, .38, .16, 0, 'sawtooth'); tone(247, 245, .35, .11, .013, 'sawtooth'); },
  limoSoon: ({ brass }) => brass([294, 370, 440], .155),
  limoLive: ({ brass }) => brass([294, 370, 440, 587, 554, 587], .155),
  hook: ({ tone, dust }) => { dust(1800, 730, .055, .19); tone(296, 147, .14, .17, .03); },
  unhook: ({ tone, dust }) => { tone(147, 330, .11, .15); dust(1700, 870, .06, .16, .09); },
  win: ({ brass }) => brass([349, 440, 523, 698, 587, 698], .128),
  roundStart: ({ brass }) => brass([262, 392, 523], .12),
  roundEnd: ({ brass }) => brass([523, 392, 330, 262], .17),
  tick: ({ tone }) => tone(620, 480, .048, .086),
  click: ({ tone, dust }) => { tone(420, 290, .038, .074); dust(1150, 720, .026, .085); },
  check: ({ tone, dust }) => {
    dust(1740, 620, .035, .14); tone(610, 600, .1, .12); tone(914, 910, .18, .09, .018, 'sine');
  },
  checkFail: ({ dust, tone }) => {
    dust(620, 1600, .13, .23); dust(1340, 370, .14, .2, .09); tone(148, 105, .11, .09, .15);
  },
  safeOpen: ({ tone, dust }) => {
    dust(1700, 520, .075, .23); tone(247, 124, .16, .19, .05);
    dust(430, 880, .31, .23, .14); tone(94, 58, .24, .24, .39);
  },
  boom: ({ dust, tone }) => {
    dust(2470, 210, .24, .38); tone(178, 48, .34, .33); tone(91, 62, .21, .12, .13);
  },
  spray: ({ dust, tone }) => {
    tone(224, 137, .046, .085); dust(870, 2350, .23, .32, .018); dust(1880, 1100, .22, .21, .11);
  },
  glue: ({ tone, dust }) => {
    tone(116, 338, .095, .2); tone(290, 67, .105, .18, .075); dust(850, 300, .06, .12, .08);
  },
  phone: ({ tone }) => {
    for (const at of [0, .36]) {
      tone(425, 425, .25, .16, at); tone(450, 450, .25, .1, at, 'sine');
    }
  },
  powerOff: ({ tone, dust }) => {
    dust(1740, 750, .06, .14); tone(310, 62, .44, .17, .01, 'sawtooth'); tone(153, 43, .47, .12);
  },
  powerOn: ({ tone, dust }) => {
    dust(1060, 1650, .07, .16); tone(72, 254, .24, .18); tone(381, 383, .23, .14, .21);
  },
  coins: ({ tone, dust }) => {
    [790, 1030, 845, 945, 730].forEach((f, i) => {
      const at = i * .084 - i * i * .003;
      dust(2240, 720, .046, .12, at); tone(f, f * .99, .15, .12 - i * .012, at, 'sine');
    });
  },
  raceSoon: ({ brass }) => brass([262, 262, 392, 523], .135),
  gate: ({ tone }) => { tone(587, 587, .12, .13); tone(880, 875, .21, .105, .06, 'sine'); },
  vip: ({ tone }) => {
    [220, 330, 415, 494, 622].forEach((f, i) => tone(f * .993, f, .47, .105, i * .043));
  },
  paint: ({ dust, tone }) => {
    dust(1210, 205, .14, .31); tone(172, 65, .12, .18); tone(275, 113, .09, .1, .065);
  },
  magnet: ({ tone }) => {
    tone(138, 370, .27, .16); tone(208, 555, .27, .1); tone(730, 690, .15, .075, .24, 'sine');
  },
  nails: ({ dust, tone }) => {
    [650, 914, 720, 1090].forEach((f, i) => {
      const at = i * .054;
      dust(2150, 930, .04, .13, at); tone(f, f * .88, .082, .082, at);
    });
  },
  cuffs: ({ dust, tone }) => {
    dust(1960, 650, .062, .23); dust(2100, 860, .05, .2, .08);
    tone(797, 1020, .18, .14, .16, 'sine'); tone(1030, 865, .13, .09, .29, 'sine');
  },
  contract: ({ dust, tone }) => {
    dust(1450, 760, .14, .24); dust(1930, 1230, .09, .16, .09); tone(190, 85, .13, .2, .21);
  },
  owl: ({ tone }) => {
    tone(298, 237, .31, .18, 0, 'sine'); tone(268, 215, .49, .19, .39, 'sine');
    tone(535, 430, .35, .038, .4, 'sine');
  },
  thunder: ({ dust, tone }) => {
    dust(890, 130, .45, .34); tone(99, 44, .73, .22);
    dust(360, 93, .49, .27, .25); tone(65, 38, .52, .16, .4);
  },
  skunk: ({ tone, dust }) => {
    tone(122, 74, .23, .14, 0, 'sawtooth'); dust(470, 240, .24, .2);
    tone(90, 53, .24, .13, .15, 'sawtooth');
  },
  upgrade: ({ brass, tone }) => {
    brass([330, 415, 494, 659], .09); tone(988, 986, .27, .075, .29, 'sine');
  },
};

interface Voice {
  gain: GainNode;
  pan: StereoPannerNode;
  sources: Set<AudioScheduledSourceNode>;
}

interface Machine {
  name: LoopName;
  source: AudioBufferSourceNode;
  voice: Voice;
  lease: AudioParam;
  expires: number;
}

// Single-channel, band-limited in practice by the output filter. The short
// engine recording contains four unequal exhaust strokes per firing cycle.
const periods: Record<LoopName, number> = {
  engine: .125, skid: 1, repair: .84, siren: 1.5, rats: 2, nitro: 1, forest: 8, rain: 3, crickets: 3.6, dial: .72,
};
const levels: Record<LoopName, number> = {
  engine: .17, skid: .14, repair: .19, siren: .12, rats: .12, nitro: .19, forest: .058, rain: .095, crickets: .071, dial: .16,
};

function texture(ctx: AudioContext, name: LoopName): AudioBuffer {
  const hz = 16000, duration = periods[name];
  const buf = ctx.createBuffer(1, Math.round(hz * duration), hz);
  const samples = buf.getChannelData(0);
  let low = 0, slower = 0;
  for (let n = 0; n < samples.length; n++) {
    const t = n / hz, phase = t / duration, white = Math.random() * 2 - 1;
    low += .24 * (white - low);
    slower += .044 * (low - slower);
    let s = 0;
    switch (name) {
      case 'engine': {
        const stroke = (phase * 4) % 1;
        s = (.84 + .16 * Math.cos(tau * phase)) * Math.exp(-3.3 * stroke)
          * (Math.sin(tau * stroke) + .55 * Math.sin(tau * 3 * stroke))
          + .22 * Math.sin(tau * phase * 7);
        break;
      }
      case 'repair': {
        const tooth = Math.max(0, t - .27) % .042;
        s = .65 * Math.exp(-24 * t) * (Math.sin(tau * 824 * t) + .45 * Math.sin(tau * 1432 * t));
        if (t > .27 && t < .55) s += Math.exp(-95 * tooth) * (.8 * white + .38 * Math.sin(4400 * tooth));
        break;
      }
      case 'siren':
        s = .7 * Math.sin(tau * 440 * t - 120 * Math.cos(tau * phase));
        break;
      case 'skid':
        s = low + .47 * Math.sin(tau * 570 * t + 5 * Math.sin(tau * 29 * t) + low);
        break;
      case 'nitro':
        s = 1.6 * low - slower + .14 * Math.sin(tau * 96 * t);
        break;
      case 'rain':
        s = (1.55 * low + .18 * white + .55 * slower) * (.87 + .13 * Math.sin(tau * phase));
        break;
      case 'crickets': {
        const chirp = t % .9, pulse = chirp % .066;
        if (chirp < .264) s = .44 * Math.sin(Math.PI * pulse / .066) ** 2
          * Math.sin(tau * 1670 * t + .8 * Math.sin(tau * 48 * t));
        break;
      }
      case 'dial': {
        const tooth = t % .24;
        s = Math.min(1, tooth / .003) * Math.exp(-85 * tooth)
          * (.62 * low + .46 * Math.sin(tau * (t < .24 ? 698 : 512) * tooth));
        break;
      }
      case 'rats':
      case 'forest': {
        const forest = name === 'forest';
        s = forest ? slower * (1.3 + .6 * Math.sin(tau * phase)) : low * .23;
        const call = forest ? t - 4.7 : t - .48;
        if (call > 0 && call < .32) {
          const u = call % .16;
          s += (forest ? .25 : .48) * Math.sin(Math.PI * u / .16) ** 2
            * Math.sin(tau * ((forest ? 1380 : 840) * u + 2200 * u * u));
        }
        break;
      }
    }
    samples[n] = s * Math.min(1, n / 50, (samples.length - 1 - n) / 50);
  }
  return buf;
}

export function createAudio() {
  let ctx: AudioContext | undefined, master: GainNode, noise: AudioBuffer;
  let muted = false, volume = 1;
  const level = () => muted ? 0 : .78 * volume;
  const voices = new Set<Voice>();
  const machines = new Map<string, Machine>();
  const buffers = new Map<LoopName, AudioBuffer>();
  const played = new Map<SoundName, number>();

  function unlock() {
    try {
      if (!ctx) {
        const Ctor = globalThis.AudioContext ??
          (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        const c = new Ctor();
        const filter = c.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 3400;
        filter.Q.value = .6;
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 10;
        comp.ratio.value = 5;
        master = c.createGain();
        master.gain.value = level();
        filter.connect(comp).connect(master).connect(c.destination);
        noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        bus = filter;
        ctx = c;
        c.onstatechange = () => {
          if (c.state === 'running') return;
          machines.clear();
          for (const voice of voices) {
            voice.gain.disconnect();
            for (const src of voice.sources) src.stop();
          }
        };
      }
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    } catch { /* Audio may be unavailable in the host. */ }
  }

  let bus: AudioNode;
  function makeVoice(c: AudioContext, volume: number, pan: number): Voice {
    const v: Voice = { gain: c.createGain(), pan: c.createStereoPanner(), sources: new Set() };
    v.gain.gain.value = volume;
    v.pan.pan.value = clamp(pan, -1, 1);
    v.gain.connect(v.pan).connect(bus);
    voices.add(v);
    return v;
  }

  function track(v: Voice, src: AudioScheduledSourceNode, nodes: AudioNode[], ended?: () => void) {
    v.sources.add(src);
    src.onended = () => {
      src.disconnect();
      for (const node of nodes) node.disconnect();
      v.sources.delete(src);
      if (!v.sources.size) {
        v.gain.disconnect();
        v.pan.disconnect();
        voices.delete(v);
      }
      ended?.();
    };
  }

  function play(name: SoundName, place: Place = { volume: 1, pan: 0 }) {
    const c = ctx;
    if (!c || c.state !== 'running' || voices.size >= 24 || place.volume <= 0) return;
    const now = c.currentTime;
    if (now - (played.get(name) ?? -Infinity) < (name === 'step' ? .075 : .045)) return;
    played.set(name, now);
    const v = makeVoice(c, clamp(place.volume, 0, 1) * jitter(.085), place.pan);
    const pitch = jitter(.045);
    function envelope(at: number, len: number, level: number) {
      const env = c!.createGain();
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(level, at + .005);
      env.gain.exponentialRampToValueAtTime(.0001, at + len);
      env.gain.linearRampToValueAtTime(0, at + len + .005);
      env.connect(v.gain);
      return env;
    }
    const tone: Instrument['tone'] = (hz, end, len, level, delay = 0, wave = 'triangle') => {
      const at = now + delay, osc = c.createOscillator(), env = envelope(at, len, level);
      osc.type = wave;
      osc.frequency.setValueAtTime(hz * pitch, at);
      osc.frequency.exponentialRampToValueAtTime(end * pitch, at + len);
      osc.connect(env);
      track(v, osc, [env]);
      osc.start(at);
      osc.stop(at + len + .006);
    };
    const dust: Instrument['dust'] = (hz, end, len, level, delay = 0) => {
      const at = now + delay, src = c.createBufferSource(), filter = c.createBiquadFilter();
      const env = envelope(at, len, level);
      src.buffer = noise;
      filter.type = 'bandpass';
      filter.Q.value = .8;
      filter.frequency.setValueAtTime(hz * pitch, at);
      filter.frequency.exponentialRampToValueAtTime(end * pitch, at + len);
      src.connect(filter).connect(env);
      track(v, src, [filter, env]);
      src.start(at, Math.random() * .5);
      src.stop(at + len + .006);
    };
    score[name]({ tone, dust, brass(notes, beat) {
      notes.forEach((f, index) => {
        const len = index === notes.length - 1 ? beat * 2.7 : beat * 1.35;
        tone(f * .985, f, len, .21, index * beat, 'sawtooth');
        tone(f / 2, f / 2, len, .12, index * beat);
      });
    } });
  }

  function loop(id: string, name: LoopName, place: Place, rate = .5) {
    const c = ctx;
    if (!c || c.state !== 'running') return;
    const now = c.currentTime, r = clamp(rate, 0, 1);
    let m = machines.get(id);
    if (m && (m.name !== name || m.expires <= now)) {
      if (m.expires > now) {
        m.lease.cancelScheduledValues(now);
        m.lease.setTargetAtTime(0, now, .009);
        m.source.stop(now + .06);
      }
      machines.delete(id);
      m = undefined;
    }
    const speed = name === 'engine' ? .87 + r * 2.7 : name === 'skid' ? .7 + r * .8 : 1;
    const level = levels[name] * clamp(place.volume, 0, 1) *
      (name === 'skid' ? r : name === 'engine' ? .7 + .3 * r : 1);
    if (!m) {
      if (voices.size >= 24 || !level) return;
      let buf = buffers.get(name);
      if (!buf) { buf = texture(c, name); buffers.set(name, buf); }
      const voice = makeVoice(c, 0, place.pan);
      const source = c.createBufferSource(), gate = c.createGain();
      source.buffer = buf;
      source.loop = true;
      source.playbackRate.value = speed;
      source.connect(gate).connect(voice.gain);
      m = { name, source, voice, lease: gate.gain, expires: 0 };
      machines.set(id, m);
      track(voice, source, [gate], () => {
        if (machines.get(id)?.source === source) machines.delete(id);
      });
      source.start(now, name === 'repair' ? 0 : Math.random() * buf.duration);
    }
    m.voice.gain.gain.setTargetAtTime(level, now, .023);
    m.voice.pan.pan.setTargetAtTime(clamp(place.pan, -1, 1), now, .025);
    m.source.playbackRate.setTargetAtTime(speed, now, .045);
    // Renew on the audio clock. Even a completely throttled JS thread
    // cannot keep this source audible beyond its last release envelope.
    m.expires = now + .2;
    m.lease.cancelScheduledValues(now);
    m.lease.setTargetAtTime(0, m.expires, .009);
    m.source.stop(m.expires + .075);
  }

  return { unlock, play, loop,
    get muted() { return muted; },
    set muted(value: boolean) {
      muted = value;
      if (ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, .018);
    },
    set volume(value: number) {
      volume = clamp(value, 0, 1);
      if (ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, .018);
    },
  };
}
