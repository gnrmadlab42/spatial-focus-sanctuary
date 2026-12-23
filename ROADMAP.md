# Roadmap: 16 daily releases

> **v2.0.0-native (Dec 23, 2026):** Spatial Focus Sanctuary is now a **native Kotlin + PICO OS 6 Spatial SDK (BOM 6.3.4)** app; the Gradle project lives at the repository root. The day-by-day goals below stay the plan. File paths written for the earlier browser prototype now map to the native Kotlin sources: timer and settings → `timer/FocusTimerController.kt` and `SanctuarySession.kt`, sounds → `audio/SpatialSoundscapeEngine.kt`, room and orbs → `ui/SanctuaryRoomScreen.kt`, controls → `ui/SoundscapeMixerPanel.kt`. As a native app it works offline by default, and PICO input / Stage features will use the PICO Spatial SDK.

One small, finished feature per day, each as its own commit and release tag.
Every change must keep the safety rules: slow visuals (well under 3 Hz), smooth audio ramps,
24 Hz high-pass, safety limiter, and no medical claims.

| Day | Version | Feature |
|---|---|---|
| 1 | v1.0.0 | v1 prototype (this release) |
| 2 | v1.1.0 | Remember settings on this device |
| 3 | v1.2.0 | Custom focus and break lengths |
| 4 | v1.3.0 | Long break every 4 rounds |
| 5 | v1.4.0 | Gentle room reverb |
| 6 | v1.5.0 | New soundscape: Night Stream |
| 7 | v1.6.0 | Move sound orbs in VR |
| 8 | v1.7.0 | Comfort settings |
| 9 | v1.8.0 | Wrist timer panel in VR |
| 10 | v1.9.0 | Visual cue for chimes |
| 11 | v1.10.0 | Session summary (local only) |
| 12 | v1.11.0 | Offline support (PWA) |
| 13 | v1.12.0 | Colour themes |
| 14 | v1.13.0 | Headphone check for binaural |
| 15 | v1.14.0 | PICO performance pass |
| 16 | v1.15.0 | Final polish and release |

---

## Day 1 · v1.0.0 · v1 prototype
- **Goal:** Working room: timer orb, 4 sound orbs, procedural sounds, desktop + WebXR, safety chain.
- **Files:** all
- **Why:** Calm, steady, low-demand surroundings fit Attention Restoration Theory (Kaplan, 1995).

## Day 2 · v1.1.0 · Remember settings on this device
- **Goal:** Save preset, layer on/off, levels, master volume and binaural choice in `localStorage`. Add a "Reset settings" button.
- **Files:** `js/app.js`, `index.html`
- **Why:** Fewer setup steps means less effort before focusing. Nothing leaves the device.

## Day 3 · v1.2.0 · Custom focus and break lengths
- **Goal:** Two number inputs (focus 5–90 min, break 1–30 min) next to the presets.
- **Files:** `index.html`, `js/app.js`
- **Why:** People differ in how long they can sustain attention. Letting them choose avoids a one-size-fits-all timer.

## Day 4 · v1.3.0 · Long break every 4 rounds
- **Goal:** After 4 focus rounds, offer a longer break (default 15 min). Show "Round 2 of 4".
- **Files:** `js/app.js`, `index.html`
- **Why:** Regular rests break up long stretches of directed attention (Kaplan, 1995).

## Day 5 · v1.4.0 · Gentle room reverb
- **Goal:** A short, generated impulse response (no audio files) on a shared send, with a "Room" slider, default low.
- **Files:** `js/audio-engine.js`, `index.html`
- **Why:** A little space can make synthetic sounds feel more natural and less "in your head". Keep it subtle so speech-like clarity is not needed.

## Day 6 · v1.5.0 · New soundscape: Night Stream
- **Goal:** Add a fifth procedural layer (filtered noise plus soft random droplet tones), with its own orb.
- **Files:** `js/audio-engine.js`, `js/scene.js`, `index.html`
- **Why:** Nature-like sounds tended to help stress recovery in Alvarsson et al. (2010). More choice helps people find a sound they like.

## Day 7 · v1.6.0 · Move sound orbs in VR
- **Goal:** Grab a sound orb with the controller grip and move it. Its `PannerNode` follows. Add "Reset positions".
- **Files:** `js/scene.js`, `js/audio-engine.js`
- **Why:** Lets users place sounds where they feel most comfortable. Uses spatial hearing cues (Blauert, 1997).

## Day 8 · v1.7.0 · Comfort settings
- **Goal:** Toggles: "Still orbs" (no breathing), "Dim stars", "Hide labels". Respect system reduced motion.
- **Files:** `js/scene.js`, `index.html`, `js/app.js`
- **Why:** Some people are sensitive to motion in VR. Less motion means more comfort.

## Day 9 · v1.8.0 · Wrist timer panel in VR
- **Goal:** In VR, show a small timer panel near the left controller, with Start/Pause and Reset buttons you can point at.
- **Files:** `js/scene.js`, `js/app.js`
- **Why:** The 2D HUD is hidden in VR, so VR users need the same simple controls.

## Day 10 · v1.9.0 · Visual cue for chimes
- **Goal:** When a chime plays, the timer orb glow slowly swells and fades (about 2 s). Add a text status line.
- **Files:** `js/scene.js`, `js/app.js`
- **Why:** Makes phase changes clear for people who are muted or hard of hearing, without sudden flashes.

## Day 11 · v1.10.0 · Session summary (local only)
- **Goal:** Show rounds done today and total focus minutes, stored only on the device. Add "Clear history".
- **Files:** `js/app.js`, `index.html`
- **Why:** Simple feedback on progress. No accounts, no tracking.

## Day 12 · v1.11.0 · Offline support (PWA)
- **Goal:** Add `manifest.webmanifest`, icons and a service worker that caches the app and the Three.js module.
- **Files:** new `manifest.webmanifest`, `sw.js`, `icons/`, `index.html`
- **Why:** Works without internet after the first visit, for example on a headset with poor Wi-Fi.

## Day 13 · v1.12.0 · Colour themes
- **Goal:** Three calm themes: Twilight (default), Dawn, Deep Night. Low glare, high contrast.
- **Files:** `styles.css`, `js/scene.js`, `index.html`
- **Why:** Comfort and preference. All themes keep slow motion and soft contrast changes.

## Day 14 · v1.13.0 · Headphone check for binaural
- **Goal:** When Binaural Focus is turned on, show a short note: "Use headphones." Optional left/right test tone buttons.
- **Files:** `index.html`, `js/app.js`, `js/audio-engine.js`
- **Why:** Binaural beats only happen when each ear gets its own tone. Evidence for focus benefits is mixed and modest (Ingendoh et al., 2023).

## Day 15 · v1.14.0 · PICO performance pass
- **Goal:** Test on a PICO headset. Tune pixel ratio, star count and shadows. Keep a steady frame rate. Check controller rays.
- **Files:** `js/scene.js`, `README.md`
- **Why:** Dropped frames in VR cause discomfort. A steady view is a calmer view.

## Day 16 · v1.15.0 · Final polish and release
- **Goal:** Fix open issues, check keyboard and screen reader use, update README with screenshots, tag the final hackathon release.
- **Files:** all, `README.md`, `CHANGELOG.md`
- **Why:** A clear, simple, accessible app is easier to use and less demanding on attention.
