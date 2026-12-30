// Keep the licenses with the standalone HTML even when it is copied out of dist/.
import { readFile, writeFile } from 'node:fs/promises'

const files = [
  'public/licenses/barlow.txt', 'public/licenses/inter.txt', 'public/licenses/noto-sans-sc.txt',
  'node_modules/react/LICENSE', 'node_modules/react-dom/LICENSE', 'node_modules/scheduler/LICENSE',
  'node_modules/decimal.js/LICENCE.md', 'node_modules/lucide-react/LICENSE',
]
const notices = await Promise.all(files.map(async file => `${file}\n${await readFile(file, 'utf8')}`))
const index = 'dist/index.html'
const html = await readFile(index, 'utf8')
const text = notices.join('\n\n').replaceAll('-->', '-- >')
await writeFile(index, `${html}\n<!-- Third-party notices\n${text}\n-->\n`)
