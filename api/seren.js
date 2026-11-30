// Función serverless de Vercel: devuelve el índice de tasa pasiva del Poder Judicial de Córdoba
// para una o más fechas (el mismo que usa su calculadora oficial), para el cálculo Seren.
// Uso: /api/seren?fechas=DDMMAAAA,DDMMAAAA  →  { "DDMMAAAA": indice | null | { error: true } }
// null = Córdoba todavía no publicó el índice de esa fecha (o es un día sin índice).
const URL_CALCULAR = 'https://www.justiciacordoba.gob.ar/planillacalculosjudiciales/api/PlanillaCalculosJudiciales/Calcular';

function isoAR(ms) {
  // La calculadora oficial espera la medianoche de Argentina (03:00 UTC).
  return new Date(ms).toISOString().slice(0, 10) + 'T03:00:00.000Z';
}

async function indice(ddmmaaaa) {
  const d = +ddmmaaaa.slice(0, 2), m = +ddmmaaaa.slice(2, 4), y = +ddmmaaaa.slice(4);
  const objetivo = Date.UTC(y, m - 1, d);
  // La oficial informa como "tasa hasta" el índice del día siguiente a la fecha hasta:
  // pidiendo hasta = objetivo − 1 día obtenemos el índice del día objetivo.
  // Como fecha desde se usa el 05/03/2026, que siempre tiene índice.
  const body = {
    IdTasaJudicial: 1, Capital: 100,
    FechaDesde: isoAR(Date.UTC(2026, 2, 5)), FechaHasta: isoAR(objetivo - 864e5),
    TipoConcepto: { IdTipoConcepto: 1 }, TipoMoneda: { IdTipoMoneda: 1 }, Descripcion: 'indice',
    TipoCalculo: { IdTipoCalculo: 2 }, TasaInteres: null, TipoInteres: null,
    TipoUnidadTiempo: { IdTipoUnidadTiempo: null }, TasaTotal: null, Factor: 1
  };
  const r = await fetch(URL_CALCULAR, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    if (data && /no se encuentra un indice/i.test(data.Message || '')) return null;
    throw new Error('HTTP ' + r.status);
  }
  const item = Array.isArray(data) && data[0];
  const m2 = item && /\(100 \+ ([\d.,]+)\) \/ \(100 \+ ([\d.,]+)\)/.exec(item.Calculo || '');
  if (!m2) throw new Error('respuesta inesperada');
  const v = parseFloat(m2[1].replace(/\./g, '').replace(',', '.'));
  return isFinite(v) ? v : null;
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const fechas = String((req.query && req.query.fechas) || '')
    .split(',').map(s => s.trim()).filter(Boolean);
  if (!fechas.length || fechas.length > 40 || !fechas.every(f => /^\d{8}$/.test(f))) {
    res.status(400).json({ error: 'Pasá fechas=DDMMAAAA (hasta 40, separadas por coma).' });
    return;
  }
  const out = {};
  // De a 6 consultas por vez, para no saturar el servidor del Poder Judicial.
  for (let i = 0; i < fechas.length; i += 6) {
    await Promise.all(fechas.slice(i, i + 6).map(async (f) => {
      try { out[f] = await indice(f); } catch (e) { out[f] = { error: true }; }
    }));
  }
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  res.status(200).json(out);
};
