# Overtone

A playable three-octave piano and live wallpaper, built with HTML, CSS, JavaScript, Three.js and the Web Audio API. Open `index.html` in a desktop browser to play. All models, sounds, fonts and scripts are included locally.

## Use as a Windows wallpaper

Drag `Overtone-Lively.zip` into Lively Wallpaper. Enable **Settings → Wallpaper → Interaction → Wallpaper Input → Keyboard** for laptop-key input. Both the wallpaper and the browser version open directly to the edge-to-edge instrument.

Click, tap or play from your laptop. Each strike starts a glowing block that streams upward while you hold the key. Releasing the key frees the lower end. The entire block travels out through the top of the screen. Repeated strikes on the same pitch each produce their own block. The scene rests once the last block leaves. **Space** operates the sustain pedal independently of the visuals.

Drag beside the keyboard or use **Left / Right** to rotate it. **Home** restores the starting view. In a browser, **F** toggles native fullscreen.

Each session opens with **Grand piano**. Press **Shift + K** to show or hide the controls in the bottom-right corner. The panel lets you play or stop the demo, switch instruments, adjust volume, and latch sustain. Latched sustain stays on when you close the panel or release Space. **Escape** closes the panel while the music continues.

[Lively wallpaper import](https://github.com/lively-community/lively/wiki/Lively-Wallpaper-File) · [Lively keyboard interaction](https://github.com/lively-community/lively/wiki/Web-Guide-IV-:-Interaction)

## Laptop layout

Every pitch has its own physical US-QWERTY key. Hold multiple keys to play a chord. The keytops show their laptop bindings. The key to the left of **1** toggles those labels.

| Octave | C | C♯ | D | D♯ | E | F | F♯ | G | G♯ | A | A♯ | B |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 4 | Z | S | X | D | C | V | G | B | H | N | J | M |
| 5 | , | L | . | ; | / | Q | 2 | W | 3 | E | 4 | R |
| 6 | T | 6 | Y | 7 | U | I | 9 | O | 0 | P | - | [ |

**Up / Down** adjusts volume. **1** cycles the grand, felt and electric piano sounds. **Enter** starts or stops the original demo, and **Escape** stops it. When a piano key has keyboard focus, **Left / Right** selects a pitch and holding **Enter** plays it.

## Model and sound

The [piano-gl](https://github.com/dr-inf/piano-gl) key meshes by Florian Krohs supply the individual white and black keys. The adapted keyboard-only model is in `models/keyboard.glb`. The matching embedded copy allows direct local-file playback. The model and Three.js licenses are included in `models` and `vendor`.

The grand and felt instruments use Alexander Holm's Salamander Grand Piano recordings. The electric piano uses a synthesized tine sound. Recording credits and license details are in `audio-assets/CREDITS.txt`. The `fonts` directory includes the licenses for Instrument Sans and IBM Plex Mono.
