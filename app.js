(() => {
  'use strict';

  // Each tier places its accidentals in the gaps on the physical row above.
  const codes = [
    'KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH',
    'KeyN', 'KeyJ', 'KeyM', 'Comma', 'KeyL', 'Period', 'Semicolon', 'Slash',
    'KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'Digit4', 'KeyR',
    'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI', 'Digit9',
    'KeyO', 'Digit0', 'KeyP', 'Minus', 'BracketLeft'
  ];
  const punctuation = {Comma:',', Period:'.', Semicolon:';', Slash:'/', Minus:'-', BracketLeft:'['};
  const bindings = new Map(codes.map((code, i) => [code, i + 60]));
  const keyLabels = new Map(codes.map((code, i) => [i + 60, punctuation[code] || code.replace(/^(Key|Digit)/, '')]));
  const pitches = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const noteName = midi => pitches[midi % 12] + (Math.floor(midi / 12) - 1);
  const instruments = Object.keys(window.PianoAudio.patches);
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('overtone.studio') || '{}') || {}; } catch {}
  const settings = {
    instrument: 'grand',
    dark: saved.dark !== false,
    volume: Number.isFinite(saved.volume) ? Math.min(100, Math.max(0, saved.volume)) : 75,
    labels: saved.labels !== false
  };
  function save() {
    try { localStorage.setItem('overtone.studio', JSON.stringify({dark: settings.dark, volume: settings.volume, labels: settings.labels})); } catch {}
  }

  const themeToggle = document.getElementById('dark-mode');
  function applyTheme() {
    document.documentElement.dataset.theme = settings.dark ? 'dark' : 'light';
    themeToggle.checked = settings.dark;
    document.querySelector('meta[name="theme-color"]').content =
      getComputedStyle(document.documentElement).getPropertyValue('--stage').trim();
  }
  applyTheme();
  const held = new Map();
  const sources = new Map();
  const sound = window.PianoAudio.create();
  const keys = window.PianoKeyboard.create(document.getElementById('piano'), {onPress:press, onRelease:release});
  const readout = document.getElementById('readout');
  const announcement = document.getElementById('announcement');
  const panel = document.getElementById('controls');
  const instrument = document.getElementById('instrument');
  for (const id of instruments) instrument.add(new Option(window.PianoAudio.patches[id].name, id));
  const volume = document.getElementById('volume');
  const sustain = document.getElementById('sustain');
  const demo = document.getElementById('demo');
  let returnFocus = null;
  let pedalHeld = false;
  let pedalLatched = false;
  let stopDemo = null;
  let hostPaused = false;
  setInstrument(settings.instrument);
  setVolume(settings.volume);
  keys.setMapping(settings.labels ? keyLabels : new Map());

  function unlock() {
    sound.unlock().then(ok => {
      if (!ok) announcement.textContent = 'Audio is unavailable.';
    }).catch(() => { announcement.textContent = 'Audio is unavailable.'; });
  }

  function updateReadout() {
    readout.textContent = [...held.keys()].sort((a, b) => a - b).map(noteName).join(' · ') || 'Ready to play';
  }

  function press(midi, source, velocity = .82) {
    if (hostPaused || document.hidden || !keyLabels.has(midi)) return;
    const previous = sources.get(source);
    if (previous?.midi === midi) return;
    if (previous) release(previous.midi, source);
    if (!String(source).startsWith('demo-')) unlock();

    // Different attacks on one pitch own different trails. Only the physical
    // key and damper are shared between a laptop key, touch, mouse or demo.
    sources.set(source, {midi, trail: keys.beginTrail(midi)});
    held.set(midi, (held.get(midi) || 0) + 1);
    keys.setActive(midi, true);
    sound.noteOn(midi, velocity);
    updateReadout();
  }
  function release(midi, source) {
    const strike = sources.get(source);
    if (strike?.midi !== midi) return;
    sources.delete(source);
    keys.endTrail(strike.trail);
    const remaining = held.get(midi) - 1;
    if (remaining) held.set(midi, remaining);
    else {
      held.delete(midi);
      sound.noteOff(midi);
      keys.setActive(midi, false);
    }
    updateReadout();
  }

  function setInstrument(value) {
    settings.instrument = value;
    instrument.value = value;
    sound.setInstrument(value);
  }
  function setVolume(value) {
    settings.volume = Math.min(100, Math.max(0, value));
    volume.value = settings.volume;
    document.getElementById('volume-level').textContent = settings.volume + '%';
    sound.setVolume(settings.volume / 100);
  }
  function updatePedal() {
    sustain.setAttribute('aria-pressed', String(pedalLatched));
    sustain.classList.toggle('pedal-held', pedalHeld);
    sound.setSustain(pedalHeld || pedalLatched);
  }
  function togglePanel() {
    if (panel.inert) {
      returnFocus = document.activeElement;
      panel.inert = false;
      panel.focus({preventScroll:true});
    } else {
      const restore = panel.contains(document.activeElement);
      panel.inert = true;
      if (restore) returnFocus?.focus({preventScroll:true});
    }
  }
  function showDemoState() {
    demo.classList.toggle('playing', Boolean(stopDemo));
    document.getElementById('demo-text').textContent = stopDemo ? 'Stop demo' : 'Play demo';
  }
  function endDemo() {
    stopDemo?.();
    stopDemo = null;
    showDemoState();
  }
  function toggleDemo() {
    if (stopDemo) return endDemo();
    if (hostPaused || document.hidden) return;
    unlock();
    stopDemo = window.PianoDemo.start({onPress:press, onRelease:release});
    showDemoState();
  }
  document.getElementById('close-controls').addEventListener('click', togglePanel);
  demo.addEventListener('click', toggleDemo);
  themeToggle.addEventListener('change', () => {
    settings.dark = themeToggle.checked;
    applyTheme();
    keys.refreshTheme();
    save();
  });
  sustain.addEventListener('click', () => {
    pedalLatched = !pedalLatched;
    updatePedal();
  });
  volume.addEventListener('input', () => { setVolume(volume.valueAsNumber); save(); });
  let pointerSelecting = false;
  instrument.addEventListener('pointerdown', () => { pointerSelecting = true; });
  instrument.addEventListener('keydown', () => { pointerSelecting = false; });
  instrument.addEventListener('change', () => {
    setInstrument(instrument.value);
    if (pointerSelecting) panel.focus({preventScroll:true});
  });
  // A mouse adjustment should leave the laptop keyboard ready to play.
  panel.addEventListener('click', event => {
    if (event.detail && !panel.inert && event.target.closest('button, input[type="range"]')) {
      panel.focus({preventScroll:true});
    }
  });
  function releaseManual() {
    for (const [source, strike] of sources) {
      if (!String(source).startsWith('demo-')) release(strike.midi, source);
    }
    pedalHeld = false;
    updatePedal();
  }

  // Secondary controls stay on unused keys so the instrument can occupy the
  // whole window. The laptop notes always retain their physical QWERTY codes.
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    if (hostPaused || document.hidden) return;
    const code = event.code;
    if (code === 'KeyK' && event.shiftKey) {
      event.preventDefault();
      if (!event.repeat) togglePanel();
      return;
    }
    if (code === 'Escape' && !panel.inert) {
      event.preventDefault();
      if (!event.repeat) togglePanel();
      return;
    }
    // Let focused controls retain their native typing and activation keys.
    if (event.target === instrument ||
        (panel.contains(event.target) && event.target !== panel &&
         ['Space','Enter','NumpadEnter','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(code))) return;
    if (bindings.has(code)) {
      event.preventDefault();
      if (!event.repeat) press(bindings.get(code), code);
      return;
    }
    if (code === 'Space') {
      event.preventDefault();
      if (!event.repeat) { pedalHeld = true; updatePedal(); }
      return;
    }
    if (event.repeat) return;
    switch (code) {
      case 'KeyF':
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen?.().catch(() => {});
        break;
      case 'Enter':
        toggleDemo();
        break;
      case 'Escape':
        endDemo();
        break;
      case 'ArrowLeft': keys.rotateView(-1); break;
      case 'ArrowRight': keys.rotateView(1); break;
      case 'Home': keys.resetView(); break;
      case 'ArrowUp':
      case 'ArrowDown':
        setVolume(settings.volume + (code === 'ArrowUp' ? 5 : -5));
        announcement.textContent = 'Volume ' + settings.volume + ' percent';
        save();
        break;
      case 'Digit1':
        setInstrument(instruments[(instruments.indexOf(settings.instrument) + 1) % instruments.length]);
        announcement.textContent = window.PianoAudio.patches[settings.instrument].name;
        break;
      case 'Backquote':
        settings.labels = !settings.labels;
        keys.setMapping(settings.labels ? keyLabels : new Map());
        save();
        break;
      default: return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', event => {
    if (event.code === 'Space' && pedalHeld) { pedalHeld = false; updatePedal(); }
    if (bindings.has(event.code)) release(bindings.get(event.code), event.code);
  });
  window.addEventListener('blur', releaseManual);
  function updatePlaybackState() {
    const paused = hostPaused || document.hidden;
    if (paused) {
      endDemo();
      releaseManual();
      sound.allOff();
    }
    keys.setPaused(paused);
  }
  document.addEventListener('visibilitychange', updatePlaybackState);
  if (document.hidden) updatePlaybackState();
  window.livelyWallpaperPlaybackChanged = data => {
    let state;
    try { state = typeof data === 'string' ? JSON.parse(data) : data; } catch { return; }
    if (typeof state?.IsPaused !== 'boolean') return;
    hostPaused = state.IsPaused;
    updatePlaybackState();
  };
})();
