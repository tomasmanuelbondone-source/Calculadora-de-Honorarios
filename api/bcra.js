// Función serverless de Vercel: devuelve la tasa pasiva (serie 9823) y el CER (serie 9824)
// del BCRA para una o más fechas, para el cálculo Manzanelli (art. 55 Ley 27.802).
// Uso: /api/bcra?fechas=DDMMAAAA,DDMMAAAA  →  { "DDMMAAAA": { pf, cer } | null | { error: true } }
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const fechas = String((req.query && req.query.fechas) || '')
    .split(',').map(s => s.trim()).filter(Boolean);
  if (!fechas.length || fechas.length > 6 || !fechas.every(f => /^\d{8}$/.test(f))) {
    res.status(400).json({ error: 'Pasá fechas=DDMMAAAA (hasta 6, separadas por coma).' });
    return;
  }
  const out = {};
  await Promise.all(fechas.map(async (f) => {
    try {
      const r = await fetch('https://www.bcra.gob.ar/api/endpoints/series.php?desde=' + f);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const arr = await r.json();
      const valor = (id) => {
        const s = Array.isArray(arr) && arr.find(x => x.serie === id);
        return s && typeof s.valor === 'number' ? s.valor : null;
      };
      const pf = valor(9823), cer = valor(9824);
      // null = el BCRA todavía no publicó la tasa pasiva de esa fecha
      out[f] = (pf > 0 && cer > 0) ? { pf, cer } : null;
    } catch (e) {
      out[f] = { error: true };
    }
  }));
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  res.status(200).json(out);
};
