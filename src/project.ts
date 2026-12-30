import { calculationSteps } from './steps.ts'
import { calculate, errorFor, fields, numberText, parseSampling, percent, sampleKeys, splitSample, type Field, type Project, type Result } from './calculate.ts'

export const labels: Record<Field, string> = {
  frontD: '前卡钳缸径', rearD: '后卡钳缸径', frontN: '前卡钳单侧缸数', rearN: '后卡钳单侧缸数',
  frontR: '前有效半径', rearR: '后有效半径', frontMu: '前摩擦系数', rearMu: '后摩擦系数',
  mass: '空载整车质量', radius: '车轮滚动半径', pressure: '平均主缸压力', mean: '平均减速度',
  low: '最小减速度', high: '最大减速度', frontTorque: '前轴实测总力矩', rearTorque: '后轴实测总力矩',
  frontPressure: '前轴平均压力', rearPressure: '后轴平均压力',
}
export const units: Record<Field, string> = {
  frontD: 'mm', rearD: 'mm', frontN: '个', rearN: '个', frontR: 'mm', rearR: 'mm', frontMu: '', rearMu: '',
  mass: 'kg', radius: 'mm', pressure: 'bar', mean: 'g', low: 'g', high: 'g',
  frontTorque: 'N·m', rearTorque: 'N·m', frontPressure: 'bar', rearPressure: 'bar',
}

export function validated(project: Project, result: Result) {
  const { inputs, sampling } = project
  const errors: Partial<Record<Field, string>> = {}
  for (const key of fields) {
    if (sampling && sampleKeys.includes(key)) continue
    const error = errorFor(key, inputs[key])
    if (error) errors[key] = error
  }
  if (!sampling) {
    if (!!inputs.low.trim() !== !!inputs.high.trim()) {
      errors[inputs.low.trim() ? 'high' : 'low'] = '请同时填写最小值和最大值，或同时留空'
    }
    const r = result.readings
    if (r?.minimum?.gt(r.sumA)) errors.low = '最小值不能大于均值'
    if (r?.maximum?.lt(r.sumA)) errors.high = '最大值不能小于均值'
    if (result.inconsistent && !errors.low && !errors.high) {
      errors.low = '均值须在两极值之间，或三者相等'
    }
  }
  for (const axis of ['front', 'rear'] as const) {
    const torque = `${axis}Torque` as const, pressure = `${axis}Pressure` as const
    if (!!inputs[torque].trim() !== !!inputs[pressure].trim()) {
      errors[inputs[torque].trim() ? pressure : torque] = '请同时填写力矩和压力'
    }
  }
  return errors
}

export function displayFields({ inputs, sampling }: Project, { readings }: Result) {
  if (!sampling || !readings) return inputs
  return {
    ...inputs, mean: readings.sumA.div(readings.count).toSignificantDigits(10).toString(),
    pressure: readings.sumP!.div(readings.count).toSignificantDigits(10).toString(),
    high: readings.maximum!.toString(), low: readings.minimum!.toString(),
  }
}

export function fieldUnit(key: Field, project: Project) {
  return units[key] === 'g' && project.sampling ? project.sampling.unit : units[key]
}

export function exampleSources(project: Project) {
  return project.exampleFields.filter(key => !project.sampling || !sampleKeys.includes(key))
}

export type SavedRecord = { id: string; name: string; project: Project; savedAt: number }
const key = 'brakelab.cp.history.v1'

export function loadRecords(): SavedRecord[] {
  const items: SavedRecord[] = JSON.parse(localStorage.getItem(key) ?? '[]')
  return items.filter(({ id, name, project, savedAt }) => {
    if (typeof id !== 'string' || typeof name !== 'string' || !Number.isFinite(savedAt) || !Number.isFinite(new Date(savedAt).getTime())) return false
    if (!fields.every(field => typeof project?.inputs?.[field] === 'string')) return false
    if (!Array.isArray(project.exampleFields) || !project.exampleFields.every(key => fields.includes(key))) return false
    const result = calculate(project.inputs, project.sampling ? parseSampling(project.sampling) : null)
    return !Object.keys(validated(project, result)).length
  })
}

export function storeRecords(items: SavedRecord[]) {
  localStorage.setItem(key, JSON.stringify(items))
}

export function reportCsv(project: Project, result: Result) {
  const examples = exampleSources(project)
  const inputs = displayFields(project, result)
  const { front, rear, total, measured, deviation, fluctuation, readings, tested } = result
  const status = (pass?: boolean) => pass === undefined ? '未判定' : pass ? '合格' : '超限'
  const rows = [
    ['BrakeLab 制动力矩 CP 报告', examples.length ? '含示例数据，仅供演示' : '自定义数据'],
    ['目标工况', '空载、平直路面、0.3 g 定深度制动；工况符合性需另行核验'],
    ['采集要求', '等间隔同步采集减速度和主缸压力，取建压后、释放前的共同稳定段。不得选择性删点。'],
    ['平均减速度相对目标偏差', percent(result.targetPct, true, false)],
    ['数据来源', project.sampling ? `${readings!.count} 组同步采样` : '手动输入'],
    [], ['输入参数', '数值', '单位', '来源'],
    ...fields.map(key => [labels[key], inputs[key].trim(), fieldUnit(key, project),
      !inputs[key].trim() ? '' : examples.includes(key) ? '示例' : project.sampling && sampleKeys.includes(key) ? '采样' : '手动']),
    [], ['位置', '理论单轮 CP (N·m/bar)', '理论 CP (N·m/bar)', '实测 CP (N·m/bar)', '相对偏差'],
    ['前轴', numberText(front?.wheel, 8), numberText(front?.axle, 8), numberText(tested.front?.cp, 8), percent(tested.front?.deviation?.pct, true, false)],
    ['后轴', numberText(rear?.wheel, 8), numberText(rear?.axle, 8), numberText(tested.rear?.cp, 8), percent(tested.rear?.deviation?.pct, true, false)],
    ['整车', '', numberText(total, 8), numberText(measured, 8), percent(deviation?.pct)],
    [], ['校核项目', '结果', '限值', '判定'],
    ['整车 CP 偏差', percent(deviation?.pct), '±15%', status(deviation?.pass)],
    ['减速度最大相对波动', percent(fluctuation?.peakPct, false), '≤15%', status(fluctuation?.pass)],
    ['减速度下偏差', percent(fluctuation?.minPct)], ['减速度上偏差', percent(fluctuation?.maxPct)],
    [], ['理论模型', '每轴两轮、两摩擦面、等径单侧活塞、各轮等压；单轮 CP = 2 × 0.1 × (πd²n/4) × μ × r/1000'],
    ['整车实测', '空载质量 × 平均减速度(m/s²) × 滚动半径(m) / 平均主缸压力(bar)；1 g = 9.80665 m/s²'],
    ['分轴实测', '该轴两轮平均制动力矩之和 / 该轴平均压力'],
    ['校核方法', 'CP 偏差 = (实测 − 理论) / 理论 × 100%；波动 = max(|最小值 − 均值|, |最大值 − 均值|) / 均值 × 100%。均按舍入前数值判定。'],
    ['适用条件', '应确认无再生制动、ABS 或压力分配干预；未计坡度、风阻、滚阻和转动惯量。'],
    [], ['代入过程', '以下中间值为显示近似值，不用于二次计算。'],
  ]
  const steps = calculationSteps(project.inputs, result)
  for (const line of [...steps.theory, ...steps.vehicle, ...steps.checks, ...steps.axles]) rows.push([line])
  if (project.sampling) {
    rows.push([], [`采样减速度 (${project.sampling.unit})`, '主缸压力 (bar)'])
    for (const line of project.sampling.text.split(/\r\n?|\n/)) {
      if (line.trim()) rows.push(splitSample(line))
    }
  }
  return rows.map(row => row.map(cell => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\r\n')
}

export function exportCsv(project: Project, result: Result) {
  const csv = reportCsv(project, result)
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `BrakeLab-CP-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
