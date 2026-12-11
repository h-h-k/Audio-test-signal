package com.soundcal.tonegen

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlin.math.PI
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin

enum class ChannelRoute { STEREO, LEFT, RIGHT }

class SineAudioEngine(
    private val sampleRate: Int = 48000
) {
    @Volatile var frequencyHz: Double = 1000.0
    @Volatile var dbfs: Double = -20.0
    @Volatile var durationSec: Double = 5.0
    @Volatile var continuous: Boolean = false
    @Volatile var channelRoute: ChannelRoute = ChannelRoute.STEREO
    @Volatile var isRunning: Boolean = false
        private set

    private var workerThread: Thread? = null

    fun start(
        onProgress: (elapsedSec: Double, remainingSec: Double) -> Unit,
        onStopped: () -> Unit
    ) {
        stop()
        isRunning = true

        val thread = Thread {
            val minBufBytes = AudioTrack.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_OUT_STEREO,
                AudioFormat.ENCODING_PCM_16BIT
            )
            val bufferFrames = max(2048, minBufBytes / 4)
            val bufferShorts = ShortArray(bufferFrames * 2)

            val track = AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setSampleRate(sampleRate)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
                        .build()
                )
                .setBufferSizeInBytes(bufferFrames * 4)
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build()

            try {
                track.play()
                var phase = 0.0
                var framesEmitted = 0L
                val totalTimedFrames = if (continuous) Long.MAX_VALUE else (durationSec * sampleRate).toLong()
                val fadeFrames = (0.015 * sampleRate).toLong()
                var currentAmp = dbfsToLinear(dbfs)
                var lastUiUpdateMs = 0L

                while (isRunning && framesEmitted < totalTimedFrames) {
                    val targetAmp = dbfsToLinear(dbfs)
                    val freq = frequencyHz.coerceIn(1000.0, 2000.0)
                    val phaseInc = 2.0 * PI * freq / sampleRate
                    val route = channelRoute
                    val lGain = if (route == ChannelRoute.RIGHT) 0.0 else 1.0
                    val rGain = if (route == ChannelRoute.LEFT) 0.0 else 1.0

                    var framesThisChunk = 0
                    for (i in 0 until bufferFrames) {
                        if (!isRunning || framesEmitted >= totalTimedFrames) break

                        // Smooth amplitude interpolation to prevent zipper noise
                        currentAmp += (targetAmp - currentAmp) * 0.002

                        var env = 1.0
                        if (framesEmitted < fadeFrames) {
                            env = framesEmitted.toDouble() / fadeFrames
                        } else if (!continuous && framesEmitted >= totalTimedFrames - fadeFrames) {
                            env = max(0.0, (totalTimedFrames - 1 - framesEmitted).toDouble() / fadeFrames)
                        }

                        val sample = (currentAmp * env * sin(phase)).coerceIn(-1.0, 1.0)
                        val leftPcm = (sample * lGain * 32767.0).roundToInt().toShort()
                        val rightPcm = (sample * rGain * 32767.0).roundToInt().toShort()

                        bufferShorts[i * 2] = leftPcm
                        bufferShorts[i * 2 + 1] = rightPcm

                        phase += phaseInc
                        if (phase >= 2.0 * PI) phase -= 2.0 * PI
                        framesEmitted++
                        framesThisChunk++
                    }

                    if (framesThisChunk > 0) {
                        track.write(bufferShorts, 0, framesThisChunk * 2)
                    }

                    val nowMs = System.currentTimeMillis()
                    if (nowMs - lastUiUpdateMs >= 50) {
                        lastUiUpdateMs = nowMs
                        val elapsed = framesEmitted.toDouble() / sampleRate
                        val remaining = if (continuous) 0.0 else max(0.0, durationSec - elapsed)
                        onProgress(elapsed, remaining)
                    }
                }
            } finally {
                isRunning = false
                try {
                    track.stop()
                    track.release()
                } catch (_: Throwable) {
                }
                onStopped()
            }
        }.apply {
            name = "SineCalibrationAudioThread"
            priority = Thread.MAX_PRIORITY
            start()
        }

        workerThread = thread
    }

    fun stop() {
        isRunning = false
        workerThread?.let { t ->
            if (t.isAlive) {
                try {
                    t.join(300)
                } catch (_: InterruptedException) {
                }
            }
        }
        workerThread = null
    }

    companion object {
        fun dbfsToLinear(db: Double): Double {
            val clamped = min(0.0, max(-60.0, db))
            return 10.0.pow(clamped / 20.0)
        }
    }
}
