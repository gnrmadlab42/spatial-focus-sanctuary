# Spatial Focus Sanctuary — Native PICO OS 6 Spatial SDK Roadmap

All milestones target **native Kotlin + Jetpack Compose + PICO OS 6 Spatial SDK (`com.pico.spatial:bom:6.3.4`)** using `SpatialLaunchActivity`, `PicoTheme`, and `WindowContainer` panels with procedural Android `AudioTrack` sound synthesis.

| Day | Version | Milestone |
| --- | --- | --- |
| 1 | v1.0.0 | Native Kotlin + PICO OS 6 Spatial SDK core (`WindowContainer`, Pomodoro/focus timer orb, 4 procedural ambient sound channels, soft volume limiter) |
| 2 | v1.1.0 | Multi-window spatial mixer dock (`SanctuaryMixerPanel`) with independent channel gain and breathing pace controls |
| 3 | v1.2.0 | Spatialized binaural panning & gentle room-reverb DSP inside the Kotlin `AudioTrack` engine |
| 4 | v1.3.0 | Hand-tracking & pinch gestures to adjust ambient orbs and pause/resume focus intervals |
| 5 | v1.4.0 | Custom focus session presets & ambient soundscapes persisted locally via Jetpack DataStore |
| 6 | v1.5.0 | Low-light dim mode, calm visual breathing ring, and accessibility contrast/caption polish |
| 7 | v1.6.0 | Unit tests for timer/audio DSP math, release packaging, and PICO OS 6 emulator QA |
