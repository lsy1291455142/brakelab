import { useId, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, LocateFixed } from 'lucide-react'
import { percent, sampleOffsetPct, splitSample, type Readings, type Sampling } from './calculate.ts'
import './review.css'

// Plot coordinates only. Readouts, peak selection and pass/fail use the full
// imported values, never the floating-point coordinates or the displayed line.
function trace(values: number[], average: number) {
  let low = values[0], high = low
  for (const value of values) {
    low = Math.min(low, value)
    high = Math.max(high, value)
  }
  const x = (i: number) => 6 + 508 * i / (values.length - 1)
  const y = (v: number) => high === low ? 42 : 76 - 68 * (v - low) / (high - low)
  const points: string[] = []
  function add(i: number) { points.push(`${x(i).toFixed(2)},${y(values[i]).toFixed(2)}`) }
  // Preserve local extrema in time order even for files much wider than the SVG.
  const stride = Math.ceil(values.length / 1024)
  for (let i = 0; i < values.length; i += stride) {
    const last = Math.min(i + stride, values.length) - 1
    let min = i, max = i
    for (let j = i + 1; j <= last; j++) {
      if (values[j] < values[min]) min = j
      if (values[j] > values[max]) max = j
    }
    add(i)
    for (const pos of [Math.min(min, max), Math.max(min, max)]) {
      if (pos > i && pos < last) add(pos)
    }
    if (last !== i) add(last)
  }
  return { points: points.join(' '), x, y: (i: number) => y(values[i]), meanY: y(average) }
}

function Curve({ title, plot, index }: { title: string; plot: ReturnType<typeof trace>; index: number }) {
  const x = plot.x(index)
  return <div className="trace">
    <strong>{title}</strong>
    <svg role="img" viewBox="0 0 520 84" preserveAspectRatio="none">
      <title>{title}曲线，第 {index + 1} 组读数见下表</title>
      <path d="M133 0V84 M260 0V84 M387 0V84" stroke="#ffffff15" />
      <path d={`M0 ${plot.meanY} H520`} stroke="#a5abb4" strokeDasharray="5 5" />
      <polyline points={plot.points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <path d={`M${x} 0V84`} stroke="white" />
      <circle cx={x} cy={plot.y(index)} r="5" fill="currentColor" stroke="white" strokeWidth="2" />
    </svg>
  </div>
}

export function SampleReview({ sampling, readings, peak }: { sampling: Sampling; readings: Readings; peak: number }) {
  const [ordinal, setOrdinal] = useState(peak)
  const id = useId()
  const { count, unit } = readings
  const { rows, a, p, meanA, meanP } = useMemo(() => {
    const rows = sampling.text.split(/\r\n?|\n/).filter(line => line.trim()).map(splitSample)
    const meanA = readings.sumA.div(count), meanP = readings.sumP!.div(count)
    return { rows, meanA, meanP,
      a: trace(rows.map(row => Number(row[0])), meanA.toNumber()),
      p: trace(rows.map(row => Number(row[1])), meanP.toNumber()) }
  }, [sampling, readings, count])
  const [acceleration, pressure] = rows[ordinal - 1]
  const offset = percent(sampleOffsetPct(readings, acceleration))
  return <div className="dialog-content review">
    <figure>
      <figcaption>横轴为采样顺序，纵轴独立缩放。虚线为均值，竖线为当前组。</figcaption>
      <Curve title={`减速度 (${unit})`} plot={a} index={ordinal - 1} />
      <Curve title="主缸压力 (bar)" plot={p} index={ordinal - 1} />
    </figure>
    <div className="cursor-controls">
      <button type="button" className="icon-button" aria-label="上一组" disabled={ordinal === 1} onClick={() => setOrdinal(ordinal - 1)}><ChevronLeft /></button>
      <input id={id} type="range" min={1} max={count} step={1} value={ordinal} aria-label="选择采样组" aria-valuetext={`第 ${ordinal} 组，共 ${count} 组`} onChange={event => setOrdinal(event.target.valueAsNumber)} />
      <button type="button" className="icon-button" aria-label="下一组" disabled={ordinal === count} onClick={() => setOrdinal(ordinal + 1)}><ChevronRight /></button>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <table>
        <caption className="sr-only">当前采样值与全段均值</caption>
        <thead><tr><th scope="col">采集信号</th><th scope="col">第 {ordinal} 组</th><th scope="col">全段均值</th></tr></thead>
        <tbody>
          <tr><th scope="row">减速度 ({unit})</th><td>{acceleration}</td><td>{meanA.toSignificantDigits(10).toString()}</td></tr>
          <tr><th scope="row">主缸压力 (bar)</th><td>{pressure}</td><td>{meanP.toSignificantDigits(10).toString()}</td></tr>
        </tbody>
      </table>
      <p>减速度相对均值的偏差：<strong>{offset}</strong></p>
    </div>
    <p className="review-link"><span>最大波动：第 {peak} 组（首次）</span><button className="link" type="button" onClick={() => setOrdinal(peak)}><LocateFixed />定位最大波动</button></p>
  </div>
}
