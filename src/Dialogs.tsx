import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { BookOpen, Check, ChevronRight, FileUp, History, RotateCcw, Save, Trash2, X } from 'lucide-react'
import { calculate, numberText, parseSampling, type AccelUnit, type Sampling } from './calculate.ts'
import { exampleSources, type SavedRecord } from './project.ts'
import { GuideOverview, SampleGuide, sampleText } from './CpGuide.tsx'

export function Dialog({ title, icon, children, onClose }: {
  title: string; icon: ReactNode; children: ReactNode; onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-labelledby={id} closedby="any" onClose={onClose}>
    <header className="dialog-title"><h1 id={id}>{icon}{title}</h1>
      <button type="button" className="icon-button" onClick={onClose} aria-label="关闭"><X /></button>
    </header>
    {children}
  </dialog>
}

export function Help({ close }: { close: () => void }) {
  return <Dialog title="计算说明" icon={<BookOpen />} onClose={close}>
    <GuideOverview />
  </Dialog>
}

export function SampleEditor({ current, apply, close }: {
  current: Sampling | null; apply: (value: Sampling | null) => void; close: () => void
}) {
  const [text, setText] = useState(current?.text ?? '')
  const [unit, setUnit] = useState<AccelUnit>(current?.unit ?? 'g')
  const [error, setError] = useState('')
  const editor = useRef<HTMLTextAreaElement>(null)
  return <Dialog title="导入采样数据" icon={<FileUp />} onClose={close}>
    <form className="dialog-content" onSubmit={event => {
      event.preventDefault()
      try {
        parseSampling({ text, unit })
        apply({ text, unit })
      } catch (err) {
        setError((err as Error).message)
        editor.current?.focus()
      }
    }}>
      <p>取 0.3 g 定深度制动的稳定段，等间隔同步采样。至少两行，无表头，用逗号、空格或制表符分隔。</p>
      <SampleGuide unit={unit} />
      <div className="sampling-tools">
        <label htmlFor="unit">减速度单位</label>
        <select id="unit" name="unit" value={unit} onChange={e => setUnit(e.target.value as AccelUnit)}>
          <option>g</option><option>m/s²</option>
        </select>
        <label className="file-link"><FileUp size={16} />选择 CSV / TXT
          <input type="file" name="file" className="sr-only" accept=".csv,.txt,.tsv" onChange={async e => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            if (file.size > 1500000) return setError('文件过大，请只导入稳定段。')
            try { setText(await file.text()); setError('') } catch { setError('无法读取文件，请重新选择。') }
          }} />
        </label>
      </div>
      <label htmlFor="samples">减速度 ({unit})，主缸压力 (bar)</label>
      <textarea ref={editor} id="samples" name="samples" spellCheck="false" rows={7} value={text}
        placeholder={sampleText(unit)} aria-invalid={!!error} aria-describedby={error ? 'sample-error' : undefined}
        onChange={e => { setText(e.target.value); setError('') }} />
      {error && <p id="sample-error" className="error" role="alert">{error}</p>}
      <p className="muted">自动计算均值和极值，原手填值保留。</p>
      <div className="dialog-actions">
        {current && <button className="flat" type="button" onClick={() => apply(null)}>恢复手动输入</button>}
        <button className="secondary" type="button" onClick={close}>取消</button>
        <button className="primary" type="submit"><Check />应用数据</button>
      </div>
    </form>
  </Dialog>
}

export function Reset({ reset, close }: { reset: (clear: boolean) => void; close: () => void }) {
  return <Dialog title="重置参数" icon={<RotateCcw />} onClose={close}>
    <div className="dialog-content"><p>将替换当前输入和采样，保留历史记录。</p>
      <div className="dialog-actions">
        <button type="button" className="flat" onClick={close}>取消</button>
        <button type="button" className="secondary" onClick={() => reset(true)}>清空参数</button>
        <button type="button" className="primary" onClick={() => reset(false)}>恢复示例数据</button>
      </div>
    </div>
  </Dialog>
}

export function SaveRecord({ save, close }: { save: (name: string) => boolean; close: () => void }) {
  const [error, setError] = useState<'name' | 'storage' | null>(null)
  const nameField = useRef<HTMLInputElement>(null)
  return <Dialog title="保存记录" icon={<Save />} onClose={close}>
    <form className="dialog-content" onSubmit={e => {
      e.preventDefault()
      const name = String(new FormData(e.currentTarget).get('name')).trim()
      if (!name) {
        nameField.current?.focus()
        return setError('name')
      }
      if (!save(name)) setError('storage')
    }}>
      <label htmlFor="name">记录名称</label>
      <input ref={nameField} id="name" type="text" name="name" required maxLength={60}
        aria-invalid={error === 'name'} aria-describedby={error === 'name' ? 'name-error' : undefined}
        defaultValue={`CP 测试 ${new Date().toLocaleString('zh-CN', { hour12: false })}`} onFocus={e => e.target.select()} onChange={() => setError(null)} />
      {error && <p id="name-error" className="error" role="alert">{error === 'name' ? '请填写记录名称。' : '无法在本地保存，请导出报告。'}</p>}
      <p className="muted">记录仅存于本浏览器，清除站点数据会删除记录。</p>
      <div className="dialog-actions"><button className="secondary" type="button" onClick={close}>取消</button>
        <button className="primary" type="submit"><Save />保存</button></div>
    </form>
  </Dialog>
}

export function Records({ records, selected, load, remove, close }: {
  records: SavedRecord[] | null; selected?: string; load: (item: SavedRecord) => void; remove: (id: string) => boolean; close: () => void
}) {
  const [choice, setChoice] = useState<{ id: string; action: 'delete' | 'load' } | null>(selected ? { id: selected, action: 'load' } : null)
  const [error, setError] = useState(false)
  return <Dialog title="历史记录" icon={<History />} onClose={close}>
    <div className="dialog-content">
      {!records && <p role="alert" className="error">无法读取记录，请检查存储权限。</p>}
      {records?.length === 0 && <div className="empty"><History size={32} /><h2>暂无记录</h2></div>}
      {records?.map(item => {
        const { project, name, id } = item
        const result = calculate(project.inputs, project.sampling ? parseSampling(project.sampling) : null)
        const deleting = choice?.action === 'delete'
        return <div key={id} className="record">
          <button type="button" className="record-name" onClick={() => setChoice({ id, action: 'load' })}>
            <span><strong>{name}</strong><small>{exampleSources(project).length ? '含示例数据 · ' : ''}{new Date(item.savedAt).toLocaleString('zh-CN')} · 理论 {numberText(result.total)} / 实测 {numberText(result.measured)}</small></span><ChevronRight />
          </button>
          <button type="button" className="icon-button" aria-label={`删除 ${name}`} onClick={() => setChoice({ id, action: 'delete' })}><Trash2 /></button>
          {choice?.id === id && <div className="confirm">{deleting ? '确定删除此记录？' : '用该记录替换当前输入？'}
            <button className="flat" type="button" onClick={() => setChoice(null)}>取消</button>
            <button className="secondary" type="button" onClick={() => {
              if (deleting) { setError(!remove(id)); setChoice(null) }
              else load(item)
            }}>{deleting ? '删除' : '载入'}</button></div>}
        </div>
      })}
      {error && <p role="alert" className="error">无法删除，请检查存储权限。</p>}
    </div>
  </Dialog>
}
