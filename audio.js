(() => {
  'use strict';

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const sampleBuffers = new Map();
  let decoding;

  // Recorded fundamental offsets in cents and peak levels for C4, E-flat4,
  // F-sharp4, A4, etc. Removing the source piano's stretch tuning keeps the
  // three octaves and their transposed neighbours on the same 440 Hz grid.
  const tuning = [-4, 0, -2.5, -1, 3.5, 5.5, 5, 6.5, 9.5, 7, 15, 11, 23];
  const peaks = [.233, .240, .183, .200, .199, .103, .219, .153, .215, .251, .240, .197, .206];
  const onset = [.0084, .0125, .0109, .0088, .0093, .0104, .0121, .0051, .0111, .0080, .0100, .0113, .0091];

  function prepareSamples() {
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (decoding || !Offline || !window.SalamanderSamples) return;
    const decoder = new Offline(2, 1, 44100);
    decoding = Promise.all(Object.entries(window.SalamanderSamples).map(async ([key, encoded]) => {
      try {
        const binary = atob(encoded);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
        sampleBuffers.set(Number(key), await decoder.decodeAudioData(bytes.buffer));
      } catch {
        // The corresponding pitch remains playable with the string synthesizer.
      }
    }));
  }

  function roomImpulse(context) {
    const length = Math.floor(context.sampleRate * 1.18);
    const buffer = context.createBuffer(2, length, context.sampleRate);
    let seed = 39053;
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let previous = 0;
      for (let i = 0; i < length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        previous = .42 * previous + .58 * (seed / 2147483648 - 1);
        data[i] = previous * (1 - i / length) ** 3;
      }
    }
    return buffer;
  }

  function create() {
    let context, bus, level;
    let volume = .75;
    let sustain = false;
    let instrument = 'grand';
    const held = new Map();
    const voices = new Set();
    prepareSamples();

    function unlock() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return Promise.resolve(false);
      if (!context) {
        context = new Audio({ latencyHint: 'interactive' });
        bus = context.createGain();
        level = context.createGain();
        level.gain.value = volume ** 1.5;
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -11;
        compressor.knee.value = 12;
        compressor.ratio.value = 3;
        compressor.attack.value = .008;
        compressor.release.value = .21;
        const room = context.createConvolver();
        room.buffer = roomImpulse(context);
        const roomLevel = context.createGain();
        roomLevel.gain.value = .105;
        bus.connect(room).connect(roomLevel).connect(compressor);
        bus.connect(compressor).connect(level).connect(context.destination);
      }
      if (context.state === 'running') return Promise.resolve(true);
      return context.resume().then(() => context.state === 'running', () => false);
    }

    function release(voice, duration) {
      const now = context.currentTime;
      const end = now + duration;
      if (end >= voice.end) return;
      voice.end = end;
      voice.gate.gain.cancelScheduledValues(now);
      voice.gate.gain.setTargetAtTime(0, now, duration / 5);
      voice.sources.forEach(source => source.stop(end));
    }

    function releaseKey(midi) {
      const voice = held.get(midi);
      if (!voice) return;
      held.delete(midi);
      if (sustain) voice.pedalled = true;
      else release(voice, voice.release);
    }

    function noteOn(midi, velocity = .76) {
      if (!context || !Number.isInteger(midi) || midi < 60 || midi > 95) return;
      const strike = clamp(Number(velocity) || 0, 0, 1);
      if (strike === 0) return releaseKey(midi);
      for (const previous of voices) {
        if (previous.midi === midi) release(previous, .09);
      }
      const now = context.currentTime;
      // Bound simultaneous voices even during rapid pedal glissandi.
      const sounding = [...voices].filter(voice => voice.end > now + .04);
      if (sounding.length >= 48) release(sounding[0], .025);

      const gate = context.createGain();
      gate.gain.setValueAtTime(0, now);
      gate.gain.linearRampToValueAtTime(1, now + .003);
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = .5;
      const cutoff = instrument === 'felt' ? 1050 + strike * 2750 : 3400 + strike * 13000;
      filter.frequency.value = Math.min(context.sampleRate * .47, cutoff);
      const pan = context.createStereoPanner ? context.createStereoPanner() : context.createGain();
      if (pan.pan) pan.pan.value = (midi - 76) / 100;
      filter.connect(gate).connect(pan).connect(bus);
      const voice = {
        midi, gate, sources: [], nodes: [gate, filter, pan], pedalled: false,
        end: Infinity, release: instrument === 'felt' ? .23 : .36
      };
      voices.add(voice);
      held.set(midi, voice);
      const rootIndex = Math.round((midi - 60) / 3);
      const root = 60 + 3 * rootIndex;
      const buffer = sampleBuffers.get(root);
      if (instrument !== 'electric' && buffer) {
        const sample = context.createBufferSource();
        const gain = context.createGain();
        sample.buffer = buffer;
        sample.playbackRate.value = 2 ** ((midi - root - tuning[rootIndex] / 100) / 12);
        const touch = strike ** 1.45 * (instrument === 'felt' ? 2.35 : 2.65);
        gain.gain.value = touch * (.20 / peaks[rootIndex]) ** .55;
        sample.connect(gain).connect(filter);
        voice.sources.push(sample);
        voice.nodes.push(gain);
        sample.start(now, Math.max(0, onset[rootIndex] - .004));
      } else {
        const frequency = 440 * 2 ** ((midi - 69) / 12);
        const electric = instrument === 'electric';
        const lifetime = electric ? 8.2 : 6.8;
        voice.end = now + lifetime;
        function partial(type, ratio, detune, amplitude, decay) {
          const oscillator = context.createOscillator();
          const envelope = context.createGain();
          oscillator.type = type;
          oscillator.frequency.value = frequency * ratio;
          oscillator.detune.value = detune;
          envelope.gain.setValueAtTime(amplitude * strike ** 1.35, now);
          envelope.gain.exponentialRampToValueAtTime(.00002, now + decay);
          oscillator.connect(envelope).connect(filter);
          voice.nodes.push(envelope);
          voice.sources.push(oscillator);
          oscillator.start(now);
          oscillator.stop(voice.end);
          return oscillator;
        }
        if (electric) {
          const tine = partial('sine', 1, 0, .44, lifetime);
          partial('sine', 2.001, -2, .09, 3.3);
          partial('sine', 3.008, 0, .085, 1.4);
          const mod = context.createOscillator();
          const index = context.createGain();
          mod.frequency.value = frequency * 3;
          index.gain.setValueAtTime(frequency * (.45 + .85 * strike), now);
          index.gain.exponentialRampToValueAtTime(.002, now + .85);
          mod.connect(index).connect(tine.frequency);
          voice.sources.push(mod);
          voice.nodes.push(index);
          mod.start(now);
          mod.stop(voice.end);
        } else {
          partial('triangle', 1, 0, .29, lifetime);
          partial('sine', 1, 2.2, .13, lifetime * .84);
          partial('sine', 2.001, 0, .14, 3.1);
          partial('sine', 3.003, 0, .08, 1.8);
          partial('sine', 5.009, 0, .035, .6);
        }
      }
      let unfinished = voice.sources.length;
      voice.sources.forEach(source => {
        source.onended = () => {
          source.disconnect();
          if (--unfinished > 0) return;
          voice.nodes.forEach(node => node.disconnect());
          voices.delete(voice);
          if (held.get(midi) === voice) held.delete(midi);
        };
      });
    }

    function setSustain(on) {
      sustain = Boolean(on);
      if (sustain) return;
      for (const voice of voices) {
        if (voice.pedalled) {
          release(voice, voice.release);
          voice.pedalled = false;
        }
      }
    }

    function allOff() {
      held.clear();
      voices.forEach(voice => {
        voice.pedalled = false;
        release(voice, .035);
      });
    }

    return {
      unlock, noteOn, noteOff: releaseKey, setSustain, allOff,
      setVolume(value) {
        if (!Number.isFinite(value)) return;
        volume = clamp(value, 0, 1);
        if (level) level.gain.setTargetAtTime(volume ** 1.5, context.currentTime, .012);
      },
      setInstrument(value) {
        if (['grand', 'felt', 'electric'].includes(value)) instrument = value;
      }
    };
  }

  // An original eight-measure nocturne, grouped by harmonic changes.
  // Each melody entry gives its onset in quarter notes, pitch, and length.
  const measures = [
    { chord: [60, 67, 71, 76], line: [[0, 79, 1.35], [1.5, 83, .43], [2, 81, .78], [3, 79, .86]] },
    { chord: [64, 71, 74, 78], line: [[.5, 78, .82], [1.5, 83, .4], [2, 86, 1.7]] },
    { chord: [65, 72, 76, 81], line: [[0, 88, 1.48], [1.75, 86, .22], [2, 84, .88], [3, 81, .72]] },
    { chord: [62, 69, 72, 77], line: [[.5, 84, .8], [1.5, 81, .4], [2, 77, 1.6]] },
    { chord: [69, 72, 76, 79], line: [[0, 84, 1.24], [1.5, 88, .38], [2, 91, 1.1], [3.5, 88, .36]] },
    { chord: [65, 72, 76, 79], line: [[0, 86, .88], [1, 84, .8], [2, 81, 1.18], [3.5, 79, .38]] },
    { chord: [67, 74, 77, 81], line: [[0, 83, 1.5], [1.75, 81, .21], [2, 79, .87], [3, 77, .88]] },
    { chord: [60, 67, 74, 76], line: [[.5, 76, .9], [1.5, 79, .4], [2, 84, 1.78]] }
  ];
  const beatMs = 740;
  const phraseLength = measures.length * 4 * beatMs;
  const score = [];
  function scoreNote(beat, pitch, duration, velocity) {
    const id = 'demo-' + score.length;
    score.push({ at: beat * beatMs, pitch, velocity, id, down: true });
    score.push({ at: (beat + duration) * beatMs, pitch, id, down: false });
  }
  measures.forEach(({ chord, line }, bar) => {
    // A lightly rolled opening chord, followed by a moving inner voice.
    [[0, 0, 2.8, .52], [.09, 1, 1.7, .46], [.18, 2, 1.55, .43],
      [.75, 3, .82, .49], [2.08, 1, 1.68, .45], [2.58, 2, .96, .42]]
      .forEach(([at, tone, length, velocity]) => scoreNote(bar * 4 + at, chord[tone], length, velocity));
    line.forEach(([at, pitch, length], index) => {
      scoreNote(bar * 4 + at + .035, pitch, length, index === 0 ? .78 : .68);
    });
  });
  score.sort((a, b) => a.at - b.at || Number(a.down) - Number(b.down));

  function start({ onPress, onRelease }) {
    const active = new Map();
    let playing = true, timer, index = 0, startTime = performance.now();
    function stop() {
      if (!playing) return;
      playing = false;
      clearTimeout(timer);
      active.forEach((pitch, id) => onRelease(pitch, id));
      active.clear();
    }
    function tick() {
      if (!playing) return;
      const now = performance.now();
      if (now - (startTime + score[index].at) > 800) {
        // A wallpaper host may freeze background timers. Resume at a measure
        // boundary instead of sounding every missed note in a single burst.
        active.forEach((pitch, id) => onRelease(pitch, id));
        active.clear();
        startTime = now;
        index = 0;
      }
      while (playing && startTime + score[index].at <= now + 1) {
        const event = score[index++];
        if (event.down) {
          active.set(event.id, event.pitch);
          onPress(event.pitch, event.id, event.velocity);
        } else {
          active.delete(event.id);
          onRelease(event.pitch, event.id);
        }
        if (index === score.length) {
          index = 0;
          startTime += phraseLength;
        }
      }
      if (playing) timer = setTimeout(tick, Math.max(1, startTime + score[index].at - performance.now()));
    }
    tick();
    return stop;
  }

  window.PianoAudio = { create };
  window.PianoDemo = { start };
})();
