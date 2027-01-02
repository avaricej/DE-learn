import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
  ['/cards.json', ['cards.json', 'application/json']],
  ['/cloud.mjs', ['cloud.mjs','text/javascript']],
  ['/cloud-store.mjs', ['cloud-store.mjs','text/javascript']],
  ['/today/', ['today/index.html', 'text/html']],
  ['/today/index.html', ['today/index.html', 'text/html']],
  ...['written','write-ui','write-keys','retry'].map(name=>['/today/'+name+'.mjs',['today/'+name+'.mjs','text/javascript']]),
  ['/today/write.css', ['today/write.css','text/css']],
  ...['sql-tasks','sql-check','sql-worker','sql-ui'].map(name=>['/today/'+name+'.mjs',['today/'+name+'.mjs','text/javascript']]),
  ['/today/sql.css', ['today/sql.css', 'text/css']],
  ['/today/style.css', ['today/style.css', 'text/css']],
  ['/today/app.mjs', ['today/app.mjs', 'text/javascript']],
  ['/today/free.mjs', ['today/free.mjs', 'text/javascript']],
  ['/today/packs.mjs', ['today/packs.mjs', 'text/javascript']],
  ['/today/workshop.mjs', ['today/workshop.mjs', 'text/javascript']],
  ['/today/starter.mjs', ['today/starter.mjs', 'text/javascript']],
  ['/today/speech.mjs', ['today/speech.mjs', 'text/javascript']],
  ['/today/expressions.mjs', ['today/expressions.mjs', 'text/javascript']],
  ['/today/shows.mjs', ['today/shows.mjs', 'text/javascript']],
  ['/today/scene.mjs', ['today/scene.mjs', 'text/javascript']],
  ['/today/practice.mjs', ['today/practice.mjs', 'text/javascript']],
  ['/today/free.css', ['today/free.css', 'text/css']],
  ['/today/engine.mjs', ['today/engine.mjs', 'text/javascript']],
  ['/today/english.mjs', ['today/english.mjs', 'text/javascript']],
  ['/today/course.mjs', ['today/course.mjs', 'text/javascript']],
  ['/today/day.mjs', ['today/day.mjs', 'text/javascript']],
  ['/today/guide.mjs', ['today/guide.mjs', 'text/javascript']],
  ['/today/mock.mjs', ['today/mock.mjs', 'text/javascript']],
  ['/today/projects.mjs', ['today/projects.mjs', 'text/javascript']],
  ['/calendar/preferences.mjs', ['calendar/preferences.mjs', 'text/javascript']],
  ['/calendar/mandarin.mjs', ['calendar/mandarin.mjs', 'text/javascript']],
  ['/today/mandarin.mjs', ['today/mandarin.mjs', 'text/javascript']],
  ['/today/mandarin-course.mjs', ['today/mandarin-course.mjs', 'text/javascript']],
  ['/today/mandarin.css', ['today/mandarin.css', 'text/css']],
  ['/calendar/', ['calendar/index.html','text/html']],
  ['/listen/', ['listen/index.html','text/html']],
  ['/prompts/', ['prompts/index.html','text/html']],
  ['/today/lessons.dat', ['today/lessons.dat', 'text/plain']],
  ['/business/', ['business/index.html', 'text/html']],
  ['/business/index.html', ['business/index.html', 'text/html']],
  ['/business/style.css', ['business/style.css', 'text/css']],
  ['/business/app.js', ['business/app.js', 'text/javascript']],
]);
for(const file of ['walk.mjs','walk.css','cluster-orders.mjs','cluster-orders.css','calendar/slots.mjs']){
  assets.set('/'+file,[file,file.endsWith('.css')?'text/css':'text/javascript'])
}
const host = '127.0.0.1';
const port = Number(process.env.DE_LEARN_PORT ?? 8765);

createServer(async (request, response) => {
  const path = request.url.split('?')[0];
  const pg = /^\/today\/pg-0\.6\.4\/(?:index\.js|chunk-[A-Z0-9]+\.js|(?:initdb|pglite)\.wasm|pglite\.data)$/.test(path);
  const asset = pg ? [path.slice(1), path.endsWith('.js')?'text/javascript':path.endsWith('.wasm')?'application/wasm':'application/octet-stream'] : assets.get(path);
  if (!asset) {
    response.writeHead(404).end();
    return;
  }
  const [file, type] = asset;
  try {
    const content = await readFile(new URL(file, import.meta.url));
    response.writeHead(200, {
      'Content-Type': type + (type.startsWith('application/')?'':'; charset=utf-8'),
      'Cache-Control': 'no-store',
    }).end(content);
  } catch {
    response.writeHead(500).end();
  }
}).listen(port, host, () => {
  console.log('Справочник: http://' + host + ':' + port);
});
