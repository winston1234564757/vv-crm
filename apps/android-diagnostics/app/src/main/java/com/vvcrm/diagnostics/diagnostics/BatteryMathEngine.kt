package com.vvcrm.diagnostics.diagnostics

import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Pure, deterministic battery physics & statistical engine (zero Android framework dependencies).
 * Powers MobiMarket Battery Lab v3:
 * - Unit/polarity/2S normalization
 * - Arrhenius bidirectional temperature & SOC compensation
 * - PCM-aware capacity-normalized DCIR (2-pulse HPPC)
 * - Dynamic synthetic counter detection
 * - OLS linear regression + R² quality gate for charging coulometry
 * - Calibrated OCV-interval USB tester math
 * - Strict Tier Verdict with Cross-Check Red Flags (zero double-fusion)
 */
object BatteryMathEngine {

    enum class CurrentDomain {
        CELL,
        USB_BUS,
        COULOMB_DELTA,
        UNAVAILABLE
    }

    enum class ConfidenceGrade(val code: String, val labelUk: String) {
        A_PLUS("A+", "Еталон A+ (±2–3%)"),
        A("A", "Висока A (±4–5%)"),
        B("B", "Апаратний BMS B (±3–7%)"),
        C("C", "Орієнтовно DCIR C (±10%)"),
        MANUAL("MANUAL", "Вручну / USB-тестер"),
        NONE("NONE", "Потрібен тест")
    }

    enum class CounterAuthenticity(val code: String) {
        HARDWARE("HARDWARE"),
        SYNTHETIC("SYNTHETIC"),
        UNKNOWN("UNKNOWN")
    }

    enum class UsbChargeMode(val code: String, val labelUk: String, val efficiency: Double) {
        STANDARD_5V("5v", "5V (Звичайна ~88%)", 0.88),
        FAST_QC_PD("qc_pd", "QC / PD 9–12V (~86%)", 0.86),
        DIRECT_PPS("pps", "PPS / Direct (~93%)", 0.93)
    }

    data class NormalizedCurrentResult(
        val ma: Int?,
        val detectedMicroAmps: Boolean?
    )

    data class PolarityResult(
        val signedMa: Int,
        val detectedInverted: Boolean?
    )

    data class DualCellDetection(
        val isDualCell: Boolean,
        val voltageDivisor: Int,
        val capacityMultiplier: Int,
        val normalizedCellVoltageMv: Int
    )

    data class BoundaryPoint(
        val deltaPct: Int,
        val addedMah: Double
    )

    data class CoulombRegressionResult(
        val estimatedFullMah: Int,
        val healthPct: Int?,
        val slopeMahPerPct: Double,
        val rSquared: Double,
        val deltaPct: Int,
        val pointCount: Int,
        val outlierSteps: Int,
        val isLinearValid: Boolean,
        val grade: ConfidenceGrade
    )

    data class HppcPulseMeasurement(
        val vIdleMv: Int,
        val iIdleMa: Int,
        val vLoadMv: Int,
        val iLoadMa: Int,
        val vRecoveryMv: Int,
        val iRecoveryMa: Int
    )

    data class NormalizedDcirResult(
        val rawMohm: Int,
        val tempCompensatedMohm: Int,
        val socCompensatedMohm: Int,
        val normalized4500Mohm: Int,
        val asrMohmAh: Int,
        val powerGradeUk: String,
        val fallbackHealthPct: Int
    )

    data class HppcEvaluation(
        val pulse1Mohm: Int?,
        val pulse2Mohm: Int?,
        val combinedRawMohm: Int?,
        val spreadRatio: Double?,
        val isStable: Boolean,
        val normalizedDcir: NormalizedDcirResult?,
        val unrecoveredMvPerAmp: Double?
    )

    data class UsbTesterResult(
        val estimatedFullMah: Int,
        val healthPct: Int,
        val averageCellVoltageV: Double,
        val netAddedMah: Double,
        val deltaPct: Double
    )

    data class BatteryVerdictInput(
        val designMah: Int?,
        val sysfsDesignMah: Int?,
        val calibrationMah: Int?,
        val calibrationHealthPct: Int?,
        val calibrationDeltaPct: Int,
        val calibrationR2: Double?,
        val calibrationGrade: ConfidenceGrade?,
        val usbTesterHealthPct: Int?,
        val usbTesterMah: Int?,
        val usbTesterDeltaPct: Int,
        val usbTesterNote: String?,
        val androidSohPct: Int?,
        val directSysfsSohPct: Int?,
        val fgFullCapNomMah: Int?,
        val sysfsChargeFullMah: Int?,
        val coulombFullMah: Int?,
        val counterAuthenticity: CounterAuthenticity,
        val hppcDcirNormalizedMohm: Int?,
        val hppcDcirRawMohm: Int?,
        val hppcPowerGradeUk: String?,
        val hppcFallbackHealthPct: Int?,
        val hppcUnstable: Boolean = false,
        val cycleCount: Int? = null,
        val isDualCell: Boolean = false
    )

    data class BatteryVerdict(
        val healthPct: Int?,
        val estimatedFullMah: Int?,
        val grade: ConfidenceGrade,
        val methodLabel: String,
        val warningFlags: List<String>
    )

    /**
     * Fixes the classic Android microamp vs milliamp unit ambiguity:
     * Once microamperes are detected (> 15,000 raw), EVERY subsequent sample from that sensor
     * is divided by 1000 — including low idle/CV currents (e.g. 3,500 uA -> 3 mA, NEVER 3,500 mA).
     */
    fun normalizeCurrentReading(
        raw: Long,
        fromSysfs: Boolean,
        knownMicroAmps: Boolean?
    ): NormalizedCurrentResult {
        if (raw == Long.MIN_VALUE || raw == 0L) {
            return NormalizedCurrentResult(null, knownMicroAmps)
        }
        val absVal = abs(raw)
        if (fromSysfs) {
            val isMicro = knownMicroAmps == true || absVal > 15_000L
            val ma = if (isMicro) (raw / 1000L).toInt() else raw.toInt()
            return NormalizedCurrentResult(
                ma = ma.takeIf { it != 0 || absVal >= 500L },
                detectedMicroAmps = if (isMicro) true else knownMicroAmps
            )
        }

        if (absVal > 15_000L) {
            return NormalizedCurrentResult(
                ma = (raw / 1000L).toInt(),
                detectedMicroAmps = true
            )
        }
        if (knownMicroAmps == true) {
            val ma = (raw / 1000L).toInt()
            return NormalizedCurrentResult(
                ma = if (ma == 0 && absVal >= 500L) (if (raw > 0) 1 else -1) else ma,
                detectedMicroAmps = true
            )
        }
        return NormalizedCurrentResult(
            ma = raw.toInt(),
            detectedMicroAmps = knownMicroAmps
        )
    }

    /**
     * Resolves OEM current sign polarity both while discharging AND while charging.
     * Standard AOSP convention: positive (+) = charging into cell, negative (-) = discharging from cell.
     */
    fun resolvePolarity(
        rawMa: Int,
        isChargingHint: Boolean,
        isDischargingHint: Boolean,
        knownInverted: Boolean?,
        chargeCounterDeltaMah: Double? = null
    ): PolarityResult {
        if (rawMa == 0) return PolarityResult(0, knownInverted)

        var inverted = knownInverted
        if (isDischargingHint && !isChargingHint && abs(rawMa) >= 40) {
            inverted = rawMa > 0
        } else if (isChargingHint && !isDischargingHint) {
            if (chargeCounterDeltaMah != null && chargeCounterDeltaMah >= 2.0 && abs(rawMa) >= 80) {
                inverted = rawMa < 0
            } else if (inverted == null && abs(rawMa) >= 250) {
                inverted = rawMa < 0
            }
        }

        val signCorrected = if (inverted == true) -rawMa else rawMa
        val finalMa = if (isDischargingHint && !isChargingHint) -abs(signCorrected) else signCorrected
        return PolarityResult(finalMa, inverted)
    }

    /**
     * Detects 2S Dual-Cell series packs (7.2–8.9V or half-capacity split fuel gauges common on
     * OnePlus, OPPO, Realme, Vivo, Xiaomi 65W–150W devices) so they don't report 50% on new batteries.
     */
    fun detectDualCellConfig(
        rawVoltageMv: Int,
        sysfsDesignMah: Int?,
        profileDesignMah: Int?,
        rawGaugeFullMah: Int?,
        hasDualCellSysfsHint: Boolean = false
    ): DualCellDetection {
        val voltageIs2S = rawVoltageMv in 5800..9400
        val voltageDivisor = if (voltageIs2S) 2 else 1
        val normalizedCellMv = rawVoltageMv / voltageDivisor

        val sysfsHalfOfProfile = sysfsDesignMah != null &&
            profileDesignMah != null &&
            profileDesignMah >= 3200 &&
            (sysfsDesignMah.toDouble() / profileDesignMah.toDouble()) in 0.44..0.56

        val gaugeHalfOfProfile = (voltageIs2S || hasDualCellSysfsHint) &&
            rawGaugeFullMah != null &&
            profileDesignMah != null &&
            profileDesignMah >= 3200 &&
            (rawGaugeFullMah.toDouble() / profileDesignMah.toDouble()) in 0.40..0.56

        val isDualCell = voltageIs2S || sysfsHalfOfProfile || hasDualCellSysfsHint
        val capacityMultiplier = if (sysfsHalfOfProfile || gaugeHalfOfProfile) 2 else 1

        return DualCellDetection(
            isDualCell = isDualCell,
            voltageDivisor = voltageDivisor,
            capacityMultiplier = capacityMultiplier,
            normalizedCellVoltageMv = normalizedCellMv
        )
    }

    /**
     * Standard Li-ion / Li-poly Open-Circuit Voltage (OCV) curve in millivolts for SOC 0..100%,
     * scaled dynamically to cell chemistry max voltage (4.20V .. 4.50V).
     */
    fun expectedOcvMv(socPct: Int, maxCellMv: Int = 4400): Int {
        val s = socPct.coerceIn(0, 100)
        val table = listOf(
            0 to 3400,
            5 to 3580,
            10 to 3645,
            15 to 3682,
            20 to 3718,
            30 to 3765,
            40 to 3802,
            50 to 3842,
            60 to 3895,
            70 to 3965,
            80 to 4050,
            90 to 4165,
            95 to 4245,
            100 to 4350
        )
        var baseMv = 3850
        for (i in 0 until table.size - 1) {
            val (s0, v0) = table[i]
            val (s1, v1) = table[i + 1]
            if (s in s0..s1) {
                val t = (s - s0).toDouble() / (s1 - s0).toDouble()
                baseMv = (v0 + t * (v1 - v0)).roundToInt()
                break
            }
        }
        val chemDelta = (maxCellMv - 4350).coerceIn(-150, 150)
        val upperWeight = ((s - 30).coerceAtLeast(0)) / 70.0
        return (baseMv + chemDelta * upperWeight).roundToInt()
    }

    /**
     * Integrates the OCV curve across [startSoc, endSoc] to obtain true mean cell voltage
     * for that exact charge interval (eliminates instant-voltage error in USB tester math).
     */
    fun averageOcvMvInRange(startSoc: Int, endSoc: Int, maxCellMv: Int = 4400): Double {
        val lo = min(startSoc, endSoc).coerceIn(0, 100)
        val hi = max(startSoc, endSoc).coerceIn(0, 100)
        if (lo == hi) return expectedOcvMv(lo, maxCellMv).toDouble()
        var sum = 0.0
        var count = 0
        for (s in lo..hi) {
            sum += expectedOcvMv(s, maxCellMv)
            count++
        }
        return sum / count
    }

    /**
     * Bidirectional Arrhenius temperature compensation to reference 25°C (298.15 K).
     * B = Ea / R ≈ 2650 K (Ea ≈ 22 kJ/mol for smartphone Li-ion electrolyte + charge transfer).
     * - Cold battery (< 25°C): measured R is inflated -> scales DOWN to 25°C equivalent.
     * - Warm battery (> 25°C): measured R is artificially low -> scales UP to 25°C equivalent.
     */
    fun arrheniusCompensateDcir(rawMohm: Int, tempC: Double): Int {
        if (rawMohm <= 0) return 0
        if (tempC <= -10.0 || tempC >= 70.0) return rawMohm
        val clampedTempC = tempC.coerceIn(5.0, 50.0)
        val tKelvin = clampedTempC + 273.15
        val tRefKelvin = 298.15
        val arrheniusB = 2650.0
        val factor = exp(-arrheniusB * ((1.0 / tKelvin) - (1.0 / tRefKelvin)))
        return (rawMohm * factor).roundToInt().coerceIn(35, 2500)
    }

    /**
     * Applies Arrhenius temperature compensation, SOC bath-tub compensation, and PCM-aware
     * capacity normalization so a 3,000 mAh compact phone and a 5,500 mAh phone are scored fairly.
     */
    fun computeNormalizedDcir(
        rawMohm: Int,
        tempC: Double,
        socPct: Int,
        designMah: Int
    ): NormalizedDcirResult {
        val tempComp = arrheniusCompensateDcir(rawMohm, tempC)

        val socFactor = when {
            socPct in 1..24 -> 1.0 + 0.025 * (25 - socPct)
            socPct in 91..100 -> 1.0 + 0.015 * (socPct - 90)
            else -> 1.0
        }
        val socComp = (tempComp / socFactor).roundToInt().coerceIn(35, 2500)

        // Subtract typical protection circuit (PCM) + FPC connector resistance (~35 mΩ)
        // before scaling cell resistance by capacity (R_cell ∝ 1 / C_design).
        val effectiveDesignMah = designMah.coerceIn(1500, 12_000)
        val cellOnlyMohm = max(15.0, socComp - 35.0)
        val asrMohmAh = (cellOnlyMohm * (effectiveDesignMah / 1000.0)).roundToInt()
        val normalized4500 = (35.0 + (asrMohmAh / 4.5)).roundToInt().coerceIn(45, 2200)

        val powerGradeUk = when {
            normalized4500 <= 115 -> "Відмінна хімія"
            normalized4500 <= 170 -> "Норма"
            normalized4500 <= 245 -> "Помірний знос"
            normalized4500 <= 350 -> "Високий знос"
            else -> "Критичний знос"
        }

        val fallbackPct = interpolateDcirToFallbackSoH(normalized4500)

        return NormalizedDcirResult(
            rawMohm = rawMohm,
            tempCompensatedMohm = tempComp,
            socCompensatedMohm = socComp,
            normalized4500Mohm = normalized4500,
            asrMohmAh = asrMohmAh,
            powerGradeUk = powerGradeUk,
            fallbackHealthPct = fallbackPct
        )
    }

    private fun interpolateDcirToFallbackSoH(normalized4500Mohm: Int): Int {
        val curve = listOf(
            75 to 98,
            115 to 93,
            165 to 87,
            235 to 78,
            330 to 66,
            460 to 54,
            650 to 40
        )
        if (normalized4500Mohm <= curve.first().first) return curve.first().second
        if (normalized4500Mohm >= curve.last().first) return curve.last().second
        for (i in 0 until curve.size - 1) {
            val (r0, p0) = curve[i]
            val (r1, p1) = curve[i + 1]
            if (normalized4500Mohm in r0..r1) {
                val t = (normalized4500Mohm - r0).toDouble() / (r1 - r0).toDouble()
                return (p0 + t * (p1 - p0)).roundToInt().coerceIn(35, 98)
            }
        }
        return 75
    }

    /**
     * Computes pure differential DCIR from 1 or 2 HPPC load pulses (average of step-down and step-up
     * eliminates OCV bias and never mixes in fabricated OCV-curve errors).
     */
    fun evaluateHppcPulses(
        pulse1: HppcPulseMeasurement?,
        pulse2: HppcPulseMeasurement?,
        tempC: Double,
        socPct: Int,
        designMah: Int
    ): HppcEvaluation {
        fun calcPulseMohm(p: HppcPulseMeasurement?): Int? {
            if (p == null) return null
            val dIDown = p.iLoadMa - p.iIdleMa
            val dVDown = p.vIdleMv - p.vLoadMv
            val rDown = if (dIDown >= 300 && dVDown >= 8) {
                (dVDown.toDouble() / (dIDown / 1000.0))
            } else null

            val dIUp = p.iLoadMa - p.iRecoveryMa
            val dVUp = p.vRecoveryMv - p.vLoadMv
            val rUp = if (dIUp >= 300 && dVUp >= 8) {
                (dVUp.toDouble() / (dIUp / 1000.0))
            } else null

            val raw = when {
                rDown != null && rUp != null -> (rDown + rUp) / 2.0
                rDown != null -> rDown
                rUp != null -> rUp
                else -> null
            } ?: return null

            return raw.roundToInt().coerceIn(35, 2200)
        }

        val r1 = calcPulseMohm(pulse1)
        val r2 = calcPulseMohm(pulse2)

        val (combinedRaw, spreadRatio, isStable) = when {
            r1 != null && r2 != null -> {
                val avg = ((r1 + r2) / 2.0).roundToInt()
                val spread = abs(r1 - r2).toDouble() / max(1.0, avg.toDouble())
                Triple(avg, spread, spread <= 0.30)
            }
            r1 != null -> Triple(r1, null, true)
            r2 != null -> Triple(r2, null, true)
            else -> Triple(null, null, false)
        }

        val normalized = combinedRaw?.let {
            computeNormalizedDcir(it, tempC, socPct, designMah)
        }

        val unrecoveredPerAmp = if (pulse1 != null && pulse2 != null && pulse2.iLoadMa >= 300) {
            val unrecMv = (pulse1.vIdleMv - pulse2.vRecoveryMv).coerceAtLeast(0)
            val avgLoadA = ((pulse1.iLoadMa + pulse2.iLoadMa) / 2.0) / 1000.0
            if (avgLoadA >= 0.3) unrecMv / avgLoadA else null
        } else null

        return HppcEvaluation(
            pulse1Mohm = r1,
            pulse2Mohm = r2,
            combinedRawMohm = combinedRaw,
            spreadRatio = spreadRatio,
            isStable = isStable,
            normalizedDcir = normalized,
            unrecoveredMvPerAmp = unrecoveredPerAmp
        )
    }

    /**
     * Objective, dynamic test for synthetic CHARGE_COUNTER:
     * A real coulomb counter decrements continuously during a 20s load burst (8–20 mAh drained),
     * even when the integer battery percentage stays unchanged.
     * A synthetic OEM counter (DesignMah * SOC%) stays frozen at delta == 0 until SOC ticks down.
     */
    fun evaluateCounterAuthenticity(
        socStart: Int,
        socEnd: Int,
        drainedMah: Double,
        counterStartMah: Int?,
        counterEndMah: Int?
    ): CounterAuthenticity {
        if (counterStartMah == null || counterEndMah == null || counterStartMah <= 0) {
            return CounterAuthenticity.UNKNOWN
        }
        val counterDelta = counterStartMah - counterEndMah
        if (socStart == socEnd && drainedMah >= 4.0) {
            return when {
                counterDelta <= 0 -> CounterAuthenticity.SYNTHETIC
                counterDelta.toDouble() in (drainedMah * 0.25)..(drainedMah * 3.0) -> CounterAuthenticity.HARDWARE
                else -> CounterAuthenticity.UNKNOWN
            }
        }
        if (socStart > socEnd && drainedMah >= 4.0) {
            // If SOC dropped by 1% and counter jumped by a huge discrete chunk (~design/100) far exceeding drainedMah
            val ratio = counterDelta.toDouble() / max(1.0, drainedMah)
            return when {
                counterDelta <= 0 -> CounterAuthenticity.SYNTHETIC
                ratio in 0.35..2.5 -> CounterAuthenticity.HARDWARE
                ratio > 3.5 -> CounterAuthenticity.SYNTHETIC
                else -> CounterAuthenticity.UNKNOWN
            }
        }
        return CounterAuthenticity.UNKNOWN
    }

    /**
     * Ordinary Least Squares (OLS) linear regression across exact integer-% transition boundaries.
     * Eliminates the +6.6% sawtooth error of unaligned endpoints and automatically produces R²
     * linearity score to validate measurement integrity.
     */
    fun fitCoulombRegression(
        points: List<BoundaryPoint>,
        designMah: Int?,
        interrupted: Boolean = false,
        lostGapRatio: Double = 0.0
    ): CoulombRegressionResult? {
        val sorted = points.distinctBy { it.deltaPct }.sortedBy { it.deltaPct }
        if (sorted.size < 2) return null
        val maxDelta = sorted.last().deltaPct
        if (maxDelta < 5) return null

        val n = sorted.size.toDouble()
        val meanX = sorted.sumOf { it.deltaPct.toDouble() } / n
        val meanY = sorted.sumOf { it.addedMah } / n

        var sxx = 0.0
        var sxy = 0.0
        var syy = 0.0
        for (p in sorted) {
            val dx = p.deltaPct.toDouble() - meanX
            val dy = p.addedMah - meanY
            sxx += dx * dx
            sxy += dx * dy
            syy += dy * dy
        }
        if (sxx <= 1e-9 || sxy <= 0.0) return null

        val slope = sxy / sxx
        val intercept = meanY - slope * meanX

        var ssRes = 0.0
        for (p in sorted) {
            val pred = intercept + slope * p.deltaPct
            val err = p.addedMah - pred
            ssRes += err * err
        }
        val rSquared = if (syy > 1e-9) (1.0 - ssRes / syy).coerceIn(0.0, 1.0) else 1.0

        // Check per-percent step consistency for outlier glitches
        val stepRates = mutableListOf<Double>()
        for (i in 1 until sorted.size) {
            val dPct = sorted[i].deltaPct - sorted[i - 1].deltaPct
            val dMah = sorted[i].addedMah - sorted[i - 1].addedMah
            if (dPct > 0 && dMah > 0) {
                stepRates.add(dMah / dPct.toDouble())
            }
        }
        val medianStep = if (stepRates.isNotEmpty()) {
            val s = stepRates.sorted()
            s[s.size / 2]
        } else slope

        val outliers = stepRates.count { rate ->
            rate > medianStep * 2.5 || rate < medianStep * 0.25
        }

        val estFullMah = (slope * 100.0).roundToInt()
        if (estFullMah !in 400..20_000) return null

        val healthPct = designMah?.takeIf { it > 0 }?.let {
            ((estFullMah.toDouble() / it.toDouble()) * 100.0).roundToInt().coerceIn(10, 100)
        }

        val isLinearValid = rSquared >= 0.96 && outliers <= max(1, sorted.size / 5)

        val grade = when {
            !isLinearValid -> ConfidenceGrade.C
            maxDelta >= 25 && rSquared >= 0.990 && !interrupted && lostGapRatio <= 0.05 -> ConfidenceGrade.A_PLUS
            maxDelta >= 15 && rSquared >= 0.980 && lostGapRatio <= 0.12 -> ConfidenceGrade.A
            else -> ConfidenceGrade.C
        }

        return CoulombRegressionResult(
            estimatedFullMah = estFullMah,
            healthPct = healthPct,
            slopeMahPerPct = slope,
            rSquared = rSquared,
            deltaPct = maxDelta,
            pointCount = sorted.size,
            outlierSteps = outliers,
            isLinearValid = isLinearValid,
            grade = grade
        )
    }

    /**
     * Calibrated external USB power meter calculation:
     * Uses integrated OCV across [startPct, endPct] + charging polarization (+90 mV),
     * charger topology efficiency (5V / QC-PD / PPS), and optional idle phone draw (~0.45W).
     */
    fun computeUsbTesterCapacity(
        whAdded: Double,
        startPct: Int,
        endPct: Int,
        mode: UsbChargeMode,
        designMah: Int,
        durationMinutes: Double? = null,
        maxCellMv: Int = 4400
    ): UsbTesterResult? {
        val deltaPct = (endPct - startPct).toDouble()
        if (whAdded <= 0.15 || deltaPct < 5.0 || designMah !in 500..20_000) return null
        if (startPct !in 0..95 || endPct !in 5..100 || endPct <= startPct) return null

        val avgOcvMv = averageOcvMvInRange(startPct, endPct, maxCellMv)
        // Under charging current, cell terminal voltage sits ~80–110 mV above OCV
        val avgChargeCellV = (avgOcvMv + 90.0) / 1000.0
        val idlePhoneWh = ((durationMinutes ?: 0.0).coerceIn(0.0, 600.0) / 60.0) * 0.45
        val netBatteryWh = (whAdded * mode.efficiency - idlePhoneWh).coerceAtLeast(whAdded * 0.40)

        val netAddedMah = (netBatteryWh / avgChargeCellV) * 1000.0
        val estFullMah = (netAddedMah / (deltaPct / 100.0)).roundToInt()
        if (estFullMah !in 400..20_000) return null

        val healthPct = ((estFullMah.toDouble() / designMah.toDouble()) * 100.0)
            .roundToInt()
            .coerceIn(10, 100)

        return UsbTesterResult(
            estimatedFullMah = estFullMah,
            healthPct = healthPct,
            averageCellVoltageV = avgChargeCellV,
            netAddedMah = netAddedMah,
            deltaPct = deltaPct
        )
    }

    /**
     * Strict Tiering Verdict Resolver — ZERO double-fusion, ZERO silent cap at 92%,
     * plus transparent Cross-Check Red Flags when DCIR/cycles contradict reported SoH.
     */
    fun resolveBatteryVerdict(input: BatteryVerdictInput): BatteryVerdict {
        val warnings = mutableListOf<String>()
        if (input.isDualCell) {
            warnings.add("Dual-Cell (2S) архітектура — застосовано 2S-нормалізацію")
        }
        if (input.hppcUnstable) {
            warnings.add("Нестабільний струм/тротлінг під час HPPC-тесту — повторіть після охолодження")
        }

        // Tier 1A: Validated Charging Coulometry (OLS Regression)
        val tier1AValid = input.calibrationHealthPct != null &&
            input.calibrationDeltaPct >= 15 &&
            (input.calibrationR2 == null || input.calibrationR2 >= 0.96)

        // Tier 1B: Calibrated External USB Tester
        val tier1BValid = input.usbTesterHealthPct != null && input.usbTesterDeltaPct >= 15

        // Tier 2: Hardware BMS / Fuel Gauge (strictly domain-consistent: rated ÷ rated)
        val tier2: Triple<Int, Int?, String>? = when {
            input.androidSohPct != null && input.androidSohPct in 10..100 -> {
                val est = input.designMah?.let { ((it * input.androidSohPct) / 100.0).roundToInt() }
                Triple(input.androidSohPct, est, "Android System SoH API")
            }
            input.directSysfsSohPct != null && input.directSysfsSohPct in 10..100 -> {
                val est = input.designMah?.let { ((it * input.directSysfsSohPct) / 100.0).roundToInt() }
                Triple(input.directSysfsSohPct, est, "Апаратний регістр контролера (fg_asoc / SoH)")
            }
            input.fgFullCapNomMah != null && (input.sysfsDesignMah ?: input.designMah) != null -> {
                val denom = input.sysfsDesignMah ?: input.designMah!!
                val pct = ((input.fgFullCapNomMah.toDouble() / denom.toDouble()) * 100.0).roundToInt().coerceIn(10, 100)
                val est = input.designMah?.let { ((it * pct) / 100.0).roundToInt() } ?: input.fgFullCapNomMah
                Triple(pct, est, "Fuel Gauge (fg_fullcapnom)")
            }
            input.sysfsChargeFullMah != null && input.sysfsDesignMah != null && input.sysfsDesignMah > 0 &&
                input.counterAuthenticity != CounterAuthenticity.SYNTHETIC -> {
                // Same sysfs domain: Rated charge_full ÷ Rated charge_full_design (no 0.955 hack needed!)
                val pct = ((input.sysfsChargeFullMah.toDouble() / input.sysfsDesignMah.toDouble()) * 100.0)
                    .roundToInt().coerceIn(10, 100)
                val est = input.designMah?.let { ((it * pct) / 100.0).roundToInt() } ?: input.sysfsChargeFullMah
                Triple(pct, est, "Kernel BMS (charge_full / charge_full_design)")
            }
            input.coulombFullMah != null && input.designMah != null && input.designMah > 0 &&
                input.counterAuthenticity != CounterAuthenticity.SYNTHETIC -> {
                val pct = ((input.coulombFullMah.toDouble() / input.designMah.toDouble()) * 100.0)
                    .roundToInt().coerceIn(10, 100)
                val verifiedTag = if (input.counterAuthenticity == CounterAuthenticity.HARDWARE) " (перевірено)" else ""
                Triple(pct, input.coulombFullMah, "Апаратний Coulomb Fuel Gauge$verifiedTag")
            }
            else -> null
        }

        val (finalPct, finalMah, finalGrade, finalMethod) = when {
            tier1AValid -> {
                val grade = input.calibrationGrade ?: ConfidenceGrade.A
                val r2Str = input.calibrationR2?.let { " • R²=${"%.3f".format(it)}" } ?: ""
                val estMah = input.calibrationMah
                    ?: input.designMah?.let { ((it * input.calibrationHealthPct!!) / 100.0).roundToInt() }
                Quad(
                    input.calibrationHealthPct!!,
                    estMah,
                    grade,
                    "Кулонометрія зарядкою (+${input.calibrationDeltaPct}%$r2Str)"
                )
            }
            tier1BValid -> {
                val estMah = input.usbTesterMah
                    ?: input.designMah?.let { ((it * input.usbTesterHealthPct!!) / 100.0).roundToInt() }
                Quad(
                    input.usbTesterHealthPct!!,
                    estMah,
                    ConfidenceGrade.A,
                    input.usbTesterNote ?: "Зовнішній USB-тестер (+${input.usbTesterDeltaPct}%)"
                )
            }
            tier2 != null -> {
                Quad(tier2.first, tier2.second, ConfidenceGrade.B, tier2.third)
            }
            input.hppcFallbackHealthPct != null && input.hppcFallbackHealthPct in 10..100 -> {
                val estMah = input.designMah?.let { ((it * input.hppcFallbackHealthPct) / 100.0).roundToInt() }
                val dcirStr = input.hppcDcirNormalizedMohm?.let { " ($it mΩ норм.)" } ?: ""
                Quad(
                    input.hppcFallbackHealthPct,
                    estMah,
                    ConfidenceGrade.C,
                    "Орієнтовна оцінка по HPPC DCIR$dcirStr"
                )
            }
            else -> {
                val msg = if (input.counterAuthenticity == CounterAuthenticity.SYNTHETIC) {
                    "Синтетичний лічильник ROM — виконайте HPPC-тест або замір зарядкою"
                } else {
                    "Запустіть HPPC-тест або замір зарядкою для визначення ємності"
                }
                Quad(null, null, ConfidenceGrade.NONE, msg)
            }
        }

        // Cross-Check Red Flags (detect fake copies, reset BMS chips, or degraded power cells)
        if (finalPct != null && input.hppcDcirNormalizedMohm != null) {
            if (finalPct >= 90 && input.hppcDcirNormalizedMohm >= 260) {
                warnings.add(
                    "RED FLAG: Заявлено $finalPct% ємності, але високий опір ${input.hppcDcirNormalizedMohm} mΩ " +
                        "— можлива неоригінальна АКБ або скинутий контролер. Рекомендовано замір зарядкою!"
                )
            } else if (finalPct >= 82 && input.hppcDcirNormalizedMohm >= 350) {
                warnings.add(
                    "RED FLAG: Критичний опір ${input.hppcDcirNormalizedMohm} mΩ — можливі раптові вимкнення під навантаженням/на холоді"
                )
            }
        }
        if (finalPct != null && finalGrade == ConfidenceGrade.B && input.cycleCount != null) {
            if (input.cycleCount >= 450 && finalPct >= 95) {
                warnings.add(
                    "УВАГА: ${input.cycleCount} циклів при $finalPct% за BMS — контролер може завищувати SoH, рекомендовано замір зарядкою"
                )
            }
        }
        if (input.counterAuthenticity == CounterAuthenticity.SYNTHETIC && finalGrade == ConfidenceGrade.C) {
            warnings.add("ROM має синтетичний лічильник — для точності A+ виконайте замір зарядкою (+15–25%) або USB-тестер")
        }

        return BatteryVerdict(
            healthPct = finalPct,
            estimatedFullMah = finalMah,
            grade = finalGrade,
            methodLabel = finalMethod,
            warningFlags = warnings
        )
    }

    private data class Quad<A, B, C, D>(val first: A, val second: B, val third: C, val fourth: D)
}
