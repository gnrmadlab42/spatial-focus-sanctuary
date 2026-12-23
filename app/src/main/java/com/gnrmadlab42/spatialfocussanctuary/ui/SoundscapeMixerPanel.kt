// Spatial Focus Sanctuary - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialfocussanctuary.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.gnrmadlab42.spatialfocussanctuary.SanctuarySession
import com.gnrmadlab42.spatialfocussanctuary.audio.SoundLayer
import com.gnrmadlab42.spatialfocussanctuary.timer.TimerPreset
import com.pico.spatial.ui.design.PicoTheme
import com.pico.spatial.ui.design.Slider
import com.pico.spatial.ui.design.Text
import com.pico.spatial.ui.platform.containers.LocalSpatialNavigator
import kotlin.math.log10

/**
 * Companion native PICO OS 6 Spatial panel (`spatial_focus_mixer`, 520 x 760 dp):
 * timer presets and transport, master level and mute, per-layer switches and levels,
 * binaural beat choice (optional layer, off by default) and reduced motion.
 */
@Composable
fun SoundscapeMixerPanel() {
    val navigator = LocalSpatialNavigator.current
    val timer by SanctuarySession.timer.state.collectAsStateWithLifecycle()
    val settings by SanctuarySession.settings.collectAsStateWithLifecycle()
    val levels by SanctuarySession.engine.levels.collectAsStateWithLifecycle()

    PicoTheme {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xFF090D20))
                .verticalScroll(rememberScrollState())
                .padding(22.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(text = "Soundscape & Timer", fontSize = 26.sp, fontWeight = FontWeight.Bold, color = Color.White)
            Text(
                text = "${timer.clock}  ·  ${timer.phase.label}  ·  rounds ${timer.completedRounds}",
                fontSize = 18.sp, color = Color(0xFFB9C6FF),
            )

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                SanctuaryButton(if (timer.running) "Pause" else "Start", selected = timer.running) { SanctuarySession.timer.toggle() }
                SanctuaryButton("Reset") { SanctuarySession.timer.reset() }
                SanctuaryButton("Skip") { SanctuarySession.timer.skip() }
            }

            SectionLabel("Preset (focus / break)")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TimerPreset.entries.forEach { p ->
                    SanctuaryButton(p.label, selected = p == timer.preset) { SanctuarySession.timer.selectPreset(p) }
                }
            }

            SectionLabel("Master level  ${(settings.master * 100).toInt()}%")
            Slider(
                value = settings.master,
                onValueChange = { SanctuarySession.setMaster(it) },
                valueRange = 0f..1f,
                modifier = Modifier.fillMaxWidth(),
            )
            SanctuaryToggleRow("Mute all sound", settings.muted) { SanctuarySession.toggleMute() }

            SectionLabel("Sound layers")
            SoundLayer.entries.forEach { layer ->
                val ls = settings.layers.getValue(layer)
                Column(
                    Modifier
                        .fillMaxWidth()
                        .background(Color(0xFF121838), RoundedCornerShape(12.dp))
                        .padding(12.dp)
                ) {
                    SanctuaryToggleRow(
                        layer.label + if (layer == SoundLayer.BINAURAL) " (optional, headphones)" else "",
                        ls.enabled,
                    ) { SanctuarySession.setLayerEnabled(layer, it) }
                    Slider(
                        value = ls.level,
                        onValueChange = { SanctuarySession.setLayerLevel(layer, it) },
                        valueRange = 0f..1f,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (layer == SoundLayer.BINAURAL) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                            SanctuaryButton("10 Hz beat", selected = settings.binauralBeatHz < 12f) { SanctuarySession.setBinauralBeat(10f) }
                            SanctuaryButton("14 Hz beat", selected = settings.binauralBeatHz >= 12f) { SanctuarySession.setBinauralBeat(14f) }
                        }
                        Text(
                            text = "200 Hz left / ${(200 + settings.binauralBeatHz.toInt())} Hz right. Evidence for focus benefits is mixed and modest.",
                            fontSize = 12.sp, color = Color(0xFFB9C6FF), modifier = Modifier.padding(top = 6.dp),
                        )
                    }
                }
            }

            SanctuaryToggleRow("Reduced motion", settings.reducedMotion) { SanctuarySession.setReducedMotion(it) }

            SectionLabel("Output level")
            Canvas(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                val h = 8.dp.toPx()
                drawRoundRect(Color(0xFF232B55), size = Size(size.width, h))
                drawRoundRect(Color(0xFF7FD1C4), size = Size(size.width * (levels.rms * 4f).coerceIn(0f, 1f), h))
            }
            val peakDb = if (levels.peak > 0f) 20.0 * log10(levels.peak.toDouble()) else -99.0
            Text(
                text = "Peak ${"%+.1f".format(peakDb)} dBFS · safety limiter ceiling -2 dBFS",
                fontSize = 13.sp, color = Color(0xFFB9C6FF),
            )

            SanctuaryButton("Close panel") { navigator.closeWindowContainer() }
        }
    }
}

@Composable
private fun SectionLabel(text: String) {
    Text(
        text = text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFFDDE4FF),
        modifier = Modifier.padding(top = 6.dp),
    )
}
