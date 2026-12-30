import test from 'node:test'
import assert from 'node:assert/strict'
import { EXAMPLE, calculate, parseSampling, sampleOffsetPct } from '../src/calculate.ts'
import { calculationSteps } from '../src/steps.ts'
import { reportCsv } from '../src/project.ts'

test('Worked example shows the same CP and extreme deviations as the three sample rows', () => {
  const sampling = { unit: 'g', text: '0.288, 24.7\n0.297, 25.0\n0.315, 25.3' }
  const result = calculate(EXAMPLE, parseSampling(sampling))
  const { theory, vehicle, checks } = calculationSteps(EXAMPLE, result)
  assert.match(theory[0], /π × \(57\)² × 1 \/ 4 ≈ 2551\.7586/)
  assert.match(theory[2], /55\.117986 \+ 20\.686257 ≈ 75\.804243/)
  assert.match(vehicle[0], /0\.9 \/ 3 ≈ 0\.3 g.*75 \/ 3 ≈ 25 bar/)
  assert.match(vehicle[1], /1850 × \(0\.3 × 9\.80665\) × \(335 \/ 1000\) \/ 25 ≈ 72\.93205605/)
  assert.match(checks[0], /−3\.79%（合格）/)
  assert.match(checks[1], /−4\.00%.*\+5\.00%.*5\.00%（合格）/)
  assert.match(checks[2], /第 3 组：减速度 0\.315 g，同步主缸压力 25\.3 bar/)
  const report = reportCsv({ inputs: EXAMPLE, sampling, exampleFields: [] }, result)
  for (const line of [...theory, ...vehicle, ...checks]) assert.ok(report.includes(line))
})

test('Peak review identifies the earliest worst sample with its synchronous pressure, excluding empty lines', () => {
  for (const [text, ordinal, pressure] of [
    ['.345,26\n.255,24', 1, 26],
    ['.255,24\n.345,26', 1, 24],
    ['.3,23\n.3,25', 1, 23],
    ['.32,25\n\n.26,23\n.32,28', 2, 23],
    ['.28,24\r\n.34,27\r\n.28,26', 2, 27],
    ['.28,24\n.32,27\n.32,29\n.28,22', 1, 24],
  ]) {
    const readings = parseSampling({ text, unit: 'g' })
    const { peakSample, peakPct } = calculate(EXAMPLE, readings).fluctuation
    assert.equal(peakSample.ordinal, ordinal)
    assert.ok(peakSample.pressure.eq(pressure))
    assert.ok(sampleOffsetPct(readings, peakSample.acceleration.toString()).abs().eq(peakPct))
  }
  assert.equal(calculate(EXAMPLE).fluctuation.peakSample, undefined)
})

test('Sample review and pass/fail agree even when the rounded indicator is at the threshold', () => {
  const readings = parseSampling({ unit: 'm/s²', text: '3.450000000001 26\n2.549999999999 24' })
  const { fluctuation } = calculate(EXAMPLE, readings)
  assert.equal(fluctuation.pass, false)
  assert.ok(sampleOffsetPct(readings, '3.450000000001').gt(15))
  assert.ok(sampleOffsetPct(readings, '2.549999999999').lt(-15))
})

test('SI substitutions use the selected samples, not stale manual fields or a second g conversion', () => {
  const inputs = { ...EXAMPLE, mean: '0.55', pressure: '13', mass: '2000', frontTorque: '1220', frontPressure: '20' }
  const samples = parseSampling({ unit: 'm/s²', text: '2.844 24\n3.03999 26' })
  const result = calculate(inputs, samples)
  const { vehicle, axles } = calculationSteps(inputs, result)
  assert.match(vehicle[0], /2\.941995 m\/s²/)
  assert.match(vehicle[1], /2000 × 2\.941995 × \(335 \/ 1000\) \/ 25 ≈ 78\.84546600/)
  assert.equal(axles.length, 1)
  assert.match(axles[0], /前轴：1220 \/ 20 ≈ 61\.000000/)
})

test('Only calculable steps appear, and tiny overages are not printed as passing limits', () => {
  const inputs = { ...EXAMPLE, frontD: '', high: '0.34500001', pressure: '' }
  const { theory, vehicle, checks, axles } = calculationSteps(inputs, calculate(inputs))
  assert.equal(theory.length, 1)
  assert.match(theory[0], /^后轴/)
  assert.deepEqual(vehicle, [])
  assert.deepEqual(axles, [])
  assert.match(checks[0], /> 15\.00%（超限）/)
  const cleared = Object.fromEntries(Object.keys(EXAMPLE).map(key => [key, '']))
  assert.deepEqual(calculationSteps(cleared, calculate(cleared)), { theory: [], vehicle: [], checks: [], axles: [] })
})
