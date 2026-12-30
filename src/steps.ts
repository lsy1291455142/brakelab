import { CP_UNIT, G, numberText, percent, type Axis, type Inputs, type Result } from './calculate.ts'

// Display the operands of the existing calculation. Never parse rounded display
// fields or use the strings below as inputs to another calculation or verdict.
export function calculationSteps(inputs: Inputs, result: Result) {
  const { total, measured, deviation, fluctuation, readings, tested } = result
  const axle = (axis: Axis) => {
    const design = result[axis]
    const test = tested[axis]
    const name = axis === 'front' ? '前轴' : '后轴'
    const d = inputs[`${axis}D`].trim(), n = inputs[`${axis}N`].trim()
    const r = inputs[`${axis}R`].trim(), mu = inputs[`${axis}Mu`].trim()
    return {
      theory: design && `${name}：A = π × (${d})² × ${n} / 4 ≈ ${numberText(design.area, 4)} mm²；单轮 CP = 2 × 0.1 × A × ${mu} × ${r} / 1000 ≈ ${numberText(design.wheel, 6)}，单轴 CP ≈ ${numberText(design.axle, 6)} ${CP_UNIT}`,
      actual: test && `${name}：${inputs[`${axis}Torque`].trim()} / ${inputs[`${axis}Pressure`].trim()} ≈ ${numberText(test.cp, 6)} ${CP_UNIT}${test.deviation ? `，相对偏差 ${percent(test.deviation.pct, true, false)}` : ''}`,
    }
  }
  const front = axle('front'), rear = axle('rear')
  const theory = [front.theory, rear.theory, total && `整车：${numberText(result.front?.axle, 6)} + ${numberText(result.rear?.axle, 6)} ≈ ${numberText(total, 6)} ${CP_UNIT}`]
  const vehicle: string[] = []
  const checks: string[] = []
  if (readings) {
    const { count, sumA, sumP, unit, minimum, maximum } = readings
    const a = sumA.div(count), p = sumP?.div(count)
    const avg = a.toSignificantDigits(12).toString()
    if (count > 1 && p) {
      vehicle.push(`共 ${count} 组：平均减速度 = ${sumA} / ${count} ≈ ${avg} ${unit}；平均主缸压力 = ${sumP} / ${count} ≈ ${p.toSignificantDigits(12)} bar`)
    }
    if (p && measured) {
      const accel = unit === 'g' ? `(${avg} × ${G})` : avg
      vehicle.push(`实测 CP ≈ ${inputs.mass.trim()} × ${accel} × (${inputs.radius.trim()} / 1000) / ${p.toSignificantDigits(12)} ≈ ${numberText(measured, 8)} ${CP_UNIT}`)
    }
    if (total && measured && deviation) {
      checks.push(`CP 偏差：(${numberText(measured, 6)} − ${numberText(total, 6)}) / ${numberText(total, 6)} × 100% → ${percent(deviation.pct)}（${deviation.pass ? '合格' : '超限'}）`)
    }
    if (minimum && maximum && fluctuation) {
      checks.push(`减速度 ${minimum}～${maximum} ${unit}，均值 ${avg} ${unit}。相对偏差 ${percent(fluctuation.minPct)}～${percent(fluctuation.maxPct)}，最大波动 ${percent(fluctuation.peakPct, false)}（${fluctuation.pass ? '合格' : '超限'}）`)
      const peak = fluctuation.peakSample
      if (peak) checks.push(`最大波动首次出现在第 ${peak.ordinal} 组：减速度 ${peak.acceleration} ${unit}，同步主缸压力 ${peak.pressure} bar。`)
    }
    if (result.targetPct) {
      checks.push(`平均减速度相对 0.3 g 的偏差：${percent(result.targetPct, true, false)}（工况另按规程核验）`)
    }
  }
  const present = (line: string | null): line is string => line !== null
  return { theory: theory.filter(present), vehicle, checks, axles: [front.actual, rear.actual].filter(present) }
}
