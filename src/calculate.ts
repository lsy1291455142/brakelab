import { Decimal } from 'decimal.js'

// Keep guard digits for the products of the input dimensions. Never use the
// formatted results (in particular, the rounded wheel CP) in a comparison.
const D = Decimal.clone({ precision: 80, rounding: Decimal.ROUND_HALF_UP })
const PI = D.acos(-1)
export const G = new D('9.80665')
export const LIMIT = 15
export const CP_UNIT = 'N·m/bar'
export const EXAMPLE = {
  frontD: '57', rearD: '38', frontN: '1', rearN: '1', frontR: '135', rearR: '120',
  frontMu: '0.40', rearMu: '0.38', mass: '1850', radius: '335', pressure: '25',
  mean: '0.300', low: '0.288', high: '0.315',
  frontTorque: '', frontPressure: '', rearTorque: '', rearPressure: '',
}
export type Inputs = typeof EXAMPLE
export type Field = keyof Inputs
export type Axis = 'front' | 'rear'
export type AccelUnit = 'g' | 'm/s²'
export type Sampling = { text: string; unit: AccelUnit }
export type Project = { inputs: Inputs; sampling: Sampling | null; exampleFields: Field[] }
export const fields = Object.keys(EXAMPLE) as Field[]
export const exampleProject: Project = {
  inputs: EXAMPLE, sampling: null, exampleFields: fields.filter(key => EXAMPLE[key] !== ''),
}
export const axleKeys: Field[] = ['frontTorque', 'frontPressure', 'rearTorque', 'rearPressure']
export const optional = (key: Field) => key === 'low' || key === 'high' || axleKeys.includes(key)
export const sampleKeys: Field[] = ['mean', 'low', 'high', 'pressure']

function parse(raw: string) {
  const value = raw.trim()
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) || value.length > 16) return null
  return new D(value)
}

export function errorFor(key: Field, raw: string) {
  if (!raw.trim() && optional(key)) return ''
  const value = parse(raw)
  if (!value) return '请输入数字（最多 16 位字符）'
  if (key === 'frontN' || key === 'rearN') {
    return value.isInteger() && value.gt(0) ? '' : '请输入正整数'
  }
  if (key !== 'low' && !key.endsWith('Torque') && !value.gt(0)) return '请输入大于 0 的数值'
  return ''
}

function get(data: Inputs, key: Field) {
  return errorFor(key, data[key]) ? null : parse(data[key])
}

function theory(data: Inputs, axis: Axis) {
  const d = get(data, `${axis}D`)
  const n = get(data, `${axis}N`)
  const r = get(data, `${axis}R`)
  const mu = get(data, `${axis}Mu`)
  if (!d || !n || !r || !mu) return null
  // One side of one caliper, identical bores in mm. Both friction faces
  // transmit torque. 1 bar = 0.1 N/mm²; lever arm is supplied in mm.
  const area = PI.mul(d.pow(2)).mul(n).div(4)
  const wheel = area.mul('0.1').mul(2).mul(mu).mul(r).div(1000)
  return { area, wheel, axle: wheel.mul(2) }
}

type SamplePoint = { ordinal: number; acceleration: Decimal; pressure: Decimal }

export type Readings = {
  count: number
  firstMinimum?: SamplePoint
  firstMaximum?: SamplePoint
  sumA: Decimal
  sumP: Decimal | null
  minimum: Decimal | null
  maximum: Decimal | null
  unit: AccelUnit
}

// Normalize spaces around a separator without collapsing empty columns.
export function splitSample(line: string) {
  return line.replace(/ +/g, ' ').replace(/^ | $/g, '').split(/ ?[,，;；\t] ?| /)
}

// Synchronized, equally spaced steady-state samples. No header guessing,
// column swapping, filtering, sign changes or silent rejection of bad rows.
export function parseSampling({ text, unit }: Sampling): Readings {
  if (text.length > 500000) throw new Error('数据过长，请截取稳定制动段（最多 50 万字符）。')
  if (unit !== 'g' && unit !== 'm/s²') throw new Error('减速度单位无效。')
  let sumA = new D(0), sumP = new D(0), count = 0
  let firstMinimum: SamplePoint | undefined, firstMaximum: SamplePoint | undefined
  for (const [index, line] of text.split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue
    const parts = splitSample(line)
    const a = parse(parts[0]), p = parse(parts[1] ?? '')
    if (parts.length !== 2 || !a || !p?.gt(0)) {
      throw new Error(`第 ${index + 1} 行有误，请按“减速度（非负）, 主缸压力（正数）”输入两列数字，不含表头。`)
    }
    if (!firstMinimum || a.lt(firstMinimum.acceleration)) firstMinimum = { ordinal: count + 1, acceleration: a, pressure: p }
    if (!firstMaximum || a.gt(firstMaximum.acceleration)) firstMaximum = { ordinal: count + 1, acceleration: a, pressure: p }
    sumA = sumA.plus(a)
    sumP = sumP.plus(p)
    count++
  }
  if (count < 2 || !firstMinimum || !firstMaximum) throw new Error('请至少输入两组同步采样数据。')
  if (sumA.isZero()) throw new Error('平均减速度必须大于 0。')
  return { count, sumA, sumP, unit, firstMinimum, firstMaximum,
    minimum: firstMinimum.acceleration, maximum: firstMaximum.acceleration }
}

function manual(data: Inputs): Readings | null {
  const sumA = get(data, 'mean')
  if (!sumA) return null
  return { count: 1, sumA, sumP: get(data, 'pressure'), unit: 'g',
    minimum: get(data, 'low'), maximum: get(data, 'high') }
}

export function inTolerance(difference: Decimal, reference: Decimal) {
  if (!reference.gt(0)) throw new RangeError('参考值必须大于 0')
  return difference.abs().mul(100).lte(reference.mul(LIMIT))
}

// Use the same unrounded reference for the chart cursor and the verdict.
export function sampleOffsetPct(readings: Readings, value: string) {
  return new D(value).mul(readings.count).minus(readings.sumA).mul(100).div(readings.sumA)
}

function stability(readings: Readings | null) {
  if (!readings?.minimum || !readings.maximum) return null
  const { minimum, maximum, count, sumA } = readings
  const below = minimum.mul(count).minus(sumA)
  const above = maximum.mul(count).minus(sumA)
  // A non-constant series must have its arithmetic mean strictly between its extrema.
  if (below.gt(0) || above.lt(0) || below.isZero() !== above.isZero()) return null
  const { firstMinimum, firstMaximum } = readings
  const order = below.abs().cmp(above)
  const useLow = order > 0 || (order === 0 && firstMinimum && firstMaximum && firstMinimum.ordinal < firstMaximum.ordinal)
  const worst = useLow ? below : above
  return {
    peakSample: useLow ? firstMinimum : firstMaximum,
    minPct: below.mul(100).div(sumA), maxPct: above.mul(100).div(sumA),
    peakPct: worst.abs().mul(100).div(sumA), pass: inTolerance(worst, sumA),
  }
}

// Deviation from the nominal test condition is not a stability metric.
// No tolerance for this independent quantity was specified.
function targetOffset(readings: Readings | null) {
  if (!readings) return null
  const targetSum = new D('0.3').mul(readings.count).mul(readings.unit === 'g' ? 1 : G)
  return readings.sumA.minus(targetSum).mul(100).div(targetSum)
}

function compareTorque(torque: Decimal, pressure: Decimal, theoryCP: Decimal | null) {
  if (!theoryCP) return null
  const reference = theoryCP.mul(pressure)
  const diff = torque.minus(reference)
  return { pct: diff.mul(100).div(reference), pass: inTolerance(diff, reference) }
}

// Optional axle comparison is independent of the vehicle deceleration method.
function measuredAxle(data: Inputs, axis: Axis, theoretical: ReturnType<typeof theory>) {
  const torque = get(data, `${axis}Torque`), pressure = get(data, `${axis}Pressure`)
  if (!torque || !pressure) return null
  return { cp: torque.div(pressure), deviation: compareTorque(torque, pressure, theoretical?.axle ?? null) }
}

export function calculate(data: Inputs, samples: Readings | null = null) {
  const front = theory(data, 'front'), rear = theory(data, 'rear')
  const total = front && rear ? front.axle.plus(rear.axle) : null
  const frontShare = total && front ? front.axle.mul(100).div(total) : null
  const readings = samples ?? manual(data)
  const mass = get(data, 'mass'), radius = get(data, 'radius')
  let measured: Decimal | null = null
  let deviation: { pct: Decimal; pass: boolean } | null = null
  if (mass && radius && readings?.sumP) {
    // Ratio of means, NOT the arithmetic mean of per-sample CPs. The same
    // number of samples divides both sums, so it cancels without rounding.
    const force = mass.mul(readings.sumA).mul(readings.unit === 'g' ? G : 1)
    const torque = force.mul(radius).div(1000)
    measured = torque.div(readings.sumP)
    deviation = compareTorque(torque, readings.sumP, total)
  }
  const fluctuation = stability(readings)
  const inconsistent = !!(readings?.minimum && readings.maximum && !fluctuation)
  const tested = { front: measuredAxle(data, 'front', front), rear: measuredAxle(data, 'rear', rear) }
  const targetPct = targetOffset(readings)
  return { front, rear, total, frontShare, readings, measured, deviation, fluctuation, inconsistent, tested, targetPct }
}
export type Result = ReturnType<typeof calculate>

export function numberText(value: Decimal | null | undefined, places = 2) {
  if (!value) return '—'
  if (value.abs().gte(1e6) || (!value.isZero() && value.toDP(places).isZero())) {
    return value.toExponential(places)
  }
  return value.toFixed(places)
}

export function percent(value: Decimal | null | undefined, signed = true, checkLimit = true) {
  if (!value) return '—'
  // Don't print an out-of-limit value as ±15.00% alongside a fail verdict.
  if (checkLimit && value.abs().gt(LIMIT) && value.abs().toDP(2).eq(LIMIT)) {
    return value.isNegative() ? '< −15.00%' : '> 15.00%'
  }
  const sign = value.isNegative() ? '−' : signed && value.gt(0) ? '+' : ''
  return `${sign}${numberText(value.abs())}%`
}
