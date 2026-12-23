// Spatial Focus Sanctuary - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialfocussanctuary.timer

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

enum class TimerPhase(val label: String) { FOCUS("FOCUS"), BREAK("BREAK"), COMPLETE("COMPLETE") }

enum class TimerPreset(val label: String, val focusMinutes: Int, val breakMinutes: Int) {
    CLASSIC("25 / 5", 25, 5),
    DEEP("50 / 10", 50, 10),
    SHORT("15 / 3", 15, 3),
}

data class TimerState(
    val preset: TimerPreset = TimerPreset.CLASSIC,
    val phase: TimerPhase = TimerPhase.FOCUS,
    val remainingSeconds: Int = TimerPreset.CLASSIC.focusMinutes * 60,
    val totalSeconds: Int = TimerPreset.CLASSIC.focusMinutes * 60,
    val running: Boolean = false,
    val completedRounds: Int = 0,
) {
    /** 0 at the start of a phase, 1 when it ends. */
    val progress: Float get() = if (totalSeconds <= 0) 0f else 1f - remainingSeconds.toFloat() / totalSeconds

    val clock: String get() = "%02d:%02d".format(remainingSeconds / 60, remainingSeconds % 60)
}

/** Chime cues emitted on phase transitions. */
enum class TimerCue { FOCUS_ENDED, BREAK_ENDED }

/**
 * Coroutine-driven Pomodoro controller: focus -> break -> complete, then waits for the next focus.
 * Uses a monotonic clock so ticks do not drift.
 */
class FocusTimerController(
    private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default),
) {
    private val _state = MutableStateFlow(TimerState())
    val state: StateFlow<TimerState> = _state.asStateFlow()

    private val _cues = MutableSharedFlow<TimerCue>(extraBufferCapacity = 4)
    val cues: SharedFlow<TimerCue> = _cues.asSharedFlow()

    private var job: Job? = null

    fun start() {
        val s = _state.value
        if (s.running) return
        if (s.phase == TimerPhase.COMPLETE) {
            val total = s.preset.focusMinutes * 60
            _state.update { it.copy(phase = TimerPhase.FOCUS, remainingSeconds = total, totalSeconds = total) }
        }
        _state.update { it.copy(running = true) }
        job?.cancel()
        job = scope.launch { runLoop() }
    }

    fun pause() {
        job?.cancel()
        job = null
        _state.update { it.copy(running = false) }
    }

    fun toggle() = if (_state.value.running) pause() else start()

    fun reset() {
        pause()
        _state.update {
            val total = it.preset.focusMinutes * 60
            it.copy(phase = TimerPhase.FOCUS, remainingSeconds = total, totalSeconds = total, completedRounds = 0)
        }
    }

    fun skip() {
        val wasRunning = _state.value.running
        pause()
        advance()
        if (wasRunning && _state.value.phase != TimerPhase.COMPLETE) start()
    }

    fun selectPreset(preset: TimerPreset) {
        pause()
        val total = preset.focusMinutes * 60
        _state.update { it.copy(preset = preset, phase = TimerPhase.FOCUS, remainingSeconds = total, totalSeconds = total) }
    }

    private suspend fun runLoop() {
        var last = System.nanoTime()
        var carry = 0.0
        while (scope.isActive && _state.value.running) {
            delay(200)
            val now = System.nanoTime()
            carry += (now - last) / 1_000_000_000.0
            last = now
            while (carry >= 1.0 && _state.value.running) {
                carry -= 1.0
                tick()
            }
        }
    }

    private fun tick() {
        val s = _state.value
        if (s.remainingSeconds > 1) {
            _state.update { it.copy(remainingSeconds = it.remainingSeconds - 1) }
        } else {
            _state.update { it.copy(remainingSeconds = 0) }
            advance()
        }
    }

    private fun advance() {
        val s = _state.value
        when (s.phase) {
            TimerPhase.FOCUS -> {
                val total = s.preset.breakMinutes * 60
                _state.update { it.copy(phase = TimerPhase.BREAK, remainingSeconds = total, totalSeconds = total) }
                _cues.tryEmit(TimerCue.FOCUS_ENDED)
            }
            TimerPhase.BREAK -> {
                job?.cancel()
                job = null
                _state.update {
                    it.copy(phase = TimerPhase.COMPLETE, running = false, completedRounds = it.completedRounds + 1)
                }
                _cues.tryEmit(TimerCue.BREAK_ENDED)
            }
            TimerPhase.COMPLETE -> {
                val total = s.preset.focusMinutes * 60
                _state.update { it.copy(phase = TimerPhase.FOCUS, remainingSeconds = total, totalSeconds = total) }
            }
        }
    }
}
