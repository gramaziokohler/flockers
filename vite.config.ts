import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { target: 'safari16' },
  optimizeDeps: { exclude: ['js-aruco2'] },
  plugins: [{
    name: 'aruco-browser-module',
    enforce: 'pre',
    transform(source, id) {
      // Upstream exports through top-level `this`, which works in Node's
      // CommonJS wrapper but has no meaning in a browser ES module.
      if (id.endsWith('/js-aruco2/src/aruco.js')) {
        return source.replace("var CV = this.CV || require('./cv').CV;", "import { CV } from './cv.js';")
          .replace('this.AR = AR;', 'export default { AR };');
      }
      if (id.endsWith('/js-aruco2/src/cv.js')) return source.replace('this.CV = CV;', 'export { CV };');
    },
  }],
  server: {
    proxy: {
      '/api': 'http://localhost:4100',
      '/socket.io': { target: 'http://localhost:4100', ws: true },
    },
  },
});
