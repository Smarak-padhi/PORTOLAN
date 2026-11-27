import { build } from 'esbuild'
import { copyFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

const sharedAliases = {
  '@gravitas/core/kernel': join(__dirname, '../../packages/core/dist/kernel/index.js'),
  '@gravitas/core/dependencies': join(__dirname, '../../packages/core/dist/dependencies.js'),
  '@gravitas/core': join(__dirname, '../../packages/core/dist/index.js'),
  '@gravitas/gateways': join(__dirname, '../../packages/gateways/src/index.ts'),
  '@portolan/core': join(__dirname, '../../packages/core/dist/index.js'),
  '@portolan/gateways': join(__dirname, '../../packages/gateways/src/index.ts'),
}

async function run() {
  mkdirSync(join(__dirname, 'dist/renderer'), { recursive: true })

  await Promise.all([
    build({
      entryPoints: [join(__dirname, 'src/kernel-host/index.ts')],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: join(__dirname, 'dist/kernel-host/index.mjs'),
      external: ['node:*', 'electron'],
      alias: sharedAliases,
    }),
    build({
      entryPoints: [join(__dirname, 'src/kernel-host/d3FixtureHost.ts')],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: join(__dirname, 'dist/kernel-host/d3FixtureHost.mjs'),
      external: ['node:*', 'electron'],
      alias: sharedAliases,
    }),
    build({
      entryPoints: [join(__dirname, 'src/kernel-host/d4FixtureHost.ts')],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: join(__dirname, 'dist/kernel-host/d4FixtureHost.mjs'),
      external: ['node:*', 'electron'],
      alias: sharedAliases,
    }),
    build({
      entryPoints: [join(__dirname, 'src/preload/index.ts')],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      outfile: join(__dirname, 'dist/preload/index.cjs'),
      external: ['electron'],
      alias: sharedAliases,
    }),
    build({
      entryPoints: [join(__dirname, 'src/renderer/main.tsx')],
      bundle: true,
      platform: 'browser',
      format: 'esm',
      outfile: join(__dirname, 'dist/renderer/renderer.js'),
      define: {
        'process.env.NODE_ENV': '"production"',
      },
      alias: sharedAliases,
    }),
    build({
      entryPoints: [join(__dirname, 'src/renderer/companion.ts')],
      bundle: true,
      platform: 'browser',
      format: 'esm',
      outfile: join(__dirname, 'dist/renderer/companion.js'),
      alias: sharedAliases,
    }),
    build({
      entryPoints: [join(__dirname, 'src/main/index.ts')],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: join(__dirname, 'dist/main/index.js'),
      external: ['node:*', 'electron'],
      alias: sharedAliases,
    }),
    build({
      entryPoints: [join(__dirname, 'src/main/supervisor.ts')],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: join(__dirname, 'dist/main/supervisor.js'),
      external: ['node:*', 'electron'],
      alias: sharedAliases,
    }),
    build({
      entryPoints: [join(__dirname, 'src/index.ts')],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: join(__dirname, 'dist/index.js'),
      external: ['node:*', 'electron'],
      alias: sharedAliases,
    }),
    build({
      entryPoints: [join(__dirname, 'src/types.ts')],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: join(__dirname, 'dist/types.js'),
      external: ['node:*', 'electron'],
      alias: sharedAliases,
    }),
  ])

  mkdirSync(join(__dirname, 'dist/renderer/assets/fonts'), { recursive: true })
  mkdirSync(join(__dirname, 'dist/renderer/assets/grav'), { recursive: true })
  copyFileSync(join(__dirname, 'src/renderer/assets/signature-blue-bg.png'), join(__dirname, 'dist/renderer/assets/signature-blue-bg.png'))
  const localFonts = readdirSync(join(__dirname, 'src/renderer/assets/fonts'))
  for (const f of localFonts) {
    if (f.endsWith('.woff2')) {
      copyFileSync(join(__dirname, 'src/renderer/assets/fonts', f), join(__dirname, 'dist/renderer/assets/fonts', f))
    }
  }
  const companionDirs = ['grav', 'ada', 'pixel', 'cipher', 'scout']
  for (const c of companionDirs) {
    const srcDir = join(__dirname, 'src/renderer/assets', c)
    const dstDir = join(__dirname, 'dist/renderer/assets', c)
    mkdirSync(dstDir, { recursive: true })
    try {
      const files = readdirSync(srcDir)
      for (const f of files) {
        if (f.endsWith('.png')) {
          copyFileSync(join(srcDir, f), join(dstDir, f))
        }
      }
    } catch (e) {
      console.warn(`Could not copy assets for ${c}:`, e)
    }
  }
  copyFileSync(join(__dirname, 'src/renderer/index.html'), join(__dirname, 'dist/renderer/index.html'))
  copyFileSync(join(__dirname, 'src/renderer/companion.html'), join(__dirname, 'dist/renderer/companion.html'))

  // Copy KaTeX CSS and fonts for mathematical formula rendering in Ada's Knowledge Hub
  try {
    const katexDist = join(__dirname, '../../node_modules/katex/dist')
    copyFileSync(join(katexDist, 'katex.min.css'), join(__dirname, 'dist/renderer/assets/katex.min.css'))
    const katexFonts = join(katexDist, 'fonts')
    for (const f of readdirSync(katexFonts)) {
      if (f.endsWith('.woff2')) {
        copyFileSync(join(katexFonts, f), join(__dirname, 'dist/renderer/assets/fonts', f))
      }
    }
  } catch (err) {
    console.warn('Could not copy KaTeX assets:', err)
  }

  // Copy PDF.js worker for offline, secure embedded PDF rendering and main-process PDF ingestion
  try {
    const pdfWorkerSrc = join(__dirname, '../../node_modules/pdfjs-dist/build/pdf.worker.min.mjs')
    if (existsSync(pdfWorkerSrc)) {
      copyFileSync(pdfWorkerSrc, join(__dirname, 'dist/renderer/assets/pdf.worker.min.mjs'))
    }
    const pdfMainWorkerSrc = join(__dirname, '../../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')
    if (existsSync(pdfMainWorkerSrc)) {
      copyFileSync(pdfMainWorkerSrc, join(__dirname, 'dist/main/pdf.worker.mjs'))
    }
  } catch (err) {
    console.warn('Could not copy PDF.js worker:', err)
  }

  console.log('Desktop package bundled successfully.')
}

run().catch((err) => {
  console.error('Build failed:', err)
  process.exit(1)
})
