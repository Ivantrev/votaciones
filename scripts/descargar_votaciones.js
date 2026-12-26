// Descarga los JSON de votaciones de la XV Legislatura desde congreso.es
// Uso: abre https://www.congreso.es/es/opendata/votaciones en Chrome o Edge,
// pulsa F12, ve a la pestaña "Consola", pega este archivo entero y pulsa Intro.
// Te pedirá una carpeta donde guardar los archivos.
(async () => {
  // ---------- Ajustes ----------
  const LEGISLATURA = 'XV';   // numeración romana, como la usa la web
  const MAX_DIAS = 3;         // días a procesar. Pon null para descargarlos todos
  const PAUSA_MS = 700;       // pausa entre descargas, para no sobrecargar el servidor
  const SECO = false;         // true = solo cuenta enlaces, sin guardar nada

  const esperar = ms => new Promise(r => setTimeout(r, ms));
  const urlPagina = fecha =>
    '/es/opendata/votaciones?p_p_id=votaciones&p_p_lifecycle=0&p_p_state=normal&p_p_mode=view' +
    '&targetLegislatura=' + LEGISLATURA + '&currentLegislatura=XVI' +
    (fecha ? '&targetDate=' + fecha : '');

  // La carpeta se pide lo primero: el navegador solo la permite justo tras pulsar Intro
  let raiz = null;
  if (!SECO) {
    if (!window.showDirectoryPicker) {
      console.error('Este navegador no permite elegir carpeta. Usa Chrome o Edge.');
      return;
    }
    raiz = await window.showDirectoryPicker({ mode: 'readwrite' });
  }

  class ErrorFatal extends Error {}

  async function pedir(url, tipo) {
    for (let intento = 1; intento <= 3; intento++) {
      const r = await fetch(url, { credentials: 'same-origin' });
      if (r.status === 403 || r.status === 429) {
        throw new ErrorFatal('El servidor respondio ' + r.status + '. Paro para no sobrecargarlo.');
      }
      if (r.ok) return tipo === 'texto' ? await r.text() : await r.arrayBuffer();
      await esperar(2000 * intento);
    }
    throw new Error('No se pudo descargar ' + url);
  }

  async function existe(dir, nombre) {
    try { await dir.getFileHandle(nombre); return true; } catch (e) { return false; }
  }

  const registro = {
    fuente: 'https://www.congreso.es/es/opendata/votaciones',
    legislatura: LEGISLATURA,
    fechaDescarga: new Date().toISOString(),
    diasProcesados: 0,
    guardados: 0,
    yaExistian: 0,
    diasSinJson: [],   // dias con ZIP pero sin enlaces JSON por votacion
    errores: []
  };

  try {
    const inicio = await pedir(urlPagina(null), 'texto');
    const m = inicio.match(/var diasVotaciones\s*=\s*(\[[^\]]*\])/);
    if (!m) throw new ErrorFatal('No encuentro el calendario de dias con votaciones.');
    let dias = JSON.parse(m[1]);
    console.log('Dias con votaciones en la ' + LEGISLATURA + ' legislatura: ' + dias.length);
    if (MAX_DIAS) dias = dias.slice(0, MAX_DIAS);

    for (const d of dias) {
      const s = String(d);
      const fecha = s.slice(6, 8) + '/' + s.slice(4, 6) + '/' + s.slice(0, 4);
      const html = await pedir(urlPagina(fecha), 'texto');
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const hrefs = [...doc.querySelectorAll('a')].map(a => a.getAttribute('href') || '');
      const jsons = [...new Set(hrefs.filter(h => /\/Sesion\d+\/\d{8}\/Votacion\d+\/VOT_\d+\.json$/.test(h)))];

      if (jsons.length === 0) {
        registro.diasSinJson.push({ fecha, zip: hrefs.find(h => /\.zip$/i.test(h)) || null });
      }

      for (const h of jsons) {
        const p = h.match(/Sesion(\d+)\/\d{8}\/Votacion(\d+)\//);
        const carpeta = 'Sesion' + p[1];
        const nombre = 'sesion' + parseInt(p[1], 10) + 'votacion' + parseInt(p[2], 10) + '.json';
        try {
          if (SECO) { registro.guardados++; continue; }
          const dir = await raiz.getDirectoryHandle(carpeta, { create: true });
          if (await existe(dir, nombre)) { registro.yaExistian++; continue; }
          const datos = await pedir(h, 'binario');   // se guarda tal cual, sin modificar
          const fh = await dir.getFileHandle(nombre, { create: true });
          const w = await fh.createWritable();
          await w.write(datos);
          await w.close();
          registro.guardados++;
          await esperar(PAUSA_MS);
        } catch (e) {
          if (e instanceof ErrorFatal) throw e;
          registro.errores.push({ fecha, url: h, error: String(e) });
        }
      }
      registro.diasProcesados++;
      console.log(fecha + ': ' + jsons.length + ' votaciones (' + registro.diasProcesados + '/' + dias.length + ')');
      await esperar(PAUSA_MS * 2);
    }
  } catch (e) {
    registro.errores.push({ fatal: String(e) });
    console.error(String(e));
  }

  if (!SECO && raiz) {
    const marca = registro.fechaDescarga.replace(/[:.]/g, '-');
    const fh = await raiz.getFileHandle('registro_descarga_' + marca + '.json', { create: true });
    const w = await fh.createWritable();
    await w.write(JSON.stringify(registro, null, 2));
    await w.close();
  }
  console.log('Terminado:', registro);
})();
