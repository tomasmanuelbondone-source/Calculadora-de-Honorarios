// Función serverless de Vercel: lee de la página oficial del RIPTE (argentina.gob.ar) el índice
// "RIPTE No Decreciente" (base 07/94 = 100, uso exclusivo Riesgos del Trabajo) de los meses publicados.
// Uso: /api/ripte  →  { fuente, serie: [ { mes: "YYYY-MM", indice } ... ] }
const FUENTE = 'https://www.argentina.gob.ar/trabajo/seguridadsocial/ripte';
const MESES = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
  setiembre: 9, septiembre: 9, octubre: 10, noviembre: 11, diciembre: 12
};

function numeroAR(s) {
  const v = parseFloat(String(s).replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.'));
  return isFinite(v) ? v : null;
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const r = await fetch(FUENTE, { headers: { 'User-Agent': 'Mozilla/5.0 (calculadora de honorarios)' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const html = await r.text();
    const serie = [];
    for (const fila of html.split(/<tr[\s>]/i).slice(1)) {
      const mes = /data-label=(?:&nbsp;)?Mes>\s*([A-Za-zÁÉÍÓÚáéíóú]+)\s*\/\s*(\d{4})/i.exec(fila);
      const ind = /data-label=RIPTE[^>]*>\s*([\d.,]+)\s*</i.exec(fila);
      if (!mes || !ind) continue;
      const m = MESES[mes[1].toLowerCase()];
      const v = numeroAR(ind[1]);
      if (!m || !v) continue;
      serie.push({ mes: mes[2] + '-' + String(m).padStart(2, '0'), indice: v });
    }
    if (!serie.length) throw new Error('no encontré la tabla del RIPTE');
    serie.sort((a, b) => a.mes.localeCompare(b.mes));
    res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=86400');
    res.status(200).json({ fuente: FUENTE, serie });
  } catch (e) {
    res.status(502).json({ error: e.message || String(e) });
  }
};
