import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// The same build runs at /, /<repo>/ and as a standalone local HTML file.
export default defineConfig({ base: './', plugins: [react(), viteSingleFile()] })
