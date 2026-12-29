// Bündelt den Prototyp in eine einzelne HTML-Datei: dist/index.html
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const result = await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  write: false,
  minify: true,
  charset: 'utf8',
  target: 'es2022',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
});
const script = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
const [template, css] = await Promise.all([
  readFile('src/index.html', 'utf8'),
  readFile('src/styles.css', 'utf8'),
]);
const html = template.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => script);
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html);
console.log(`dist/index.html: ${Math.round(html.length / 1024)} KB`);
