import index from './src/index.html'

const server = Bun.serve({
  port: Number(process.env.PORT || 5173),
  hostname: '127.0.0.1',
  routes: {
    '/': index
  }
})

console.log(`ТОСКА listening on ${server.url}`)

