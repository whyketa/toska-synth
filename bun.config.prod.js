const result = await Bun.build({
  entrypoints: ['./src/index.html'],
  outdir: './dist',
  minify: true,
  target: 'browser',
  publicPath: './',
})
if (!result.success) {
  result.logs.forEach(log => console.error(log))
  process.exit(1)
}
await Bun.write('./dist/.nojekyll', '')
