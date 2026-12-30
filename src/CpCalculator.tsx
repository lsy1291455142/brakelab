import { useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  Activity, BookOpen, CheckCircle2, ChevronDown, CircleAlert, CircleHelp,
  Download, FileUp, GitCompareArrows, Info, RotateCcw, Save, SlidersHorizontal,
} from 'lucide-react'
import { axleKeys, calculate, CP_UNIT, exampleProject, fields, LIMIT, numberText, optional, parseSampling,
  percent, sampleKeys, type Axis, type Field, type Inputs, type Project, type Result } from './calculate.ts'
import { displayFields, exportCsv, fieldUnit, exampleSources, labels, loadRecords, storeRecords, validated } from './project.ts'
import { Dialog, Reset, SampleEditor, SaveRecord } from './Dialogs.tsx'
import { BrakeIllustration } from './BrakeIllustration.tsx'
import { GuideDetail, guideTitles, TestBrief, type GuideTopic } from './CpGuide.tsx'
import { SampleReview } from './SampleReview.tsx'

type Popup = GuideTopic | 'review' | 'reset' | 'save' | 'samples' | 'example' | null
const axes = ['front', 'rear'] as const
const theoryRows = [['D', '卡钳缸径'], ['N', '单侧缸数'], ['R', '有效半径'], ['Mu', '摩擦系数']] as const
const roadKeys: Field[] = ['mass', 'radius', 'mean', 'pressure', 'low', 'high']
const axleName = (axis: Axis) => axis === 'front' ? '前轴' : '后轴'

function Badge({ pass }: { pass?: boolean }) {
  return <span className={`badge ${pass === undefined ? 'pending' : pass ? 'ok' : 'bad'}`}>
    {pass === undefined ? '待判定' : pass ? <><CheckCircle2 />合格</> : <><CircleAlert />超限</>}
  </span>
}

function Instrument({ result }: { result: Result }) {
  const { front, rear, total, measured, deviation, frontShare } = result
  const first = frontShare?.toDP(1)
  const last = first?.neg().plus(100)
  const split = { '--front': `${frontShare?.toNumber() ?? 0}%` } as CSSProperties
  const error = percent(deviation?.pct)
  const value = (v: string) => <strong className={v.length > 7 ? 'long-number' : ''}>{v}</strong>
  return <section className="instrument" aria-label="整车 CP 计算结果">
    <BrakeIllustration />
    <div className="summary">
      <div className="metrics">
        <div className="metric theory"><h2>整车理论 CP</h2><div>{value(numberText(total))}<span>{CP_UNIT}</span></div></div>
        <div className="metric"><h2>整车实测 CP</h2><div>{value(numberText(measured))}<span>{CP_UNIT}</span></div></div>
        <div className={`metric delta ${!deviation ? '' : deviation.pass ? 'ok' : 'bad'}`}>
          <h2>CP 偏差 <Badge pass={deviation?.pass} /></h2>
          <div>{value(error.replace('%', ''))}{deviation && <span>%</span>}</div>
        </div>
      </div>
      <div className="distribution">
        <div className="legends">
          <div><i />前轴 <b>{first ? `${first.toFixed(1)}%` : '—'}</b><span>{numberText(front?.axle)} {CP_UNIT}</span></div>
          <div><i />后轴 <b>{last ? `${last.toFixed(1)}%` : '—'}</b><span>{numberText(rear?.axle)} {CP_UNIT}</span></div>
        </div>
        <div className={`balance${frontShare ? '' : ' unknown'}`} style={split} />
      </div>
    </div>
  </section>
}

function AxisIcon({ axis }: { axis: Axis }) {
  return <svg aria-hidden="true" className={`axis-icon ${axis}`} viewBox="0 0 34 18" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
    <path d="M3 3.3Q4.5 2 10 2l16 .5q4 .4 5 3V13q-1 2-5 2.5L10 16q-6 0-7-1.5Q.5 9 3 3.3Z" />
    <path d="M10 3.8q-2 5 0 10.4l3-1V5zM23 4v10l-2-1V5Z" strokeWidth="1" />
    <g className="highlight" stroke="none"><rect x="4.5" width="5.8" height="4" rx="1" /><rect x="4.5" y="14" width="5.8" height="4" rx="1" /></g>
  </svg>
}

export function CpCalculator({ project, setProject }: {
  project: Project; setProject: (next: Project) => void
}) {
  const { inputs, sampling } = project
  const [popup, setPopup] = useState<Popup>(null)
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({})
  const [toast, setToast] = useState('')
  const [expanded, setExpanded] = useState(() => axleKeys.some(key => !!inputs[key]))
  const timer = useRef<number>(undefined)
  const sampleValues = useMemo(() => sampling && parseSampling(sampling), [sampling])
  const result = calculate(inputs, sampleValues)
  const errors = validated(project, result)
  const values = displayFields(project, result)
  const { deviation, fluctuation } = result
  const examples = exampleSources(project)
  const mixed = examples.length > 0 && examples.length !== exampleProject.exampleFields.length
  const close = () => setPopup(null)

  function notify(message: string) {
    setToast(message)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 2800)
  }
  function replaceProject(next: Project) {
    setProject(next)
    setTouched({})
    setExpanded(axleKeys.some(key => !!next.inputs[key]))
    close()
  }
  function check() {
    const invalid = fields.filter(key => errors[key])
    if (!invalid.length) return true
    setTouched(Object.fromEntries(invalid.map(key => [key, true])))
    if (invalid.some(key => axleKeys.includes(key))) setExpanded(true)
    requestAnimationFrame(() => document.getElementById(invalid[0])?.focus())
    notify('请检查标记项')
    return false
  }
  function save(name: string) {
    const item = { name, project, id: Date.now().toString(), savedAt: Date.now() }
    try { storeRecords([item, ...loadRecords()]) } catch { return false }
    close()
    notify('已保存到本浏览器')
    return true
  }
  function input(key: Field, label = false) {
    const unit = fieldUnit(key, project)
    const readOnly = !!sampling && sampleKeys.includes(key)
    const error = touched[key] || ((key === 'low' || key === 'high') && result.inconsistent && (touched.high || touched.mean || touched.low)) ? errors[key] : null
    return <div className="field">
      <label className={label ? '' : 'sr-only'} htmlFor={key}>{labels[key]}{!label && unit && ` (${unit})`}</label>
      <div className="control">
        <input type="text" id={key} name={key} inputMode={key.endsWith('N') ? 'numeric' : 'decimal'}
          title={examples.includes(key) ? '示例值' : undefined}
          readOnly={readOnly} required={!optional(key)} spellCheck="false" value={values[key]}
          placeholder={optional(key) ? '选填' : '请输入'} aria-invalid={!!error} aria-describedby={error ? `error-${key}` : undefined}
          onBlur={() => setTouched(state => ({ ...state, [key]: true }))}
          onChange={e => {
            const value = e.target.value
            setProject({ ...project, inputs: { ...inputs, [key]: value }, exampleFields: project.exampleFields.filter(k => k !== key) })
            setTouched(state => ({ ...state, [key]: false }))
          }} />
        {unit && <span>{unit}</span>}
      </div>
      {error && <div className="error" id={`error-${key}`} role="status">{error}</div>}
    </div>
  }

  return <>
    <main className="wrap">
      <div className="heading">
        <div className="tool-name"><h1 tabIndex={-1}>CP 制动力矩计算器</h1>{!!examples.length && <button type="button" className={`sample-tag${mixed ? ' mixed' : ''}`} onClick={() => setPopup('example')}>{mixed ? '含示例数据' : '示例数据'}</button>}</div>
        <div className="tools">
          <button className="flat" type="button" onClick={() => setPopup('reset')}><RotateCcw />重置</button>
          <button className="secondary" type="button" onClick={() => check() && setPopup('save')}><Save />保存记录</button>
          <button className="primary" type="button" onClick={() => {
            if (check()) { exportCsv(project, result); notify('已生成 CSV 报告') }
          }}><Download />导出报告</button>
        </div>
      </div>
      <div className="cp-overview panel">
        <Instrument result={result} />
        <TestBrief />
      </div>
      <form aria-label="制动系统参数" noValidate onSubmit={e => { e.preventDefault(); check() }}>
        <div className="panels">
          <section className="panel theoretical">
            <header className="panel-head"><h2><SlidersHorizontal />理论计算</h2>
              <button type="button" className="link" onClick={() => setPopup('theory')}><span className="math-icon" aria-hidden="true">ƒ<span>x</span></span>参数与公式</button>
            </header>
            <div className="matrix">
              <table>
                <caption className="sr-only">前后轴卡钳参数及理论结果</caption>
                <thead><tr><th scope="col">制动参数</th>{axes.map(axis => <th key={axis} scope="col"><div><AxisIcon axis={axis} />{axleName(axis)}</div></th>)}</tr></thead>
                <tbody>{theoryRows.map(([code, title]) => <tr key={code}>
                  <th scope="row">{title}{code === 'N' && <button type="button" className="hint" onClick={() => setPopup('theory')} aria-label="查看单侧缸数说明"><CircleHelp /></button>}</th>
                  {axes.map(axis => <td key={axis}>{input(`${axis}${code}`)}</td>)}
                </tr>)}</tbody>
                <tfoot>{(['wheel', 'axle'] as const).map(level => <tr key={level}>
                  <th scope="row">{level === 'wheel' ? '单轮' : '单轴'} CP</th>
                  {axes.map(axis => <td key={axis}><div className="axis-cp"><b>{numberText(result[axis]?.[level])}</b><small>{CP_UNIT}</small></div></td>)}
                </tr>)}</tfoot>
              </table>
            </div>
          </section>
          <section className="panel measured">
            <header className="panel-head"><h2><Activity />实测验证</h2>
              <button type="button" className="link" onClick={() => setPopup('vehicle')}><span className="math-icon" aria-hidden="true">ƒ<span>x</span></span>计算与判定</button>
              <button type="button" className="link import-link" onClick={() => setPopup('samples')}><FileUp />{sampleValues ? `采样数据 (${sampleValues.count})` : '导入采样'}</button>
            </header>
            <div className="test-fields">{roadKeys.map(key => <div key={key}>{input(key, true)}</div>)}</div>
            <div className="checks">
              <div><span>整车 CP 偏差</span><small>限值 ±{LIMIT}%</small><b>{percent(deviation?.pct)}</b><Badge pass={deviation?.pass} /></div>
              <div><span>减速度波动<button type="button" className="hint" onClick={() => setPopup('vehicle')} aria-label="查看减速度波动公式"><Info /></button></span><small>限值 ≤ {LIMIT}%</small><b>{percent(fluctuation?.peakPct, false)}</b><Badge pass={fluctuation?.pass} /></div>
              {fluctuation?.peakSample && <p className="review-link">
                <span>最大波动：第 {fluctuation.peakSample.ordinal} 组</span>
                <button type="button" className="link" onClick={() => setPopup('review')}><Activity />查看采样曲线</button>
              </p>}
              {result.targetPct && !result.targetPct.isZero() && <p className="notice target">平均减速度相对 0.3 g 的偏差：{percent(result.targetPct, true, false)}。请核对工况。</p>}
              {mixed && examples.some(key => sampleKeys.includes(key)) && <p className="notice">仍用示例值：{examples.filter(key => sampleKeys.includes(key)).map(key => labels[key]).join('、')}。</p>}
              {!fluctuation && !result.inconsistent && <p className="notice">填写同段减速度的均值和极值后判定波动。</p>}
            </div>
          </section>
        </div>
        <section className="panel extra">
          <h2><button className="expand" type="button" aria-expanded={expanded} aria-controls="axle-fields" onClick={() => setExpanded(!expanded)}>
            <GitCompareArrows />前后轴实测对比 <span>选填</span><ChevronDown />
          </button></h2>
          <div hidden={!expanded} id="axle-fields">
            <p>左右轮平均力矩相加，压力取同轴平均值（两侧须等压）。
              <button type="button" className="link axle-guide" onClick={() => setPopup('axles')}><BookOpen />分轴采集与公式</button>
            </p>
            {axes.map(axis => <div className="extra-row" key={axis}>
              <h3>{axleName(axis)}</h3>{input(`${axis}Torque`, true)}{input(`${axis}Pressure`, true)}
              <div><small>理论 CP ({CP_UNIT})</small><b>{numberText(result[axis]?.axle)}</b></div>
              <div><small>实测 CP ({CP_UNIT})</small><b>{numberText(result.tested[axis]?.cp)}</b></div>
              <div><small>相对偏差</small><b>{percent(result.tested[axis]?.deviation?.pct, true, false)}</b></div>
            </div>)}
          </div>
        </section>
      </form>
    </main>
    <div role="status" className={toast ? 'toast' : 'sr-only'}>{toast}</div>
    {(popup === 'theory' || popup === 'vehicle' || popup === 'axles') && <Dialog title={guideTitles[popup]} icon={<BookOpen />} onClose={close}>
      <GuideDetail topic={popup} project={project} result={result} />
    </Dialog>}
    {popup === 'example' && <Dialog title="示例数据" icon={<Info />} onClose={close}>
      <div className="dialog-content">
        <p>以下为示例值，试验前请核实或替换。</p>
        <p className="muted">{examples.map(key => labels[key]).join('、')}</p>
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={close}>返回</button>
          <button type="button" className="primary" onClick={() => {
            const cleaned = { ...inputs }
            for (const key of project.exampleFields) cleaned[key] = ''
            replaceProject({ ...project, inputs: cleaned, exampleFields: [] })
          }}>仅清空示例值</button>
        </div>
      </div>
    </Dialog>}
    {popup === 'reset' && <Reset close={close} reset={clear => {
      const empty = Object.fromEntries(fields.map(key => [key, ''])) as Inputs
      replaceProject(clear ? { inputs: empty, sampling: null, exampleFields: [] } : exampleProject)
    }} />}
    {popup === 'review' && sampling && sampleValues && fluctuation?.peakSample && <Dialog title="采样曲线复核" icon={<Activity />} onClose={close}>
      <SampleReview sampling={sampling} readings={sampleValues} peak={fluctuation.peakSample.ordinal} />
    </Dialog>}
    {popup === 'samples' && <SampleEditor current={sampling} close={close} apply={next => {
      setProject({ ...project, sampling: next }); close()
      notify(next ? '已应用采样数据' : '已恢复手动输入')
    }} />}
    {popup === 'save' && <SaveRecord save={save} close={close} />}
  </>
}
