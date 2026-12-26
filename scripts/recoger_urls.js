// Recoge las URL oficiales de los JSON de votaciones de la XV Legislatura (congreso.es).
// NO descarga los JSON: solo lee las paginas de cada dia y guarda la lista de enlaces.
// Uso: abre https://www.congreso.es/es/opendata/votaciones en Chrome o Edge,
// pulsa F12, ve a la pestana "Consola", pega este archivo entero y pulsa Intro.
// Te pedira una carpeta donde guardar un unico archivo: urls_fuente.json
(async () => {
  // ---------- Ajustes ----------
  const LEGISLATURA = 'XV';   // numeracion romana, como la usa la web
  const MAX_DIAS = 3;         // dias a procesar. Pon null para procesarlos todos
  const PAUSA_MS = 1200;      // pausa entre paginas, para no sobrecargar el servidor
  const ORIGEN = 'https://www.congreso.es';

  const esperar = ms => new Promise(r => setTimeout(r, ms));
  const urlPagina = fecha =>
    '/es/opendata/votaciones?p_p_id=votaciones&p_p_lifecycle=0&p_p_state=normal&p_p_mode=view' +
    '&targetLegislatura=' + LEGISLATURA + '&currentLegislatura=XVI' +
    (fecha ? '&targetDate=' + fecha : '');

  // La carpeta se pide lo primero: el navegador solo la permite justo tras pulsar Intro
  if (!window.showDirectoryPicker) {
    console.error('Este navegador no permite elegir carpeta. Usa Chrome o Edge.');
    return;
  }
  const raiz = await window.showDirectoryPicker({ mode: 'readwrite' });

  class ErrorFatal extends Error {}

  async function pedirTexto(url) {
    for (let intento = 1; intento <= 3; intento++) {
      const r = await fetch(url, { credentials: 'same-origin' });
      if (r.status === 403 || r.status === 429) {
        throw new ErrorFatal('El servidor respondio ' + r.status + '. Paro para no sobrecargarlo.');
      }
      if (r.ok) return await r.text();
      await esperar(2000 * intento);
    }
    throw new Error('No se pudo leer ' + url);
  }

  const resultado = {
    fuente: 'https://www.congreso.es/es/opendata/votaciones',
    legislatura: LEGISLATURA,
    fechaConsulta: new Date().toISOString(),
    diasProcesados: 0,
    urls: [],          // { sesion, votacion, fecha, url }
    diasSinJson: [],
    errores: []
  };

  try {
    const inicio = await pedirTexto(urlPagina(null));
    const m = inicio.match(/var diasVotaciones\s*=\s*(\[[^\]]*\])/);
    if (!m) throw new ErrorFatal('No encuentro el calendario de dias con votaciones.');
    let dias = JSON.parse(m[1]);
    console.log('Dias con votaciones en la ' + LEGISLATURA + ' legislatura: ' + dias.length);
    if (MAX_DIAS) dias = dias.slice(0, MAX_DIAS);

    const vistas = new Set();
    for (const d of dias) {
      const s = String(d);
      const fecha = s.slice(6, 8) + '/' + s.slice(4, 6) + '/' + s.slice(0, 4);
      try {
        const html = await pedirTexto(urlPagina(fecha));
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const hrefs = [...doc.querySelectorAll('a')].map(a => a.getAttribute('href') || '');
        const jsons = [...new Set(hrefs.filter(h => /\/Sesion\d+\/\d{8}\/Votacion\d+\/VOT_\d+\.json$/.test(h)))];
        if (jsons.length === 0) {
          resultado.diasSinJson.push({ fecha, zip: hrefs.find(h => /\.zip$/i.test(h)) || null });
        }
        for (const h of jsons) {
          const p = h.match(/Sesion(\d+)\/\d{8}\/Votacion(\d+)\//);
          const sesion = parseInt(p[1], 10);
          const votacion = parseInt(p[2], 10);
          const clave = sesion + '-' + votacion;
          if (vistas.has(clave)) {
            resultado.errores.push({ fecha, aviso: 'sesion/votacion repetida', url: h });
            continue;
          }
          vistas.add(clave);
          const url = h.startsWith('http') ? h : ORIGEN + h;
          resultado.urls.push({ sesion, votacion, fecha, url });
        }
        resultado.diasProcesados++;
        console.log(fecha + ': ' + jsons.length + ' enlaces (' + resultado.diasProcesados + '/' + dias.length + ')');
      } catch (e) {
        if (e instanceof ErrorFatal) throw e;
        resultado.errores.push({ fecha, error: String(e) });
      }
      await esperar(PAUSA_MS);
    }
  } catch (e) {
    resultado.errores.push({ fatal: String(e) });
    console.error(String(e));
  }

  const fh = await raiz.getFileHandle('urls_fuente.json', { create: true });
  const w = await fh.createWritable();
  await w.write(JSON.stringify(resultado, null, 2));
  await w.close();
  console.log('Terminado. Enlaces: ' + resultado.urls.length +
              ', dias sin JSON: ' + resultado.diasSinJson.length +
              ', errores: ' + resultado.errores.length);
})();
