package com.vvcrm.diagnostics.diagnostics

import org.junit.Assert.*
import org.junit.Test

class BatteryMathEngineTest {

    @Test
    fun `normalizeCurrentReading handles low microamp currents after scale detected`() {
        // First sample > 15,000 sets microamp mode
        val high = BatteryMathEngine.normalizeCurrentReading(raw = 1_850_000L, fromSysfs = false, knownMicroAmps = null)
        assertEquals(1850, high.ma)
        assertEquals(true, high.detectedMicroAmps)

        // Low idle/CV current 3,500 uA MUST become 3 mA, NEVER 3,500 mA!
        val low = BatteryMathEngine.normalizeCurrentReading(raw = 3_500L, fromSysfs = false, knownMicroAmps = high.detectedMicroAmps)
        assertEquals(3, low.ma)
        assertEquals(true, low.detectedMicroAmps)
    }

    @Test
    fun `resolvePolarity detects inverted polarity even when opened on charger`() {
        // OEM reports -1800 mA while CHARGING
        val res = BatteryMathEngine.resolvePolarity(
            rawMa = -1800,
            isChargingHint = true,
            isDischargingHint = false,
            knownInverted = null
        )
        assertEquals(1800, res.signedMa)
        assertEquals(true, res.detectedInverted)

        // Subsequent discharge sample +600 mA should be flipped to -600 mA
        val dis = BatteryMathEngine.resolvePolarity(
            rawMa = 600,
            isChargingHint = false,
            isDischargingHint = true,
            knownInverted = res.detectedInverted
        )
        assertEquals(-600, dis.signedMa)
        assertEquals(true, dis.detectedInverted)
    }

    @Test
    fun `detectDualCellConfig recognizes 2S high voltage and split capacity`() {
        val res = BatteryMathEngine.detectDualCellConfig(
            rawVoltageMv = 8240,
            sysfsDesignMah = 2500,
            profileDesignMah = 5000,
            rawGaugeFullMah = 2420
        )
        assertTrue(res.isDualCell)
        assertEquals(2, res.voltageDivisor)
        assertEquals(2, res.capacityMultiplier)
        assertEquals(4120, res.normalizedCellVoltageMv)
    }

    @Test
    fun `arrheniusCompensateDcir works bidirectionally for cold and hot batteries`() {
        // At 25°C -> unchanged
        assertEquals(120, BatteryMathEngine.arrheniusCompensateDcir(120, 25.0))

        // Cold battery (12°C): raw 180 mΩ should compensate DOWN towards ~120 mΩ
        val cold = BatteryMathEngine.arrheniusCompensateDcir(180, 12.0)
        assertTrue("Cold compensated $cold should be significantly lower than 180", cold in 105..135)

        // Hot battery (40°C): raw 100 mΩ should compensate UP towards ~145–165 mΩ
        val hot = BatteryMathEngine.arrheniusCompensateDcir(100, 40.0)
        assertTrue("Hot compensated $hot should be significantly higher than 100", hot in 140..170)
    }

    @Test
    fun `computeNormalizedDcir scores compact 3000mAh and large 5500mAh cells fairly`() {
        // Fresh 3000mAh cell has higher absolute DCIR (~135 mΩ including 35 mΩ PCM)
        val compact = BatteryMathEngine.computeNormalizedDcir(
            rawMohm = 135,
            tempC = 25.0,
            socPct = 55,
            designMah = 3000
        )
        // Worn 5500mAh cell with the same raw 135 mΩ has much worse area-specific impedance
        val large = BatteryMathEngine.computeNormalizedDcir(
            rawMohm = 135,
            tempC = 25.0,
            socPct = 55,
            designMah = 5500
        )
        assertTrue(
            "Compact normalized (${compact.normalized4500Mohm}) should be better than large (${large.normalized4500Mohm})",
            compact.normalized4500Mohm < large.normalized4500Mohm
        )
        assertEquals("Відмінна хімія", compact.powerGradeUk)
    }

    @Test
    fun `evaluateHppcPulses averages step-down and step-up and validates stability`() {
        val p1 = BatteryMathEngine.HppcPulseMeasurement(
            vIdleMv = 3920, iIdleMa = 250,
            vLoadMv = 3680, iLoadMa = 2250,
            vRecoveryMv = 3905, iRecoveryMa = 300
        )
        val p2 = BatteryMathEngine.HppcPulseMeasurement(
            vIdleMv = 3905, iIdleMa = 280,
            vLoadMv = 3670, iLoadMa = 2230,
            vRecoveryMv = 3895, iRecoveryMa = 290
        )
        val eval = BatteryMathEngine.evaluateHppcPulses(p1, p2, tempC = 25.0, socPct = 60, designMah = 4500)
        assertTrue(eval.isStable)
        assertNotNull(eval.combinedRawMohm)
        assertTrue("Expected ~117 mΩ, got ${eval.combinedRawMohm}", eval.combinedRawMohm!! in 110..125)
    }

    @Test
    fun `evaluateCounterAuthenticity distinguishes real hardware vs synthetic counter`() {
        // Real hardware counter drops ~11 mAh during 12 mAh load while SOC stays at 62%
        val hw = BatteryMathEngine.evaluateCounterAuthenticity(
            socStart = 62, socEnd = 62, drainedMah = 12.0,
            counterStartMah = 3100, counterEndMah = 3089
        )
        assertEquals(BatteryMathEngine.CounterAuthenticity.HARDWARE, hw)

        // Synthetic counter stays frozen at 3100 while 12 mAh is drained at unchanged SOC
        val syn = BatteryMathEngine.evaluateCounterAuthenticity(
            socStart = 62, socEnd = 62, drainedMah = 12.0,
            counterStartMah = 3100, counterEndMah = 3100
        )
        assertEquals(BatteryMathEngine.CounterAuthenticity.SYNTHETIC, syn)
    }

    @Test
    fun `fitCoulombRegression yields A+ grade on clean 25pct charge without sawtooth error`() {
        // True capacity = 4400 mAh (44.0 mAh per 1%), design = 5000 mAh -> 88% SoH
        val points = (0..26).map { pct ->
            BatteryMathEngine.BoundaryPoint(deltaPct = pct, addedMah = pct * 44.0)
        }
        val reg = BatteryMathEngine.fitCoulombRegression(points, designMah = 5000)
        assertNotNull(reg)
        assertEquals(4400, reg!!.estimatedFullMah)
        assertEquals(88, reg.healthPct)
        assertTrue(reg.rSquared > 0.999)
        assertEquals(BatteryMathEngine.ConfidenceGrade.A_PLUS, reg.grade)
    }

    @Test
    fun `computeUsbTesterCapacity respects SOC range voltage difference`() {
        // Same Wh added at 20->50% vs 60->90% gives different mAh because average cell V differs
        val lowRange = BatteryMathEngine.computeUsbTesterCapacity(
            whAdded = 6.5, startPct = 20, endPct = 50,
            mode = BatteryMathEngine.UsbChargeMode.FAST_QC_PD,
            designMah = 5000, durationMinutes = 25.0
        )
        val highRange = BatteryMathEngine.computeUsbTesterCapacity(
            whAdded = 6.5, startPct = 60, endPct = 90,
            mode = BatteryMathEngine.UsbChargeMode.FAST_QC_PD,
            designMah = 5000, durationMinutes = 25.0
        )
        assertNotNull(lowRange)
        assertNotNull(highRange)
        assertTrue(
            "High SOC range mean V (${highRange!!.averageCellVoltageV}) should exceed low range (${lowRange!!.averageCellVoltageV})",
            highRange.averageCellVoltageV > lowRange.averageCellVoltageV + 0.15
        )
        assertTrue(lowRange.estimatedFullMah > highRange.estimatedFullMah)
    }

    @Test
    fun `resolveBatteryVerdict never caps brand new 100pct battery and never blends DCIR into A+ calibration`() {
        val verdict = BatteryMathEngine.resolveBatteryVerdict(
            BatteryMathEngine.BatteryVerdictInput(
                designMah = 5000,
                sysfsDesignMah = 4855,
                calibrationMah = 4980,
                calibrationHealthPct = 100,
                calibrationDeltaPct = 28,
                calibrationR2 = 0.996,
                calibrationGrade = BatteryMathEngine.ConfidenceGrade.A_PLUS,
                usbTesterHealthPct = null,
                usbTesterMah = null,
                usbTesterDeltaPct = 0,
                usbTesterNote = null,
                androidSohPct = null,
                directSysfsSohPct = null,
                fgFullCapNomMah = null,
                sysfsChargeFullMah = 4600,
                coulombFullMah = 4600,
                counterAuthenticity = BatteryMathEngine.CounterAuthenticity.HARDWARE,
                hppcDcirNormalizedMohm = 95,
                hppcDcirRawMohm = 90,
                hppcPowerGradeUk = "Відмінна хімія",
                hppcFallbackHealthPct = 95
            )
        )
        assertEquals(100, verdict.healthPct)
        assertEquals(BatteryMathEngine.ConfidenceGrade.A_PLUS, verdict.grade)
        assertTrue(verdict.warningFlags.isEmpty())
    }

    @Test
    fun `resolveBatteryVerdict uses rated-to-rated sysfs ratio without Samsung 0_955 hack`() {
        // Samsung S24: Typical = 5000 mAh, Rated sysfs charge_full_design = 4855 mAh, charge_full = 4758 mAh -> 98%
        val verdict = BatteryMathEngine.resolveBatteryVerdict(
            BatteryMathEngine.BatteryVerdictInput(
                designMah = 5000,
                sysfsDesignMah = 4855,
                calibrationMah = null,
                calibrationHealthPct = null,
                calibrationDeltaPct = 0,
                calibrationR2 = null,
                calibrationGrade = null,
                usbTesterHealthPct = null,
                usbTesterMah = null,
                usbTesterDeltaPct = 0,
                usbTesterNote = null,
                androidSohPct = null,
                directSysfsSohPct = null,
                fgFullCapNomMah = null,
                sysfsChargeFullMah = 4758,
                coulombFullMah = null,
                counterAuthenticity = BatteryMathEngine.CounterAuthenticity.HARDWARE,
                hppcDcirNormalizedMohm = null,
                hppcDcirRawMohm = null,
                hppcPowerGradeUk = null,
                hppcFallbackHealthPct = null
            )
        )
        assertEquals(98, verdict.healthPct)
        assertEquals(BatteryMathEngine.ConfidenceGrade.B, verdict.grade)
    }

    @Test
    fun `resolveBatteryVerdict raises Red Flag when high SoH contradicts critical DCIR`() {
        val verdict = BatteryMathEngine.resolveBatteryVerdict(
            BatteryMathEngine.BatteryVerdictInput(
                designMah = 5000,
                sysfsDesignMah = 5000,
                calibrationMah = null,
                calibrationHealthPct = null,
                calibrationDeltaPct = 0,
                calibrationR2 = null,
                calibrationGrade = null,
                usbTesterHealthPct = null,
                usbTesterMah = null,
                usbTesterDeltaPct = 0,
                usbTesterNote = null,
                androidSohPct = null,
                directSysfsSohPct = 97,
                fgFullCapNomMah = null,
                sysfsChargeFullMah = null,
                coulombFullMah = null,
                counterAuthenticity = BatteryMathEngine.CounterAuthenticity.HARDWARE,
                hppcDcirNormalizedMohm = 320,
                hppcDcirRawMohm = 310,
                hppcPowerGradeUk = "Високий знос",
                hppcFallbackHealthPct = 67
            )
        )
        assertEquals(97, verdict.healthPct)
        assertTrue(verdict.warningFlags.any { it.contains("RED FLAG") })
    }
}
