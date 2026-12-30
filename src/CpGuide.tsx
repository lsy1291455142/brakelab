import { BookOpen, ChevronRight, ClipboardList, Printer } from 'lucide-react'
import type { ReactNode } from 'react'
import { CP_UNIT, G, LIMIT, type AccelUnit, type Project, type Result } from './calculate.ts'
import { exampleSources } from './project.ts'
import { calculationSteps } from './steps.ts'

export type GuideTopic = 'theory' | 'vehicle' | 'axles'
export const guideTitles = {
  theory: '理论 CP 与参数',
  vehicle: '整车实测与判定',
  axles: '分轴实测',
}

function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return <details className="disclosure">
    <summary><ChevronRight />{title}</summary>
    <div>{children}</div>
  </details>
}

const introTitle = 'CP 定义与意义'

function CpIntro() {
  return <>
    <p><strong>定义：</strong>CP（{CP_UNIT}）= 轮端制动力矩 ÷ 制动压力。相同压力下，CP 越大，制动力矩越大。</p>
    <p><strong>示例：</strong>整车 CP 为 75 {CP_UNIT}，主缸压力为 20 bar 时，四轮总制动力矩为 75 × 20 = 1500 N·m。</p>
    <p><strong>用途：</strong>等压时，前后轴 CP 占比反映力矩分配。对比实测与理论 CP，可判断制动输出是否符合设计预期。</p>
  </>
}

function WindowGuide() {
  return <>
    <figure className="signal-example">
      <figcaption>选段示意：横轴为时间，纵轴刻度不同</figcaption>
      <div className="signal-legend"><span>主缸压力</span><span>减速度</span></div>
      <svg viewBox="0 0 400 86" preserveAspectRatio="none" aria-hidden="true">
        <rect x="100" y="0" width="200" height="86" fill="#4bd5a210" />
        <path d="M0 22H400M0 44H400M0 66H400" stroke="#ffffff15" />
        <path d="M100 0V86M300 0V86" stroke="#58cfa59e" strokeDasharray="4 4" />
        <path d="M0 80H16C40 80 49 12 72 12L97 15L119 13L143 15L159 14L174 15L199 12L215 15L242 14L261 16L280 14L307 15Q325 14 334 35T372 80H400" stroke="var(--accent)" />
        <path d="M0 82H30C53 82 61 37 81 38L99 41L120 38L140 40L163 36L190 38L213 41L240 39L258 36L285 38L308 41Q327 38 343 59T380 82H400" stroke="var(--rear)" strokeDasharray="6 3" />
      </svg>
      <div className="signal-periods"><span>建压</span><strong>取共同稳定段</strong><span>释放</span></div>
    </figure>
    <p><strong>取数示例：</strong>车速从 50 降至 30 km/h（约 1.9 秒）。确认踏板行程不变、两条曲线都稳定，按车速取整段，不删点。</p>
  </>
}

function TestPlan({ printable = false }: { printable?: boolean }) {
  return <section className="run-card">
    <header>
      <h2>CP 现场操作卡 · 0.3 g 定深度制动</h2>
      {printable && <button type="button" className="link" onClick={() => window.print()}><Printer />打印操作卡</button>}
    </header>
    <p className="run-scope"><strong>仅限受训人员在干燥、平直的封闭试验道操作，留足停车距离。</strong>以下为示例，以车型要求和批准的试验规程为准。</p>
    <div className="test-plan">
      <div>
        <h3>试车员</h3>
        <ol className="drive-steps">
          <li><strong>每趟试验前｜检查制动盘初温</strong>
            <p>逐轮测量并记录盘温。任一轮不在规定范围内，按规程调温并复测，达标后再试。</p></li>
          <li><strong>起步前｜检查车辆</strong>
            <p>核对空载状态、胎压和制动功能。约定口令、制动点和退出路线。</p></li>
          <li><strong>D 挡直线加速至约 65 km/h，松油门</strong>
            <p><b>仅当车型说明和试验规程均允许行驶中切入 N 挡</b>，才可挂 N 挡并确认动力脱开。否则用批准的试验挡位或模式。</p></li>
          <li><strong>约 60 km/h｜平顺踩至 0.3 g</strong>
            <p>听到“就绪”后踩下踏板。采集员报出 0.3 g（约 2.94 m/s²）时停止加深。</p></li>
          <li><strong>保持踏板行程不变</strong>
            <p>不补踩、不回松、不换挡。</p></li>
          <li><strong>约 20 km/h｜确认安全后平顺松开踏板</strong>
            <p>按规程停车或驶离。遇跑偏等异常，立即中止试验，安全停车。</p></li>
        </ol>
      </div>
      <div>
        <h3>采集员</h3>
        <p><strong>起步前开始记录，松踏板后停止。</strong>记下空载质量和滚动半径。等间隔同步采集车速、挡位、踏板行程、减速度和主缸压力，每趟单独保存。</p>
        <WindowGuide />
        <p><strong>导入两列：</strong>减速度（g 或 m/s²）、主缸压力（bar），无表头。</p>
        <p><strong>复核：</strong>工况不符、调脚、丢样或信号错位，排查后重测。若有动力拖曳、再生制动、ABS 或压力分配干预，不直接与理论值比较。</p>
        <p className="run-goal"><strong>判定：</strong>整车 CP 偏差在 ±{LIMIT}% 内，减速度波动 ≤ {LIMIT}%。0.3 g 工况另按规程核验。</p>
      </div>
    </div>
    {printable && <div className="run-notes">
      <h3>现场记录</h3>
      <p>日期 / 车号：__________________　趟次：________　驾驶员 / 采集员：__________________</p>
      <p>制动盘初温（°C）：左前 ______　右前 ______　左后 ______　右后 ______　允许范围 ______ 至 ______</p>
      <p>实际挡位 / 模式：____________　起制动 / 释放：________ / ________ km/h</p>
      <p>取数区间：________ 至 ________ km/h　原始文件 / 异常记录：____________________________</p>
    </div>}
  </section>
}

export function CpBriefs() {
  return <>
    <details className="brief disclosure">
      <summary><BookOpen /><strong>{introTitle}</strong><ChevronRight /><span>每 1 bar 制动压力能产生多大力矩？</span></summary>
      <div><CpIntro /></div>
    </details>
    <details className="brief test-brief disclosure">
      <summary><ClipboardList /><strong>试验工况与采集方法</strong><ChevronRight /><span>示例：60 → 20 km/h · 0.3 g 定深度制动</span></summary>
      <div><TestPlan printable /></div>
    </details>
  </>
}

// Keep the example, placeholder and worked averages in the selected unit.
const exampleRows = [['0.288', '24.7'], ['0.297', '25.0'], ['0.315', '25.3']]
export function sampleText(unit: AccelUnit) {
  return exampleRows.map(([a, p]) => `${unit === 'g' ? a : G.mul(a)}, ${p}`).join('\n')
}

export function SampleGuide({ unit }: { unit: AccelUnit }) {
  return <Disclosure title="如何选取稳定段？">
    <WindowGuide />
    <p>每行对应同一时刻。制动加速度为负时，换算为正的减速度，排除加速段。</p>
    <pre className="formula">{sampleText(unit)}</pre>
    <p>示例均值：{unit === 'g' ? '0.300' : G.mul('0.3').toString()} {unit}、25 bar。减速度相对均值为 −4% 至 +5%，最大波动为 5%。</p>
  </Disclosure>
}

function TheoryGuide() {
  return <>
    <div className="formula">单侧活塞面积 A = π × d² × n / 4<br />单轮 CP = 2 × 0.1 × A × μ × r / 1000<br />单轴 CP = 2 × 单轮 CP<br />整车理论 CP = 前轴 CP + 后轴 CP</div>
    <p><strong>d</strong>：活塞直径（mm）　<strong>n</strong>：单侧活塞数<br />浮钳只计有活塞的一侧，对称对置四活塞填 2。异径或非对称卡钳不适用。</p>
    <p><strong>r</strong>：制动盘有效半径（mm），不是盘外半径。<br /><strong>μ</strong>：试验工况下摩擦片与盘的摩擦系数。</p>
    <p>每轴两轮相同，每轮两个摩擦面。各轮与主缸等压，不计损失。1 bar = 0.1 N/mm²，半径除以 1000 换算为米。</p>
    <p>轴占比 = 该轴理论 CP / 整车理论 CP × 100%。整车按未舍入值求和。</p>
  </>
}

function VehicleGuide() {
  return <>
    <p>用同一稳定段的平均减速度和平均主缸压力计算，不对逐点 CP 求平均。</p>
    <div className="formula">ā = Σaᵢ / N，p̄ = Σpᵢ / N（N 为样本数）<br />整车实测 CP = m<sub>k</sub> × ā × R / p̄</div>
    <p>m<sub>k</sub>：空载质量（kg）　ā：平均减速度（m/s²）<br />R：滚动半径（m）　p̄：平均主缸压力（bar）<br />1 g = {G.toString()} m/s²，1 m = 1000 mm。</p>
    <h3>判定标准</h3>
    <div className="formula">CP 偏差 = (实测 CP − 理论 CP) / 理论 CP × 100%<br />减速度波动 = max(|a<sub>min</sub> − ā|, |a<sub>max</sub> − ā|) / ā × 100%</div>
    <p>CP 偏差为正表示实测高于理论。缺少减速度最大值或最小值时，不判定波动。</p>
    <p>两项各自的绝对值 ≤ {LIMIT}% 即合格，先判定再四舍五入。0.3 g 的容差按项目规程执行。</p>
    <p>模型忽略坡度、风阻、滚阻和转动惯量。再生制动、ABS、制动力分配介入或各轮与主缸不同压时，不宜直接比较。</p>
  </>
}

function AxleGuide() {
  return <>
    <p>仅凭整车减速度无法推算分轴 CP。取同一稳定段的左右轮平均力矩之和及该轴平均轮缸压力。两侧须等压，压力不相加。</p>
    <div className="formula">分轴实测 CP = (左轮平均力矩 + 右轮平均力矩) / 该轴平均压力<br />分轴偏差 = (实测 CP − 理论 CP) / 理论 CP × 100%</div>
    <p>示例：(600 + 620) N·m / 20 bar = 61 {CP_UNIT}。分轴结果不参与整车判定。</p>
  </>
}

const guides = { theory: TheoryGuide, vehicle: VehicleGuide, axles: AxleGuide }

export function GuideOverview() {
  return <div className="guide">
    <Disclosure title={introTitle}><CpIntro /></Disclosure>
    <Disclosure title="试验工况与采集方法"><TestPlan /></Disclosure>
    <Disclosure title={guideTitles.theory}><TheoryGuide /></Disclosure>
    <Disclosure title={guideTitles.vehicle}><VehicleGuide /></Disclosure>
    <Disclosure title={guideTitles.axles}><AxleGuide /></Disclosure>
  </div>
}

export function GuideDetail({ topic, project, result }: { topic: GuideTopic; project: Project; result: Result }) {
  const Description = guides[topic]
  const steps = calculationSteps(project.inputs, result)
  const lines = topic === 'vehicle' ? [...steps.vehicle, ...steps.checks] : steps[topic]
  const examples = exampleSources(project)
  return <div className="guide">
    <section className="worked-example">
      <h2>当前数据代入{examples.length > 0 && <span>含示例数据</span>}</h2>
      {lines.map(line => <p key={line}>{line}</p>)}
      {topic === 'theory' && !result.total && <p>请补全前后轴参数。</p>}
      {topic === 'vehicle' && <>
        {!result.measured && <p>请核对质量、滚动半径、平均减速度和平均压力。</p>}
        {!result.total && <p>缺少理论 CP，无法计算偏差。</p>}
        {!result.fluctuation && <p>请核对同段减速度的均值和极值。</p>}
      </>}
      {topic === 'axles' && !lines.length && <p>请填写该轴总力矩和平均压力。</p>}
      {!!lines.length && <small>显示值已四舍五入，计算用原值。</small>}
    </section>
    {topic === 'vehicle' && <Disclosure title="现场操作卡"><TestPlan /></Disclosure>}
    <Description />
  </div>
}
