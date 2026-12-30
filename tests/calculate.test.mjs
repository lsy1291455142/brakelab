import test from 'node:test'
import assert from 'node:assert/strict'
import { Decimal } from 'decimal.js'
import { calculate, EXAMPLE, errorFor, exampleProject, fields, inTolerance, numberText, parseSampling, percent } from '../src/calculate.ts'
import { displayFields, exampleSources, fieldUnit, reportCsv, validated } from '../src/project.ts'

const run = patch => calculate({ ...EXAMPLE, ...patch })
const near = (actual, expected) => {
  assert.ok(Math.abs(actual.toNumber() - expected) < 1e-12 * Math.max(1, Math.abs(expected)), `${actual} ≠ ${expected}`)
}
const samples = (text, unit = 'g') => parseSampling({ text, unit })
const errors = patch => validated({ inputs: { ...EXAMPLE, ...patch }, sampling: null }, run(patch))

test('SI reference: 1 bar = 100,000 Pa, two faces per wheel, two wheels per axle', () => {
  // 50 mm bore: a piston develops 100000 × π × 0.025² N at 1 bar.
  const f = 100000 * Math.PI * 0.025 ** 2
  const frontWheel = 2 * f * .4 * .125
  const rearWheel = 2 * (2 * 100000 * Math.PI * .015 ** 2) * .35 * .11
  const { front, rear, total, frontShare } = run({
    frontD: '50', frontN: '1', frontMu: '.40', frontR: '125',
    rearD: '30', rearN: '2', rearMu: '.35', rearR: '110',
  })
  near(front.area, Math.PI * 625)
  near(front.wheel, frontWheel)
  near(front.axle, 2 * frontWheel)
  near(rear.wheel, rearWheel)
  near(rear.axle, 2 * rearWheel)
  near(total, 2 * (frontWheel + rearWheel))
  near(frontShare, frontWheel / (frontWheel + rearWheel) * 100)
})

test('Bore has quadratic effect; single-side count, friction and arm have linear effect', () => {
  const ref = run({})
  for (const [patch, scale] of [[{ frontD: '114' }, 4], [{ frontN: '2' }, 2], [{ frontMu: '0.2' }, .5], [{ frontR: '270' }, 2]]) {
    const { front, rear } = run(patch)
    near(front.axle, ref.front.axle.toNumber() * scale)
    assert.ok(rear.axle.eq(ref.rear.axle))
  }
})

test('Example regression: sum unrounded torques; deviation uses theoretical CP as reference', () => {
  const r = run({})
  assert.equal(numberText(r.front.wheel), '27.56')
  assert.equal(numberText(r.rear.wheel), '10.34')
  assert.equal(numberText(r.front.axle), '55.12')
  assert.equal(numberText(r.rear.axle), '20.69')
  assert.equal(numberText(r.total), '75.80') // not 55.12 + 20.69
  near(r.total, 75.80424312070498)
  assert.equal(r.measured.toString(), '72.93205605')
  near(r.deviation.pct, -3.788952903509013)
  assert.equal(r.deviation.pass, true)
  assert.equal(percent(r.deviation.pct), '−3.79%')
  assert.equal(percent(r.fluctuation.peakPct, false), '5.00%')
})

test('Vehicle actual CP uses kg, g converted to m/s², rolling radius in m, and bar', () => {
  const r = run({ mass: '1000', mean: '0.3', radius: '300', pressure: '10' })
  assert.equal(r.measured.toString(), '88.25985')
  assert.equal(r.deviation.pass, false)
  assert.ok(r.deviation.pct.gt(15))
  const low = run({ pressure: '100' })
  assert.ok(low.deviation.pct.lt(-15))
  assert.equal(low.deviation.pass, false)
})

test('Without axle measurements, do not distribute measured CP by theoretical bias', () => {
  assert.deepEqual(run({}).tested, { front: null, rear: null })
  const r = run({ frontTorque: '1200', frontPressure: '20', rearTorque: '420', rearPressure: '21' })
  assert.ok(r.tested.front.cp.eq(60) && r.tested.rear.cp.eq(20))
  near(r.tested.front.deviation.pct, (60 / r.front.axle.toNumber() - 1) * 100)
  near(r.tested.rear.deviation.pct, (20 / r.rear.axle.toNumber() - 1) * 100)
  assert.ok(r.measured.eq(run({}).measured))
  assert.equal(run({ rearTorque: '0', rearPressure: '21' }).tested.rear.deviation.pct.toString(), '-100')
  assert.ok(errors({ rearPressure: '21' }).rearTorque)
  assert.ok(errors({ frontTorque: '200' }).frontPressure)
  assert.ok(errors({ frontPressure: '0', frontTorque: '200' }).frontPressure)
})

test('Both signed limits are inclusive; tiny overages fail before rounding', () => {
  for (const sign of [-1, 1]) {
    for (const [diff, pass] of [['2.999999999999', true], ['3', true], ['3.000000000001', false]]) {
      const value = new Decimal(diff).mul(sign)
      assert.equal(inTolerance(value, new Decimal(20)), pass)
      if (!pass) assert.equal(percent(value.mul(5)), sign === 1 ? '> 15.00%' : '< −15.00%')
    }
  }
  assert.throws(() => inTolerance(new Decimal(0), new Decimal(0)), RangeError)
})

test('CP acceptance flips on either side of each threshold for the full formula', () => {
  // Use a separate SI calculation of pressure at each theoretical CP limit.
  const wheel = (r, mu, arm) => 2 * 1e5 * Math.PI * r ** 2 * mu * arm
  const cp = 2 * (wheel(.0285, .4, .135) + wheel(.019, .38, .12))
  for (const sign of [-1, 1]) {
    const threshold = 1850 * .3 * 9.80665 * .335 / (cp * (1 + sign * .15))
    for (const step of [-1, 1]) {
      const { deviation } = run({ pressure: (threshold + step * 1e-9).toFixed(11) })
      near(deviation.pct.toDP(5), sign * 15)
      assert.equal(deviation.pass, sign === step)
    }
  }
})

test('Stability takes worst magnitude from either side relative to mean, not peak-to-peak or target', () => {
  const exact = run({ low: '.255', high: '.345' }).fluctuation
  assert.equal(exact.minPct.toString(), '-15')
  assert.equal(exact.maxPct.toString(), '15')
  assert.equal(exact.pass, true)
  for (const patch of [{ low: '.25499999999999' }, { high: '.34500000000001' }, { low: '0' }]) {
    assert.equal(run(patch).fluctuation.pass, false)
  }
  assert.equal(run({ low: '.36', high: '.42', mean: '.4' }).fluctuation.peakPct.toString(), '10')
  assert.equal(run({ low: '.30', high: '.30' }).fluctuation.peakPct.toString(), '0')
})

test('Missing or impossible extrema cannot produce a stability verdict', () => {
  for (const patch of [{ low: '' }, { high: '' }, { low: '', high: '' }]) {
    const r = run(patch)
    assert.equal(r.fluctuation, null)
    assert.equal(r.inconsistent, false)
    assert.ok(r.measured)
    if (patch.low === '' && patch.high === '') assert.deepEqual(errors(patch), {})
    else assert.ok(errors(patch)[patch.low === '' ? 'low' : 'high'])
  }
  assert.ok(errors({ low: '.4', high: '' }).low)
  assert.ok(errors({ low: '', high: '.2' }).high)
  for (const patch of [{ low: '.31' }, { high: '.27' }, { low: '.30' }, { high: '.30' }]) {
    assert.equal(run(patch).fluctuation, null)
    assert.ok(errors(patch).low || errors(patch).high)
  }
})

test('Equal-time samples use ratio of means, not the mean of ratios', () => {
  const readings = samples(' 0.25 , 15 \r\n0.35\t35\n\n')
  const r = calculate(EXAMPLE, readings)
  assert.equal(readings.count, 2)
  assert.equal(r.measured.toString(), '72.93205605')
  assert.equal(r.fluctuation.pass, false)
  near(r.fluctuation.peakPct, 100 / 6)
  assert.equal(calculate(EXAMPLE, samples('.255  24\n.345，26')).fluctuation.pass, true)
})

test('Importing m/s² and g yields identical results; imported fields replace stale manual values', () => {
  const inputs = { ...EXAMPLE, mean: '0', pressure: '', low: '5', high: '-1' }
  const sampling = { unit: 'm/s²', text: '2.844\t25\n3.03999\t25' }
  const p = { inputs, sampling }
  const r = calculate(inputs, parseSampling(sampling))
  assert.ok(r.measured.eq(run({}).measured))
  assert.equal(fieldUnit('mean', p), 'm/s²')
  assert.equal(fieldUnit('pressure', p), 'bar')
  assert.equal(displayFields(p, r).mean, '2.941995')
  assert.deepEqual(validated(p, r), {})
})

test('Sample parser rejects malformed or ambiguous records instead of skipping them', () => {
  for (const text of ['', '.3,25', '0,2\n0,3', 'a,p\n.3,2', '.2,2\n.35,0', '.2,2\n-.35,1', '.2,2\n.35,3,4', '.2,.2\n.3,,2', '.2,2\n.3\t\t2', '.2,2\n.3,2,', '.3,2\n.4,NaN']) {
    assert.throws(() => samples(text), undefined, text)
  }
  assert.throws(() => samples('.3,25\n.3,25', 'kPa'))
  assert.throws(() => samples('x'.repeat(500001)))
})

test('Target deviation is independent of stability and measured CP limits', () => {
  const result = run({ mean: '0.6', low: '0.6', high: '0.6', pressure: '50' })
  assert.equal(result.deviation.pass, true)
  assert.equal(result.fluctuation.peakPct.toString(), '0')
  assert.equal(result.targetPct.toString(), '100')
  assert.equal(calculate(EXAMPLE, samples('2.844,25\n3.03999,25', 'm/s²')).targetPct.toString(), '0')
})

test('Reports distinguish defaults from user data and include the original synchronized samples', () => {
  const project = { ...exampleProject, inputs: { ...EXAMPLE, mass: '2000' },
    exampleFields: exampleProject.exampleFields.filter(key => key !== 'mass'),
    sampling: { text: '.3  25\n.3, 25', unit: 'g' } }
  assert.ok(!exampleSources(project).includes('mean'))
  const report = reportCsv(project, calculate(project.inputs, parseSampling(project.sampling)))
  assert.match(report, /含示例数据，仅供演示/)
  assert.match(report, /"前卡钳缸径","57","mm","示例"/)
  assert.match(report, /"平均减速度","0.3","g","采样"/)
  assert.match(report, /"空载整车质量","2000","kg","手动"/)
  assert.ok(report.endsWith('".3","25"\r\n".3","25"'))
  const manual = { inputs: { ...EXAMPLE, low: '', high: '' }, exampleFields: [], sampling: null }
  assert.match(reportCsv(manual, calculate(manual.inputs)), /"减速度最大相对波动","—","≤15%","未判定"/)
})

test('Validation protects each calculation from empty, negative, nonfinite and fractional inputs', () => {
  for (const key of fields) {
    for (const value of ['-1', 'NaN', 'Inf', '1e4', '3.2e', '5bar', '1,2', '11111111111111111']) assert.ok(errorFor(key, value))
  }
  for (const patch of [{ mass: '' }, { pressure: '0' }, { radius: '0' }, { mean: '0' }]) {
    assert.equal(run(patch).measured, null)
    assert.equal(run(patch).deviation, null)
  }
  for (const patch of [{ frontN: '1.5' }, { rearN: '0' }, { frontD: '' }, { rearMu: '0' }, { rearR: '0' }]) {
    assert.equal(run(patch).total, null)
    assert.equal(run(patch).deviation, null)
    assert.ok(run(patch).measured)
  }
})
