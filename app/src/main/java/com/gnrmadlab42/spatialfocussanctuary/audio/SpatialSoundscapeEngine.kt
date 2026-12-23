// Spatial Focus Sanctuary - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialfocussanctuary.audio

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Process
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tanh
import kotlin.random.Random

/** The four soundscape layers. */
enum class SoundLayer(val label: String, val defaultLevel: Float, val onByDefault: Boolean) {
    RAIN("Soft Rain", 0.55f, true),
    WIND("Deep Wind", 0.45f, true),
    PAD("Sanctuary Pad", 0.35f, true),
    BINAURAL("Binaural Focus", 0.25f, false),
}

/** Live output telemetry (after the safety chain). */
data class SoundscapeLevels(
    val rms: Float = 0f,
    /** Peak absolute sample of the last block, 0..1. */
    val peak: Float = 0f,
)

/**
 * Native procedural soundscape engine for Spatial Focus Sanctuary.
 *
 * Streams stereo 44.1 kHz PCM 16-bit audio to an [AudioTrack]; every sound is synthesised in Kotlin:
 *  - Soft Rain: Voss-McCartney pink noise, gently band-shaped, with slow air movement and sparse soft droplets.
 *  - Deep Wind: leaky-integrated brown noise, warm low-pass, slow gust LFO, placed front-right.
 *  - Sanctuary Pad: harmonic drone on C3 + G3 (open fifth) + D4 (major ninth) with slow breathing.
 *  - Binaural Focus (optional, OFF by default): pure 200 Hz left / 210 Hz or 214 Hz right sine tones,
 *    kept plain stereo (no panning or cross-mix) so the interaural difference is preserved. Headphones recommended.
 *
 * Rain, wind and pad are placed with constant-power panning and a small interaural delay/level cue
 * for the far ear (a lightweight spatial cue; full HRTF convolution is on the roadmap).
 *
 * Safety chain: master sum -> two cascaded 24 Hz high-pass filters -> master gain ->
 * soft-clipping limiter with ceiling -2 dBFS -> output. All level changes are smoothed (~250 ms).
 */
class SpatialSoundscapeEngine {

    companion object {
        const val SAMPLE_RATE = 44_100
        /** -2 dBFS as linear amplitude. */
        val LIMIT_CEILING: Float = 10f.pow(-2f / 20f)
        private const val BLOCK = 512
        private const val CHIME_ATTACK = 0.08f * SAMPLE_RATE
        private const val TWO_PI = (2.0 * PI)
    }

    private val _levels = MutableStateFlow(SoundscapeLevels())
    val levels: StateFlow<SoundscapeLevels> = _levels.asStateFlow()

    private val _running = MutableStateFlow(false)
    val running: StateFlow<Boolean> = _running.asStateFlow()

    private val targetLevel = FloatArray(SoundLayer.entries.size) { SoundLayer.entries[it].let { l -> if (l.onByDefault) l.defaultLevel else 0f } }
    private val enabled = BooleanArray(SoundLayer.entries.size) { SoundLayer.entries[it].onByDefault }
    @Volatile private var masterTarget = 0.7f
    @Volatile private var muted = false
    @Volatile private var binauralBeatHz = 10f
    @Volatile private var runningFlag = false
    private var thread: Thread? = null

    // chime request queue (simple lock-free handoff)
    @Volatile private var chimeRequest = 0 // 1 = focus->break, 2 = break->focus/complete

    fun setLayerEnabled(layer: SoundLayer, on: Boolean) { enabled[layer.ordinal] = on }
    fun isLayerEnabled(layer: SoundLayer) = enabled[layer.ordinal]
    fun setLayerLevel(layer: SoundLayer, level: Float) { targetLevel[layer.ordinal] = level.coerceIn(0f, 1f) }
    fun layerLevel(layer: SoundLayer) = targetLevel[layer.ordinal]
    fun setMaster(level: Float) { masterTarget = level.coerceIn(0f, 1f) }
    fun setMuted(m: Boolean) { muted = m }
    fun isMuted() = muted
    /** Beat frequency: 10 Hz (210 Hz right) or 14 Hz (214 Hz right). */
    fun setBinauralBeat(hz: Float) { binauralBeatHz = if (hz >= 12f) 14f else 10f }
    fun binauralBeat(): Float = binauralBeatHz

    fun playChime(kind: Int) { chimeRequest = kind }

    @Synchronized
    fun start() {
        if (runningFlag) return
        runningFlag = true
        _running.value = true
        thread = Thread({ renderLoop() }, "SanctuaryAudio").also { it.start() }
    }

    @Synchronized
    fun stop() {
        runningFlag = false
        thread?.join(500)
        thread = null
        _running.value = false
        _levels.value = SoundscapeLevels()
    }

    // ---------------- DSP state (audio thread only) ----------------
    private val rng = Random(7)
    // Voss-McCartney pink noise: 12 rows
    private val pinkRows = FloatArray(12)
    private var pinkCounter = 0
    private var pinkRunningSum = 0f
    private var rainLp = 0f
    private var rainHp = 0f
    private var dropEnv = 0f
    private var dropPhase = 0.0
    private var dropFreq = 3000.0
    // brown noise
    private var brown = 0f
    private var windLp1 = 0f
    private var windLp2 = 0f
    // pad
    private val padPhases = DoubleArray(6)
    // binaural
    private var binPhaseL = 0.0
    private var binPhaseR = 0.0
    // LFOs
    private var t = 0.0
    // spatial: delay lines for far-ear cue
    private val rainDelay = FloatArray(32)
    private val windDelay = FloatArray(32)
    private val padDelay = FloatArray(48)
    private var delayIdx = 0
    // high-pass cascade (per channel): 2nd order via two 1st order sections
    private val hpX = FloatArray(4)
    private val hpY = FloatArray(4)
    // smoothing
    private val curLevel = FloatArray(SoundLayer.entries.size)
    private var curMaster = 0f
    // chimes
    private val chimeActive = BooleanArray(3)
    private val chimeAge = FloatArray(3)
    private val chimePhase = DoubleArray(3)
    private val chimeFreq = DoubleArray(3)
    private var chimeDelay = IntArray(3)

    private fun white() = rng.nextFloat() * 2f - 1f

    private fun pink(): Float {
        pinkCounter++
        var c = pinkCounter
        var row = 0
        while (row < pinkRows.size && (c and 1) == 0) {
            pinkRunningSum -= pinkRows[row]
            pinkRows[row] = white()
            pinkRunningSum += pinkRows[row]
            c = c shr 1
            row++
        }
        return (pinkRunningSum + white()) / (pinkRows.size + 1) * 3.5f
    }

    private fun renderLoop() {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
        val minBuf = AudioTrack.getMinBufferSize(SAMPLE_RATE, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT)
        val track = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(SAMPLE_RATE)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
                    .build()
            )
            .setTransferMode(AudioTrack.MODE_STREAM)
            .setBufferSizeInBytes(maxOf(minBuf, BLOCK * 16))
            .build()
        val pcm = ShortArray(BLOCK * 2)
        val sr = SAMPLE_RATE.toDouble()
        val smooth = 1f - exp(-1f / (0.25f * SAMPLE_RATE))
        // 1st-order high-pass coefficient for 24 Hz
        val rc = 1.0 / (TWO_PI * 24.0)
        val dt = 1.0 / sr
        val hpA = (rc / (rc + dt)).toFloat()
        var fade = 0f
        try {
            track.play()
            while (runningFlag) {
                val req = chimeRequest
                if (req != 0) { startChime(req); chimeRequest = 0 }
                var sumSq = 0.0
                var peak = 0f
                for (i in 0 until BLOCK) {
                    t += 1.0 / sr
                    for (k in curLevel.indices) {
                        val tgt = if (enabled[k]) targetLevel[k] else 0f
                        curLevel[k] += (tgt - curLevel[k]) * smooth
                    }
                    curMaster += ((if (muted) 0f else masterTarget) - curMaster) * smooth
                    fade += (1f - fade) * 0.0008f

                    // ---- Soft Rain (front-left) ----
                    val p = pink()
                    rainLp += 0.35f * (p - rainLp)          // soften top end
                    rainHp += 0.01f * (rainLp - rainHp)     // remove rumble
                    var rain = (rainLp - rainHp) * 0.9f
                    val air = 0.85f + 0.15f * sin(TWO_PI * 0.05 * t).toFloat()
                    rain *= air
                    if (dropEnv <= 0.0001f && rng.nextFloat() < 0.00035f) {
                        dropEnv = 0.25f + 0.3f * rng.nextFloat()
                        dropFreq = 1800.0 + 2500.0 * rng.nextFloat()
                    }
                    if (dropEnv > 0.0001f) {
                        dropPhase += TWO_PI * dropFreq / sr
                        rain += sin(dropPhase).toFloat() * dropEnv * 0.25f
                        dropEnv *= exp(-1f / (0.012f * SAMPLE_RATE))
                    }
                    rain *= curLevel[SoundLayer.RAIN.ordinal] * 0.5f

                    // ---- Deep Wind (front-right) ----
                    brown = (brown + 0.02f * white()) / 1.02f
                    windLp1 += 0.06f * (brown * 3.5f - windLp1)
                    windLp2 += 0.06f * (windLp1 - windLp2)
                    val gust = 0.6f + 0.4f * (0.5f + 0.5f * sin(TWO_PI * 0.07 * t).toFloat()) *
                        (0.7f + 0.3f * sin(TWO_PI * 0.023 * t + 1.3).toFloat())
                    val wind = windLp2 * gust * curLevel[SoundLayer.WIND.ordinal] * 0.9f

                    // ---- Sanctuary Pad (back-left, raised) ----
                    val freqs = doubleArrayOf(130.81, 131.4, 196.00, 196.6, 293.66, 587.33)
                    val amps = floatArrayOf(0.5f, 0.5f, 0.38f, 0.38f, 0.22f, 0.06f)
                    var pad = 0f
                    for (k in freqs.indices) {
                        padPhases[k] += TWO_PI * freqs[k] / sr
                        if (padPhases[k] > TWO_PI) padPhases[k] -= TWO_PI
                        pad += sin(padPhases[k]).toFloat() * amps[k]
                    }
                    val breathe = 0.8f + 0.2f * sin(TWO_PI * 0.06 * t).toFloat()
                    pad *= breathe * curLevel[SoundLayer.PAD.ordinal] * 0.22f

                    // ---- spatial placement (constant-power pan + far-ear delay/attenuation) ----
                    val di = delayIdx
                    rainDelay[di % rainDelay.size] = rain
                    windDelay[di % windDelay.size] = wind
                    padDelay[di % padDelay.size] = pad
                    // rain at azimuth -40 deg: louder/earlier on the left
                    val rainNear = rainDelay[(di - 0 + rainDelay.size) % rainDelay.size]
                    val rainFar = rainDelay[(di - 14 + rainDelay.size * 2) % rainDelay.size] * 0.7f
                    // wind at +40 deg: near ear is right
                    val windNear = windDelay[di % windDelay.size]
                    val windFar = windDelay[(di - 14 + windDelay.size * 2) % windDelay.size] * 0.7f
                    // pad behind-left: stronger far-ear shadow
                    val padNear = padDelay[di % padDelay.size]
                    val padFar = padDelay[(di - 22 + padDelay.size * 2) % padDelay.size] * 0.55f
                    delayIdx++

                    var l = rainNear * 0.85f + windFar * 0.6f + padNear * 0.8f
                    var r = rainFar * 0.6f + windNear * 0.85f + padFar * 0.6f

                    // ---- Binaural Focus: pure stereo, never cross-mixed ----
                    val bin = curLevel[SoundLayer.BINAURAL.ordinal]
                    if (bin > 0.0005f) {
                        binPhaseL += TWO_PI * 200.0 / sr
                        binPhaseR += TWO_PI * (200.0 + binauralBeatHz) / sr
                        if (binPhaseL > TWO_PI) binPhaseL -= TWO_PI
                        if (binPhaseR > TWO_PI) binPhaseR -= TWO_PI
                        l += sin(binPhaseL).toFloat() * bin * 0.12f
                        r += sin(binPhaseR).toFloat() * bin * 0.12f
                    }

                    // ---- chimes (raised-cosine soft attack ~80 ms, natural exponential decay) ----
                    for (k in 0 until 3) {
                        if (!chimeActive[k]) continue
                        if (chimeDelay[k] > 0) { chimeDelay[k]--; continue }
                        chimePhase[k] += TWO_PI * chimeFreq[k] / sr
                        val age = chimeAge[k]
                        val env = if (age < CHIME_ATTACK) {
                            0.5f - 0.5f * cos(PI * age / CHIME_ATTACK).toFloat()
                        } else {
                            exp(-(age - CHIME_ATTACK) / (1.4f * SAMPLE_RATE))
                        }
                        chimeAge[k] = age + 1f
                        if (env < 0.0003f && age > CHIME_ATTACK) { chimeActive[k] = false; continue }
                        val smp = (sin(chimePhase[k]) + 0.25 * sin(2 * chimePhase[k])).toFloat() * env * 0.10f
                        l += smp; r += smp
                    }

                    // ---- master safety chain ----
                    l = highPass(l, 0, hpA)
                    l = highPass(l, 1, hpA)
                    r = highPass(r, 2, hpA)
                    r = highPass(r, 3, hpA)
                    val g = curMaster * fade
                    l = softLimit(l * g)
                    r = softLimit(r * g)

                    peak = maxOf(peak, abs(l), abs(r))
                    val mono = (l + r) * 0.5f
                    sumSq += (mono * mono).toDouble()
                    pcm[2 * i] = (l * 32767f).toInt().toShort()
                    pcm[2 * i + 1] = (r * 32767f).toInt().toShort()
                }
                track.write(pcm, 0, pcm.size)
                _levels.value = SoundscapeLevels(sqrt(sumSq / BLOCK).toFloat(), peak)
            }
        } finally {
            runCatching { track.stop() }
            track.release()
        }
    }

    private fun startChime(kind: Int) {
        // kind 1: focus ended -> descending pair (E5 -> C5); kind 2: break ended -> rising pair (C5 -> E5)
        val a = if (kind == 1) 659.25 else 523.25
        val b = if (kind == 1) 523.25 else 659.25
        chimeFreq[0] = a; chimeActive[0] = true; chimeAge[0] = 0f; chimePhase[0] = 0.0; chimeDelay[0] = 0
        chimeFreq[1] = b; chimeActive[1] = true; chimeAge[1] = 0f; chimePhase[1] = 0.0; chimeDelay[1] = (0.45 * SAMPLE_RATE).toInt()
        chimeActive[2] = kind == 2
        if (kind == 2) {
            chimeFreq[2] = 783.99; chimeAge[2] = 0f; chimePhase[2] = 0.0; chimeDelay[2] = (0.9 * SAMPLE_RATE).toInt()
        }
    }

    private fun highPass(x: Float, idx: Int, a: Float): Float {
        val y = a * (hpY[idx] + x - hpX[idx])
        hpX[idx] = x
        hpY[idx] = y
        return y
    }

    /** Soft-clipping limiter: linear below 70% of the ceiling, tanh knee up to [LIMIT_CEILING]. */
    private fun softLimit(x: Float): Float {
        val knee = LIMIT_CEILING * 0.7f
        val m = abs(x)
        if (m <= knee) return x
        val y = knee + (LIMIT_CEILING - knee) * tanh((m - knee) / (LIMIT_CEILING - knee))
        return if (x < 0f) -y else y
    }
}
