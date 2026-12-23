// Spatial Focus Sanctuary - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialfocussanctuary

import com.gnrmadlab42.spatialfocussanctuary.audio.SoundLayer
import com.gnrmadlab42.spatialfocussanctuary.audio.SpatialSoundscapeEngine
import com.gnrmadlab42.spatialfocussanctuary.timer.FocusTimerController
import com.gnrmadlab42.spatialfocussanctuary.timer.TimerCue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class LayerSetting(val enabled: Boolean, val level: Float)

data class SanctuarySettings(
    val layers: Map<SoundLayer, LayerSetting> = SoundLayer.entries.associateWith {
        LayerSetting(it.onByDefault, it.defaultLevel)
    },
    val master: Float = 0.7f,
    val muted: Boolean = false,
    /** 10 Hz (210 Hz right ear) or 14 Hz (214 Hz right ear). */
    val binauralBeatHz: Float = 10f,
    val reducedMotion: Boolean = false,
)

/**
 * Process-wide session shared by the sanctuary room panel and the companion soundscape/timer panel,
 * which live in two separate PICO OS 6 Spatial WindowContainers.
 */
object SanctuarySession {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    val engine = SpatialSoundscapeEngine()
    val timer = FocusTimerController(scope)

    private val _settings = MutableStateFlow(SanctuarySettings())
    val settings: StateFlow<SanctuarySettings> = _settings.asStateFlow()

    init {
        scope.launch {
            timer.cues.collect { cue ->
                engine.playChime(if (cue == TimerCue.FOCUS_ENDED) 1 else 2)
            }
        }
    }

    /** Starts audio output (called when a panel becomes visible). */
    fun ensureAudio() = engine.start()

    fun toggleLayer(layer: SoundLayer) {
        val cur = _settings.value.layers.getValue(layer)
        setLayerEnabled(layer, !cur.enabled)
    }

    fun setLayerEnabled(layer: SoundLayer, on: Boolean) {
        _settings.update { it.copy(layers = it.layers + (layer to it.layers.getValue(layer).copy(enabled = on))) }
        engine.setLayerEnabled(layer, on)
    }

    fun setLayerLevel(layer: SoundLayer, level: Float) {
        _settings.update { it.copy(layers = it.layers + (layer to it.layers.getValue(layer).copy(level = level))) }
        engine.setLayerLevel(layer, level)
    }

    fun setMaster(v: Float) {
        _settings.update { it.copy(master = v.coerceIn(0f, 1f)) }
        engine.setMaster(v)
    }

    fun toggleMute() {
        val m = !_settings.value.muted
        _settings.update { it.copy(muted = m) }
        engine.setMuted(m)
    }

    fun setBinauralBeat(hz: Float) {
        engine.setBinauralBeat(hz)
        _settings.update { it.copy(binauralBeatHz = engine.binauralBeat()) }
    }

    fun setReducedMotion(on: Boolean) = _settings.update { it.copy(reducedMotion = on) }
}
