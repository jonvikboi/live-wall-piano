# Overtone

Overtone is a playable 3D piano for your browser or Windows desktop. Its 36 keys span C4 through B6. Hold a chord and each pressed key lights up with a colored outline and halo. A matching note block rises against the sheet music, carrying its own soft halo as it leaves the key. Release the chord and the blocks drift offscreen. Strike a key twice and you can see both notes. Once the last block leaves, the scene rests.

![Overtone in dark mode with glowing notes rising from the piano](thumbnail.jpg)

## Play in a browser

1. Download and extract the [piano bundle](https://raw.githubusercontent.com/jonvikboi/live-wall-piano/main/Overtone-Lively.zip), or clone this repository.
2. Open `index.html` in a desktop browser. The Three.js renderer, piano model, sounds, and fonts are bundled for offline use.
3. Hold **Z + C + B** together to play a C major chord (C4, E4, G4). You can also click or tap the piano keys.

## Set it as your Windows wallpaper

1. Open [Lively Wallpaper](https://www.rocksdanister.com/lively/).
2. Drag the [wallpaper ZIP](https://raw.githubusercontent.com/jonvikboi/live-wall-piano/main/Overtone-Lively.zip) directly into Lively. Select **Overtone** in the library to apply it.
3. To play from your laptop keyboard, enable keyboard input in Lively under **Settings → Wallpaper → Interaction → Wallpaper Input**. [Lively input guide](https://github.com/lively-community/lively/wiki/Web-Guide-IV-:-Interaction)

## Piano controls

Press **Shift + K** to open the floating panel in the bottom-right corner. From there you can play the demo, choose an instrument, set the volume, latch the sustain pedal, or switch themes. Every session starts on **Grand piano**. The first launch uses dark mode, and later sessions remember your theme.

| Action | Shortcut |
| --- | --- |
| Open or close the panel | **Shift + K** |
| Start or stop the demo | **Enter** |
| Close the panel, or stop the demo when the panel is closed | **Esc** |
| Sustain notes while playing | Hold **Space**. For hands-free sustain, toggle **Sustain** in the panel. |
| Cycle through the seven instruments | **1** |
| Raise or lower the volume | **↑ / ↓** |
| Rotate the piano | **← / →** or drag beside the keys |
| Reset the camera | **Home** |
| Toggle browser fullscreen | **F** |
| Show or hide laptop key labels | The key to the left of **1** on a US keyboard |

For keyboard-only navigation, press **Tab** to focus a piano key. While a key has focus, **← / →** selects a pitch and holding **Enter** plays it.

## Laptop key map

The labels use physical US-QWERTY positions. Read across a row to play a chromatic scale, or down a column to play the same note in three octaves.

| Octave | C | C♯ | D | D♯ | E | F | F♯ | G | G♯ | A | A♯ | B |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **4** | Z | S | X | D | C | V | G | B | H | N | J | M |
| **5** | `,` | L | `.` | `;` | `/` | Q | 2 | W | 3 | E | 4 | R |
| **6** | T | 6 | Y | 7 | U | I | 9 | O | 0 | P | `-` | `[` |

## Model, sound, and credits

- **Keyboard.** The individual keys come from Florian Krohs’s piano-gl meshes. Overtone includes the adapted [36-key model](models/keyboard.glb) and an embedded copy for local playback. [Model credits](models/CREDITS.txt) · [MIT license](models/PIANO-GL-LICENSE.txt)
- **Audio.** Grand piano uses Alexander Holm's Salamander Grand Piano recordings. Web Audio synthesizes the other six instruments locally. Soft piano has a rounded attack and gently detuned strings. Electric piano has bright tines, and Analog pad swells while held. Nylon guitar has a plucked-string decay. Vibraphone adds tremolo, and Drawbar organ sustains until release. [Recording credits and license](audio-assets/CREDITS.txt)
- **Rendering and type.** Three.js renders the instrument and note blocks. The interface uses Instrument Sans and IBM Plex Mono. [Three.js license](vendor/THREE-LICENSE.txt) · [Instrument Sans license](fonts/Instrument-Sans-OFL.txt) · [IBM Plex Mono license](fonts/IBM-Plex-Mono-OFL.txt)
