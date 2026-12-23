# Spatial Focus Sanctuary

A free, open-source **3D spatial ambient sound and focus timer room**.
It works in the **PICO Browser** (immersive WebXR VR) and in normal desktop and mobile browsers (Desktop 3D Mode).

No build step. No audio files. Every sound is made live in the browser with the Web Audio API.
Made by **G&R Mad Lab 42 LLC** for the *Build with AI – PICO Space Program* hackathon. MIT licensed.

> Not a medical or therapy tool. It makes no health claims.

---

## Features

- **Focus timer** with presets **25 / 5**, **15 / 3** and **45 / 10** (focus / break, minutes).
  - Focus ends → a soft chime → break starts on its own.
  - Break ends → a soft chime → the round is counted and the timer waits for you to start the next focus.
- **Central 3D timer orb** with a progress ring and a clear `MM:SS` + `FOCUS` / `BREAK` readout.
  Colours slowly shift from calm indigo/teal (focus) to warm amber/sage (break).
- **Four sound orbs placed around you in 3D:**

  | Orb | Place | Sound |
  |---|---|---|
  | Soft Rain | front-left | Pink noise, gently band-shaped, slow air movement |
  | Deep Wind | front-right | Brown noise, warm low-pass, slow gusts |
  | Sanctuary Pad | back-left, raised | Warm drone: C3 + G3 open fifth, D4 major 9th, slow breathing |
  | Binaural Focus | back-right, raised | **Optional, off by default, headphones only** |

- **Spatial audio:** Soft Rain, Deep Wind and Sanctuary Pad each play through an `HRTF` `PannerNode`
  placed at its orb. The listener follows your head (camera / VR headset pose) every frame, so sounds
  stay anchored in the room as you turn. The binaural layer stays plain stereo on purpose, because
  spatial panning would mix the two ears and destroy the beat. Its orb is a visual switch.
- **Interaction**
  - Desktop / touch: drag to look around, click the timer orb to start/pause, click a sound orb to turn it on/off.
  - VR: point with the PICO controller laser and pull the trigger to select an orb.
  - HUD buttons and sliders for everything, plus keys: `Space` start/pause, `R` reset, `M` mute.
- **Enter VR** button checks WebXR support. If VR is not available it shows **Desktop 3D Mode**.

## Quick start

### Local

Any static web server works. For example:

```bash
cd spatial-focus-sanctuary
python3 -m http.server 8000
# open http://localhost:8000
```

(Opening `index.html` straight from disk will not work, because browsers block ES modules on `file://`.)

### GitHub Pages

Push the folder as-is and turn on Pages for the branch root. All paths are relative.

### PICO headset

1. Host the folder over **HTTPS** (for example GitHub Pages). WebXR needs a secure context.
2. Open the URL in **PICO Browser**.
3. Tap **Start** once (browsers only allow sound after a tap).
4. Tap **Enter VR**. Point at an orb with the controller and pull the trigger.

Three.js r170 is loaded from jsDelivr through an import map, so the first load needs internet.

## Sound psychology foundations

The design follows published research where it exists, and says so where evidence is weak.

- **Attention Restoration Theory.** Kaplan (1995) describes how soft, undemanding stimulation can help
  tired directed attention recover. The room aims for gentle, steady, low-demand sound and visuals.
- **Nature-like sound and recovery.** Alvarsson, Wiens & Nilsson (2010) found that skin-conductance
  recovery after a stress task *tended* to be faster with nature sounds than with noise
  (heart-rate variability showed no effect). Soft Rain and Deep Wind are nature-like textures.
- **Masking distracting sound.** Steady broadband sounds can cover up distracting background speech.
  See Haapakangas et al. (2011) on speech-masking sounds in open-plan offices, and Loewen & Suedfeld (1992)
  on masking office noise. Pink and brown noise are broadband and fairly steady, so they can act as a soft mask.
- **Spatial hearing.** Placing sounds around the listener uses head-related cues (HRTF), as described by
  Blauert (*Spatial Hearing*, revised edition, 1997). Spatial placement is used to give a calm sense of
  space, not to claim better focus.
- **Soft cues.** Slow sound onsets are less likely to trigger a startle response than abrupt ones
  (Blumenthal, 1988). All chimes have a soft attack of about 80 ms.
- **Binaural beats: optional and uncertain.** Ingendoh, Posny & Heine (2023) systematically reviewed
  14 EEG studies of binaural beats and brainwave entrainment: 5 supported entrainment, 8 contradicted it,
  and 1 was mixed. A meta-analysis (Garcia-Argibay, Santed & Reales, 2019) reported overall effects on
  cognition and anxiety, but results depend on method. **Overall, evidence that binaural beats improve
  focus is mixed and modest.** That is why this layer is off by default, needs headphones, and is labelled optional.

### References

- Kaplan, S. (1995). The restorative benefits of nature: Toward an integrative framework. *Journal of Environmental Psychology, 15*(3), 169–182. https://doi.org/10.1016/0272-4944(95)90001-2
- Alvarsson, J. J., Wiens, S., & Nilsson, M. E. (2010). Stress recovery during exposure to nature sound and environmental noise. *International Journal of Environmental Research and Public Health, 7*(3), 1036–1046. https://doi.org/10.3390/ijerph7031036
- Haapakangas, A., Kankkunen, E., Hongisto, V., Virjonen, P., Oliva, D., & Keskinen, E. (2011). Effects of five speech masking sounds on performance and acoustic satisfaction: Implications for open-plan offices. *Acta Acustica united with Acustica, 97*(4), 641–655. https://doi.org/10.3813/AAA.918444
- Loewen, L. J., & Suedfeld, P. (1992). Cognitive and arousal effects of masking office noise. *Environment and Behavior, 24*(3), 381–395. https://doi.org/10.1177/0013916592243006
- Blauert, J. (1997). *Spatial hearing: The psychophysics of human sound localization* (revised ed.). MIT Press.
- Blumenthal, T. D. (1988). The startle response to acoustic stimuli near startle threshold: Effects of stimulus rise and fall time, duration, and intensity. *Psychophysiology, 25*(5), 607–611. https://doi.org/10.1111/j.1469-8986.1988.tb01897.x
- Ingendoh, R. M., Posny, E. S., & Heine, A. (2023). Binaural beats to entrain the brain? A systematic review of the effects of binaural beat stimulation on brain oscillatory activity, and the implications for psychological research and intervention. *PLOS ONE, 18*(5), e0286023. https://doi.org/10.1371/journal.pone.0286023
- Garcia-Argibay, M., Santed, M. A., & Reales, J. M. (2019). Efficacy of binaural auditory beats in cognition, anxiety, and pain perception: A meta-analysis. *Psychological Research, 83*(2), 357–372. https://doi.org/10.1007/s00426-018-1066-8

## Safety design

**Audio**

- Master chain: layers → **two 24 Hz high-pass filters** → master gain → **safety limiter**
  (`DynamicsCompressorNode`, threshold −6 dB, ratio 20:1, 3 ms attack) → output.
- Calm default level. In a headless Chrome test the default mix peaked around −20 dBFS.
  With every layer and the master at maximum, the peak stayed around −2 dBFS (limiter working).
- All level changes use smooth ramps (`setTargetAtTime`), including fades when layers turn on/off and mute. No clicks or pops.
- Noise loops are crossfaded at the loop point so the loop is seamless.
- Chimes have a soft ~80 ms attack and a natural decay.

**Visuals**

- All breathing and glow motion is slow: timer orb 0.12 Hz, sound orbs 0.10 Hz, audio modulation 0.03–0.08 Hz.
  All are far below 3 Hz, with no flashing or strobing. Stars are static.
- A solid floor platform, floor rings and a far horizon ring give a stable reference for VR comfort.
- `prefers-reduced-motion` makes the breathing even smaller.
- Mode colour changes blend slowly (about 2 s).

**Interface**

- Plain, short labels, high contrast, calm twilight colours, large touch targets (44 px), visible focus outlines.
- Status messages are announced to screen readers (`aria-live`).

## Project structure

```
spatial-focus-sanctuary/
├── index.html          # Entry point, HUD controls, Three.js import map
├── styles.css          # Calm, low-glare, responsive UI
├── js/
│   ├── app.js          # Timer state machine, UI bindings, keyboard shortcuts
│   ├── audio-engine.js # Procedural Web Audio engine, spatial panners, safety chain
│   └── scene.js        # Three.js scene, WebXR, orbs, raycast + controller selection
├── LICENSE             # MIT
├── README.md
└── ROADMAP.md          # 16-day plan
```

## Browser notes

- WebXR needs HTTPS (or `localhost`) and a browser with `immersive-vr` support, such as PICO Browser.
- HRTF spatial audio works best with **headphones**.
- If WebGL is not available, the timer and sounds still work from the HUD.
- v1 has been smoke-tested in headless desktop Chrome only. It has not yet been tested on a real PICO headset.

## License

[MIT](LICENSE) © 2026 G&R Mad Lab 42 LLC.
Three.js (MIT) is loaded from jsDelivr and is not bundled.

## PICO OS 6 Spatial SDK (Android / Kotlin — Track A)

The `android/` module integrates the official **PICO OS 6 Spatial SDK (`com.pico.spatial:bom:6.3.4`)** via Volcengine Maven:
- `SpatialLaunchActivity` entry point and `SpatialApplication` registering `DefaultWindowContainer` (1600×900 free-resize world-scaled spatial panel) plus a companion `WindowContainer` (`spatial_focus_sanctuary_controls`).
- `PicoTheme` & `LocalSpatialNavigator` spatial UI composition in `SpatialStageScreen.kt`.
- Official `pico.spatial.windowcontainer.*` manifest metadata in `AndroidManifest.xml`.
