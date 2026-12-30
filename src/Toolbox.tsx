import { Activity, ArrowRight, BookOpen, ChevronRight, Disc3, FolderOpen, Gauge, History, Monitor, Target } from 'lucide-react'
import { BrakeIllustration } from './BrakeIllustration.tsx'
import { calculate, CP_UNIT, LIMIT, numberText, parseSampling } from './calculate.ts'
import { exampleSources, type SavedRecord } from './project.ts'

function RecentRecord({ item, open }: { item: SavedRecord; open: () => void }) {
  const { project } = item
  const { total, measured } = calculate(project.inputs, project.sampling && parseSampling(project.sampling))
  return <li>
    <button type="button" onClick={open}>
      <span className="recent-title"><strong>{item.name}</strong>
        <small>CP 制动力矩计算器{exampleSources(project).length > 0 && ' · 含示例数据'}</small>
      </span>
      <span>理论 CP <b>{numberText(total)}</b></span>
      <span>实测 CP <b>{numberText(measured)}</b></span>
      <time dateTime={new Date(item.savedAt).toISOString()}>{new Date(item.savedAt).toLocaleString('zh-CN', { hour12: false })}</time>
      <ChevronRight />
    </button>
  </li>
}

export function Toolbox({ records, history, help, hasDraft }: {
  records: SavedRecord[] | null; history: (id?: string) => void; help: () => void; hasDraft: boolean
}) {
  return <main className="wrap home">
    <div className="heading">
      <h1 tabIndex={-1}>制动系统开发工具箱</h1>
      <span className="local-note"><Monitor />数据仅在本机处理</span>
    </div>
    <article className="tool-card panel">
      <div className="tool-cover">
        <BrakeIllustration />
        <div className="tool-intro">
          <div className="category"><Disc3 />制动性能</div>
          <h2><span>CP</span> 制动力矩计算器</h2>
          <p>计算前后轴和整车 CP，核对实测偏差与减速度波动。</p>
          <div className="tool-actions">
            <a className="primary" href="#/cp">{hasDraft ? '继续计算' : '打开计算器'}<ArrowRight /></a>
            <button className="flat" type="button" onClick={help}><BookOpen />计算说明</button>
          </div>
        </div>
      </div>
      <dl className="specs">
        <div><dt><Gauge />CP 单位</dt><dd>{CP_UNIT}</dd></div>
        <div><dt><Target />目标工况</dt><dd>0.3 g 定深度制动</dd></div>
        <div><dt><Disc3 />整车 CP 偏差限值</dt><dd>±{LIMIT}%</dd></div>
        <div><dt><Activity />减速度波动限值</dt><dd>≤ {LIMIT}%</dd></div>
      </dl>
    </article>
    <section className="recent">
      <header><h2><History />最近记录</h2>
        {records && records.length > 3 && <button type="button" className="link" onClick={() => history()}>查看全部<ChevronRight /></button>}
      </header>
      {!records ? <p className="error">无法读取记录，请检查存储权限。</p>
        : records.length ? <ul role="list">{records.slice(0, 3).map(item =>
          <RecentRecord key={item.id} item={item} open={() => history(item.id)} />)}</ul>
        : <div className="no-records"><FolderOpen /><p>暂无记录</p></div>}
    </section>
  </main>
}
