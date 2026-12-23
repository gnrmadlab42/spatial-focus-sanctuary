// Spatial Focus Sanctuary - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialfocussanctuary.ui

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.gnrmadlab42.spatialfocussanctuary.SanctuarySession
import com.gnrmadlab42.spatialfocussanctuary.WINDOW_MIXER_ID
import com.gnrmadlab42.spatialfocussanctuary.audio.SoundLayer
import com.gnrmadlab42.spatialfocussanctuary.timer.TimerPhase
import com.pico.spatial.ui.design.PicoTheme
import com.pico.spatial.ui.design.Text
import com.pico.spatial.ui.platform.containers.LocalSpatialNavigator
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

/** Normalised position of each sound orb inside the room panel. */
private val orbSpots = mapOf(
    SoundLayer.RAIN to Offset(0.22f, 0.40f),
    SoundLayer.WIND to Offset(0.78f, 0.40f),
    SoundLayer.PAD to Offset(0.27f, 0.74f),
    SoundLayer.BINAURAL to Offset(0.73f, 0.74f),
)

private val orbColors = mapOf(
    SoundLayer.RAIN to Color(0xFF6FB7E8),
    SoundLayer.WIND to Color(0xFF8FA3D9),
    SoundLayer.PAD to Color(0xFFB49BE0),
    SoundLayer.BINAURAL to Color(0xFF7FD1C4),
)

/**
 * Main native PICO OS 6 Spatial panel: a calm sanctuary room drawn with Compose Canvas.
 *  - central breathing timer orb (0.03-0.12 Hz, no flashing) with progress ring and MM:SS readout,
 *  - four interactive sound-source orbs (Rain, Wind, Pad, Binaural); tap an orb to toggle it,
 *  - tap the timer orb to start/pause,
 *  - static stars, grounded floor and horizon line for a stable reference.
 */
@Composable
fun SanctuaryRoomScreen() {
    val navigator = LocalSpatialNavigator.current
    val timer by SanctuarySession.timer.state.collectAsStateWithLifecycle()
    val settings by SanctuarySession.settings.collectAsStateWithLifecycle()
    val levels by SanctuarySession.engine.levels.collectAsStateWithLifecycle()

    var time by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(Unit) {
        SanctuarySession.ensureAudio()
        val start = withFrameNanos { it }
        while (true) {
            withFrameNanos { now -> time = (now - start) / 1_000_000_000f }
        }
    }
    DisposableEffect(Unit) {
        onDispose { SanctuarySession.engine.stop() }
    }

    val stars = remember {
        val rng = Random(42)
        List(220) { Triple(rng.nextFloat(), rng.nextFloat() * 0.62f, 0.3f + 0.7f * rng.nextFloat()) }
    }

    PicoTheme {
        Box(Modifier.fillMaxSize().background(Color(0xFF070A1C))) {
            Canvas(
                modifier = Modifier
                    .fillMaxSize()
                    .pointerInput(Unit) {
                        detectTapGestures { tap ->
                            val w = size.width.toFloat()
                            val h = size.height.toFloat()
                            val unit = min(w, h)
                            if (hypot(tap.x - w / 2f, tap.y - h * 0.46f) < unit * 0.17f) {
                                SanctuarySession.timer.toggle()
                                return@detectTapGestures
                            }
                            for ((layer, spot) in orbSpots) {
                                if (hypot(tap.x - spot.x * w, tap.y - spot.y * h) < unit * 0.075f) {
                                    SanctuarySession.toggleLayer(layer)
                                    return@detectTapGestures
                                }
                            }
                        }
                    }
            ) {
                drawRoom(time, stars, settings.reducedMotion, timer.phase)
                drawTimerOrb(time, timer.progress, timer.clock, timer.phase.label, timer.running, settings.reducedMotion)
                for ((layer, spot) in orbSpots) {
                    val ls = settings.layers.getValue(layer)
                    val on = ls.enabled && !settings.muted
                    drawSoundOrb(
                        center = Offset(spot.x * size.width, spot.y * size.height),
                        radius = min(size.width, size.height) * 0.05f,
                        color = orbColors.getValue(layer),
                        label = layer.label + if (layer == SoundLayer.BINAURAL) " (optional)" else "",
                        on = on,
                        level = if (on) ls.level else 0f,
                        time = time,
                        reducedMotion = settings.reducedMotion,
                        phaseOffset = layer.ordinal * 1.7f,
                    )
                }
            }

            Column(
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .padding(20.dp)
                    .background(Color(0x55101430), RoundedCornerShape(16.dp))
                    .padding(horizontal = 18.dp, vertical = 12.dp)
            ) {
                Text(text = "Spatial Focus Sanctuary", fontSize = 26.sp, fontWeight = FontWeight.Bold, color = Color.White)
                Text(text = "Native Kotlin · PICO OS 6 Spatial SDK 6.3.4", fontSize = 14.sp, color = Color(0xFFB9C6FF))
            }

            Row(
                modifier = Modifier.align(Alignment.BottomCenter).padding(20.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SanctuaryButton(if (timer.running) "Pause" else "Start") { SanctuarySession.timer.toggle() }
                SanctuaryButton("Reset") { SanctuarySession.timer.reset() }
                SanctuaryButton("Skip") { SanctuarySession.timer.skip() }
                SanctuaryButton(if (settings.muted) "Unmute" else "Mute") { SanctuarySession.toggleMute() }
                SanctuaryButton("Soundscape & Timer") { navigator.openWindowContainer(WINDOW_MIXER_ID) }
                Text(
                    text = "Rounds ${timer.completedRounds}  ·  ${timer.preset.label}  ·  level ${(levels.rms * 100).toInt()}%",
                    fontSize = 14.sp,
                    color = Color(0xFFDDE4FF),
                )
            }
        }
    }
}

private fun lerpColor(a: Color, b: Color, t: Float): Color = Color(
    red = a.red + (b.red - a.red) * t,
    green = a.green + (b.green - a.green) * t,
    blue = a.blue + (b.blue - a.blue) * t,
    alpha = 1f,
)

private fun DrawScope.drawRoom(
    time: Float,
    stars: List<Triple<Float, Float, Float>>,
    reducedMotion: Boolean,
    phase: TimerPhase,
) {
    val breakTint = if (phase == TimerPhase.BREAK) 1f else 0f
    val top = lerpColor(Color(0xFF070A1C), Color(0xFF14101A), breakTint)
    val bottom = lerpColor(Color(0xFF10183A), Color(0xFF1E1A22), breakTint)
    drawRect(Brush.verticalGradient(listOf(top, bottom, Color(0xFF05060F))))
    for ((x, y, b) in stars) {
        drawCircle(Color(0xFFDCE6FF).copy(alpha = 0.55f * b), radius = 1.2f + b, center = Offset(x * size.width, y * size.height))
    }
    // horizon line and grounded floor
    val horizon = size.height * 0.64f
    drawLine(Color(0xFF3A4A80).copy(alpha = 0.5f), Offset(0f, horizon), Offset(size.width, horizon), 1.5f)
    drawRect(
        Brush.verticalGradient(listOf(Color(0xFF0B1230), Color(0xFF04050C)), startY = horizon, endY = size.height),
        topLeft = Offset(0f, horizon),
        size = Size(size.width, size.height - horizon),
    )
    // floor rings (perspective ellipses), very slow shimmer at most
    val shimmer = if (reducedMotion) 0f else 0.05f * sin(2.0 * PI * 0.03 * time).toFloat()
    for (k in 1..4) {
        val rw = size.width * (0.12f + k * 0.1f)
        val rh = size.height * (0.025f + k * 0.035f)
        drawOval(
            Color(0xFF5C6FB0).copy(alpha = (0.28f - k * 0.04f + shimmer).coerceIn(0.05f, 0.4f)),
            topLeft = Offset(size.width / 2f - rw, size.height * 0.86f - rh),
            size = Size(rw * 2f, rh * 2f),
            style = Stroke(width = 1.5f),
        )
    }
}

private fun DrawScope.drawTimerOrb(
    time: Float,
    progress: Float,
    clock: String,
    phaseLabel: String,
    running: Boolean,
    reducedMotion: Boolean,
) {
    val unit = min(size.width, size.height)
    val c = Offset(size.width / 2f, size.height * 0.46f)
    // breathing between 0.12 Hz while running and 0.05 Hz while idle; reduced motion lowers amplitude
    val hz = if (running) 0.12f else 0.05f
    val amp = if (reducedMotion) 0.012f else 0.045f
    val breath = 1f + amp * sin(2.0 * PI * hz * time).toFloat()
    val r = unit * 0.15f * breath

    val isBreak = phaseLabel == "BREAK"
    val inner = if (isBreak) Color(0xFFE8B978) else Color(0xFF5FB8C9)
    val outer = if (isBreak) Color(0xFF8FAE8B) else Color(0xFF3C3F8F)

    drawCircle(
        Brush.radialGradient(listOf(inner.copy(alpha = 0.25f), Color.Transparent), center = c, radius = r * 2.1f),
        radius = r * 2.1f, center = c,
    )
    drawCircle(Brush.radialGradient(listOf(inner.copy(alpha = 0.95f), outer), center = c, radius = r), radius = r, center = c)

    // progress ring
    val ringR = unit * 0.175f
    drawCircle(Color.White.copy(alpha = 0.12f), radius = ringR, center = c, style = Stroke(width = 8f))
    drawArc(
        color = Color.White.copy(alpha = 0.85f),
        startAngle = -90f,
        sweepAngle = 360f * progress.coerceIn(0f, 1f),
        useCenter = false,
        topLeft = Offset(c.x - ringR, c.y - ringR),
        size = Size(ringR * 2f, ringR * 2f),
        style = Stroke(width = 8f, cap = StrokeCap.Round),
    )

    val canvas = drawContext.canvas.nativeCanvas
    val clockPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = android.graphics.Color.WHITE
        textSize = unit * 0.075f
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
    }
    val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = 0xFFE6ECFF.toInt()
        textSize = unit * 0.03f
        textAlign = Paint.Align.CENTER
        letterSpacing = 0.2f
    }
    canvas.drawText(clock, c.x, c.y + unit * 0.015f, clockPaint)
    canvas.drawText(if (running) phaseLabel else "$phaseLabel · PAUSED", c.x, c.y + unit * 0.065f, labelPaint)
}

private fun DrawScope.drawSoundOrb(
    center: Offset,
    radius: Float,
    color: Color,
    label: String,
    on: Boolean,
    level: Float,
    time: Float,
    reducedMotion: Boolean,
    phaseOffset: Float,
) {
    // 0.10 Hz breathing, smaller when reduced motion is on
    val amp = if (reducedMotion) 0.01f else 0.035f
    val breath = 1f + amp * sin(2.0 * PI * 0.10 * time + phaseOffset).toFloat()
    val r = radius * breath * (if (on) 1f else 0.82f)
    val alpha = if (on) 0.55f + 0.4f * level else 0.22f
    drawCircle(
        Brush.radialGradient(listOf(color.copy(alpha = alpha * 0.6f), Color.Transparent), center = center, radius = r * 2.2f),
        radius = r * 2.2f, center = center,
    )
    drawCircle(
        Brush.radialGradient(listOf(Color.White.copy(alpha = alpha * 0.8f), color.copy(alpha = alpha)), center = center, radius = r),
        radius = r, center = center,
    )
    drawCircle(color.copy(alpha = if (on) 0.9f else 0.35f), radius = r, center = center, style = Stroke(width = 2.5f))
    if (on) {
        // level arc around the orb
        drawArc(
            color = Color.White.copy(alpha = 0.7f),
            startAngle = 135f,
            sweepAngle = 270f * level.coerceIn(0f, 1f),
            useCenter = false,
            topLeft = Offset(center.x - r * 1.3f, center.y - r * 1.3f),
            size = Size(r * 2.6f, r * 2.6f),
            style = Stroke(width = 4f, cap = StrokeCap.Round),
        )
    }
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        this.color = if (on) android.graphics.Color.WHITE else 0xFF9AA6CC.toInt()
        textSize = radius * 0.42f
        textAlign = Paint.Align.CENTER
    }
    drawContext.canvas.nativeCanvas.drawText(if (on) label else "$label · off", center.x, center.y + r * 1.3f + radius * 0.75f, paint)
}

