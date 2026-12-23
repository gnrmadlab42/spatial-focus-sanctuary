# Spatial Focus Sanctuary

**A free, open-source native Kotlin spatial ambient sound and focus timer room for PICO OS 6, built with the official PICO Spatial SDK (BOM 6.3.4).**

No audio files. Every sound is synthesised live in Kotlin and played through Android `AudioTrack`.
Made by **G&R Mad Lab 42 LLC** for the *Build with AI – PICO Space Program* hackathon. MIT licensed.

> Not a medical or therapy tool. It makes no health claims.

---

## Native Kotlin + PICO OS 6 Spatial SDK architecture

The repository root **is** the Android Studio / Gradle project. Everything visible and audible is native Kotlin and Compose rendered through the PICO Spatial UI. There is no web view.

| Piece | What it does |
| --- | --- |
| `FocusSanctuaryApplication` | Registers two native PICO OS 6 Spatial `WindowContainer`s through `launch { }`: the sanctuary room (`DefaultWindowContainer`, 1600 x 900, resizable) and the companion soundscape & timer panel (`WindowContainer` `spatial_focus_mixer`, 520 x 760). |
| `LaunchActivity` | Extends the SDK's `SpatialLaunchActivity`. The manifest carries the official `pico.spatial.windowcontainer.*` metadata. |
| `audio/SpatialSoundscapeEngine` | Native `AudioTrack` (44.1 kHz, PCM 16-bit, stereo) procedural engine: Soft Rain (Voss-McCartney pink noise), Deep Wind (filtered brown noise with slow gust LFO), Sanctuary Pad (C3 / G3 / D4 harmonic drone), optional Binaural Focus layer (off by default; 200 Hz left / 210 Hz or 214 Hz right, pure stereo), dual 24 Hz high-pass filters, soft-clipping master safety limiter (-2 dBFS) and gentle transition chimes. |
| `timer/FocusTimerController` | Coroutine `StateFlow` Pomodoro controller: focus → break → complete, presets 25/5, 50/10 and 15/3, start / pause / reset / skip, drift-free monotonic timing, chime cues on transitions. |
| `ui/SanctuaryRoomScreen` | Main spatial panel inside `PicoTheme`: Compose `Canvas` room with the central breathing timer orb (0.05–0.12 Hz), progress ring, MM:SS readout, and four interactive sound orbs (tap to toggle; tap the timer orb to start/pause). |
| `ui/SoundscapeMixerPanel` | Companion spatial panel: timer transport and presets, master level, mute, per-layer switches and levels, binaural beat choice, reduced-motion toggle and output meter. Opened with `LocalSpatialNavigator`. |

Official SDK dependencies (from `https://artifact.bytedance.com/repository/Volcengine`):

```kotlin
implementation(platform("com.pico.spatial:bom:6.3.4"))
implementation("com.pico.spatial.core:core")
implementation("com.pico.spatial.foundation:foundation")
implementation("com.pico.spatial.ui:foundation")
implementation("com.pico.spatial.ui:platform")
implementation("com.pico.spatial.ui:design")
```

As required by PICO Spatial UI, the standard AndroidX Compose `ui`, `ui-graphics`, `ui-text` and `foundation` artifacts are excluded so the Spatial UI equivalents are used.

## Features

- **Focus timer** with presets **25 / 5**, **50 / 10** and **15 / 3** (focus / break, minutes).
  - Focus ends → a soft descending chime → break starts on its own.
  - Break ends → a soft rising chime → the round is counted and the timer waits for you to start the next focus.
- **Central breathing timer orb** with a progress ring and a clear `MM:SS` + `FOCUS` / `BREAK` / `COMPLETE` readout.
  Colours shift slowly from calm teal/indigo (focus) to warm amber/sage (break).
- **Four sound orbs placed around the room:**

  | Orb | Place | Sound |
  |---|---|---|
  | Soft Rain | front-left | Voss-McCartney pink noise, gently band-shaped, slow air movement, sparse soft droplets |
  | Deep Wind | front-right | Brown noise, warm low-pass, slow gusts |
  | Sanctuary Pad | back-left, raised | Warm drone: C3 + G3 open fifth, D4 major ninth, slow breathing |
  | Binaural Focus | back-right, raised | **Optional, off by default, headphones only** |

- **Spatial placement:** Soft Rain, Deep Wind and Sanctuary Pad are placed with constant-power panning plus a small
  interaural delay and level cue for the far ear. Full HRTF convolution is planned on the roadmap. The binaural layer
  stays plain stereo on purpose, because spatial panning would mix the two ears and destroy the beat. Its orb is a switch.
- **Interaction**
  - Tap the timer orb to start/pause; tap a sound orb to turn it on/off.
  - Bottom strip: Start/Pause, Reset, Skip, Mute and **Soundscape & Timer** (opens the companion panel).
  - The companion panel has every slider and switch.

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

- Master chain: layers → **two cascaded 24 Hz high-pass filters** per channel → master gain →
  **soft-clipping safety limiter** (linear below 70% of the ceiling, tanh knee) with a ceiling of −2 dBFS → output.
- Calm default level. The output meter in the companion panel shows the live peak in dBFS.
- All level changes are smoothed (about 250 ms one-pole smoothing), including fades when layers turn on/off and mute,
  plus a short fade-in at start. No clicks or pops.
- Noise is generated continuously, so there are no loop points.
- Chimes have a soft raised-cosine attack of about 80 ms and a natural exponential decay.

**Visuals**

- All breathing motion is slow: timer orb 0.12 Hz while running (0.05 Hz idle), sound orbs 0.10 Hz, floor shimmer 0.03 Hz.
  All are far below 3 Hz, with no flashing or strobing. Stars are static.
- A grounded floor, floor rings and a horizon line give a stable reference for comfort.
- The **Reduced motion** toggle makes the breathing even smaller.
- Mode colour changes blend slowly.

**Interface**

- Plain, short labels, high contrast, calm twilight colours, large targets for gaze-and-pinch.

## Build and run

Requirements: Android Studio (Ladybug or newer) or a command-line Android SDK with platform 35, JDK 17.

```bash
git clone https://github.com/gnrmadlab42/spatial-focus-sanctuary.git
cd spatial-focus-sanctuary
./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Headphones are recommended, and required for the optional binaural layer.

## Project structure

```
spatial-focus-sanctuary/
├── settings.gradle.kts          # Gradle root (Volcengine Maven for the PICO Spatial SDK)
├── build.gradle.kts             # Plugin versions
├── gradle.properties
├── gradlew, gradle/wrapper/     # Gradle wrapper
├── app/
│   ├── build.gradle.kts         # PICO Spatial SDK BOM 6.3.4 dependencies
│   └── src/main/
│       ├── AndroidManifest.xml  # SpatialLaunchActivity + pico.spatial.windowcontainer.* metadata
│       ├── java/com/gnrmadlab42/spatialfocussanctuary/
│       │   ├── LaunchActivity.kt
│       │   ├── FocusSanctuaryApplication.kt
│       │   ├── SanctuarySession.kt
│       │   ├── audio/SpatialSoundscapeEngine.kt
│       │   ├── timer/FocusTimerController.kt
│       │   └── ui/
│       │       ├── SanctuaryRoomScreen.kt
│       │       ├── SoundscapeMixerPanel.kt
│       │       └── SanctuaryControls.kt
│       └── res/values/          # App name and spatial theme
├── LICENSE                      # MIT
├── README.md
└── ROADMAP.md                   # 16-day plan
```

## Status

- Builds cleanly with `./gradlew assembleDebug` (Kotlin 2.0.21, AGP 8.7.3, compileSdk 35, minSdk 29).
- Not yet tested on a real PICO headset or the PICO emulator.

## License

[MIT](LICENSE) © 2026 G&R Mad Lab 42 LLC.
