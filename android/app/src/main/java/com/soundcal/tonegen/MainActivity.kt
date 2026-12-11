package com.soundcal.tonegen

import android.os.Bundle
import android.view.WindowManager
import android.widget.Button
import android.widget.RadioGroup
import android.widget.SeekBar
import android.widget.Switch
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private val engine = SineAudioEngine(sampleRate = 48000)

    private lateinit var tvStatus: TextView
    private lateinit var tvTimer: TextView
    private lateinit var tvFreqValue: TextView
    private lateinit var tvDbValue: TextView
    private lateinit var tvDurValue: TextView
    private lateinit var sbFreq: SeekBar
    private lateinit var sbDb: SeekBar
    private lateinit var sbDur: SeekBar
    private lateinit var swContinuous: Switch
    private lateinit var rgChannel: RadioGroup
    private lateinit var btnPlayStop: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        tvStatus = findViewById(R.id.tvStatus)
        tvTimer = findViewById(R.id.tvTimer)
        tvFreqValue = findViewById(R.id.tvFreqValue)
        tvDbValue = findViewById(R.id.tvDbValue)
        tvDurValue = findViewById(R.id.tvDurValue)
        sbFreq = findViewById(R.id.sbFreq)
        sbDb = findViewById(R.id.sbDb)
        sbDur = findViewById(R.id.sbDur)
        swContinuous = findViewById(R.id.swContinuous)
        rgChannel = findViewById(R.id.rgChannel)
        btnPlayStop = findViewById(R.id.btnPlayStop)

        setupControls()
        syncReadouts()
    }

    private fun setupControls() {
        // Frequency: 1000..2000 Hz (progress 0..1000)
        sbFreq.max = 1000
        sbFreq.progress = 0
        sbFreq.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                engine.frequencyHz = (1000 + progress).toDouble()
                syncReadouts()
            }
            override fun onStartTrackingTouch(seekBar: SeekBar?) {}
            override fun onStopTrackingTouch(seekBar: SeekBar?) {}
        })

        findViewById<Button>(R.id.btnFreq1000).setOnClickListener { setFreq(1000) }
        findViewById<Button>(R.id.btnFreq1500).setOnClickListener { setFreq(1500) }
        findViewById<Button>(R.id.btnFreq2000).setOnClickListener { setFreq(2000) }
        findViewById<Button>(R.id.btnFreqMinus1).setOnClickListener { setFreq(engine.frequencyHz.toInt() - 1) }
        findViewById<Button>(R.id.btnFreqPlus1).setOnClickListener { setFreq(engine.frequencyHz.toInt() + 1) }

        // dBFS: -60.0..0.0 dBFS in 0.5 dB steps (progress 0..120)
        sbDb.max = 120
        sbDb.progress = 80 // -20.0 dBFS
        sbDb.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                engine.dbfs = -60.0 + progress * 0.5
                syncReadouts()
            }
            override fun onStartTrackingTouch(seekBar: SeekBar?) {}
            override fun onStopTrackingTouch(seekBar: SeekBar?) {}
        })

        findViewById<Button>(R.id.btnDbMinus20).setOnClickListener { setDbfs(-20.0) }
        findViewById<Button>(R.id.btnDbMinus6).setOnClickListener { setDbfs(-6.0) }
        findViewById<Button>(R.id.btnDbZero).setOnClickListener { setDbfs(0.0) }

        // Duration: 0.5..300.0 s in 0.5 s steps (progress 0..599)
        sbDur.max = 599
        sbDur.progress = 9 // 5.0 s
        sbDur.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                engine.durationSec = 0.5 + progress * 0.5
                syncReadouts()
            }
            override fun onStartTrackingTouch(seekBar: SeekBar?) {}
            override fun onStopTrackingTouch(seekBar: SeekBar?) {}
        })

        swContinuous.setOnCheckedChangeListener { _, isChecked ->
            engine.continuous = isChecked
            sbDur.isEnabled = !isChecked
            syncReadouts()
        }

        rgChannel.setOnCheckedChangeListener { _, checkedId ->
            engine.channelRoute = when (checkedId) {
                R.id.rbLeft -> ChannelRoute.LEFT
                R.id.rbRight -> ChannelRoute.RIGHT
                else -> ChannelRoute.STEREO
            }
        }

        btnPlayStop.setOnClickListener {
            if (engine.isRunning) {
                stopPlayback()
            } else {
                startPlayback()
            }
        }
    }

    private fun setFreq(hz: Int) {
        val clamped = hz.coerceIn(1000, 2000)
        sbFreq.progress = clamped - 1000
        engine.frequencyHz = clamped.toDouble()
        syncReadouts()
    }

    private fun setDbfs(db: Double) {
        val clamped = db.coerceIn(-60.0, 0.0)
        sbDb.progress = ((clamped + 60.0) / 0.5).toInt()
        engine.dbfs = clamped
        syncReadouts()
    }

    private fun startPlayback() {
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        btnPlayStop.text = getString(R.string.stop_tone)
        tvStatus.text = String.format(Locale.US, "正在输出 %.0f Hz 正弦波", engine.frequencyHz)

        engine.start(
            onProgress = { elapsed, remaining ->
                runOnUiThread {
                    val target = if (engine.continuous) elapsed else remaining
                    tvTimer.text = formatSec(target)
                }
            },
            onStopped = {
                runOnUiThread {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    btnPlayStop.text = getString(R.string.start_tone)
                    tvStatus.text = getString(R.string.status_idle)
                    syncReadouts()
                }
            }
        )
    }

    private fun stopPlayback() {
        engine.stop()
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        btnPlayStop.text = getString(R.string.start_tone)
        tvStatus.text = getString(R.string.status_idle)
        syncReadouts()
    }

    private fun syncReadouts() {
        tvFreqValue.text = String.format(Locale.US, "%.0f Hz", engine.frequencyHz)
        tvDbValue.text = String.format(Locale.US, "%.1f dBFS", engine.dbfs)
        tvDurValue.text = if (engine.continuous) "连续输出" else String.format(Locale.US, "%.1f s", engine.durationSec)
        if (!engine.isRunning) {
            tvTimer.text = if (engine.continuous) "00:00.0" else formatSec(engine.durationSec)
        } else {
            tvStatus.text = String.format(Locale.US, "正在输出 %.0f Hz 正弦波", engine.frequencyHz)
        }
    }

    private fun formatSec(sec: Double): String {
        val s = sec.coerceAtLeast(0.0)
        val m = (s / 60).toInt()
        val r = s - m * 60
        return String.format(Locale.US, "%02d:%04.1f", m, r)
    }

    override fun onDestroy() {
        super.onDestroy()
        engine.stop()
    }
}
