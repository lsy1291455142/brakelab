import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, BookOpen, History, LayoutGrid } from 'lucide-react'
import { CpCalculator } from './CpCalculator.tsx'
import { Toolbox } from './Toolbox.tsx'
import { Help, Records } from './Dialogs.tsx'
import { exampleProject } from './calculate.ts'
import { loadRecords, storeRecords, type SavedRecord } from './project.ts'
import './style.css'
import './toolbox.css'
import './guide.css'

// Fragments work on project Pages and file:// without a server-side fallback.
function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

function App() {
  const inCp = useSyncExternalStore(subscribe, () => location.hash === '#/cp')
  const [draft, setDraft] = useState(exampleProject)
  const [revision, setRevision] = useState(0)
  const previousPage = useRef(inCp)
  const [popup, setPopup] = useState<'help' | 'history' | null>(null)
  const [records, setRecords] = useState<SavedRecord[] | null>([])
  const [selected, setSelected] = useState<string>()

  function refreshRecords() {
    try { setRecords(loadRecords()) } catch { setRecords(null) }
  }
  useLayoutEffect(() => {
    const title = '制动系统开发工具箱 · BrakeLab'
    document.title = inCp ? `CP 制动力矩计算器 · ${title}` : title
    if (previousPage.current !== inCp) {
      previousPage.current = inCp
      setPopup(null)
      window.scrollTo(0, 0)
      document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
    }
    if (!inCp) {
      refreshRecords()
      window.addEventListener('storage', refreshRecords)
      return () => window.removeEventListener('storage', refreshRecords)
    }
  }, [inCp])

  function history(id?: string) {
    refreshRecords()
    setSelected(id)
    setPopup('history')
  }
  function remove(id: string) {
    try {
      const next = loadRecords().filter(item => item.id !== id)
      storeRecords(next)
      setRecords(next)
      return true
    } catch { return false }
  }
  const close = () => setPopup(null)
  const help = () => setPopup('help')
  return <>
    <header className="masthead">
      <div className="wrap topbar">
        <a href="#/" className="brand" aria-label="BrakeLab 首页">
          <svg viewBox="0 0 40 28" aria-hidden="true"><path d="M0 27 11 1h7L7 27zm11 0L22 1h7L18 27zm11 0L33 1h7L29 27z" /></svg>BrakeLab
        </a>
        <nav aria-label="主导航">
          <a href="#/" aria-current={inCp ? undefined : 'page'}>{inCp ? <><ArrowLeft />返回工具箱</> : <><LayoutGrid />工具箱</>}</a>
          <button type="button" onClick={() => history()} aria-label="历史记录"><History /><span>历史记录</span></button>
          {inCp && <button type="button" onClick={help} aria-label="计算说明"><BookOpen /><span>计算说明</span></button>}
        </nav>
      </div>
    </header>
    {inCp
      ? <CpCalculator key={revision} project={draft} setProject={setDraft} />
      : <Toolbox records={records} history={history} help={help} hasDraft={draft !== exampleProject} />}
    {popup === 'help' && <Help close={close} />}
    {popup === 'history' && <Records records={records} selected={selected} close={close} remove={remove} load={item => {
      setDraft(item.project)
      setRevision(previous => previous + 1)
      close()
      if (!inCp) location.hash = '/cp'
    }} />}
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
