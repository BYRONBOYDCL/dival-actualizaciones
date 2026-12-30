/* Revisión interna de Suma pedidos (DIVAL).
   Lee la lista de pedidos de nuevo, línea por línea, con reglas propias y sencillas (independientes
   de la suma principal) y compara con lo que sumó la app. Si algo no coincide, lo marca para que el
   usuario lo revise y, si quiere, lo corrija; la corrección queda guardada para las próximas sumas. */
(function (global) {
  'use strict';

  // Familias de productos: la palabra debe EMPEZAR así ("almagro" no es agro).
  var FAMILIAS = [
    { fam: 'Desh', re: /^(desh|deshues|levo|bello|emulsion|pechuga)/ },
    { fam: 'Salmón', re: /^salm/ },
    { fam: 'Tutro', re: /^(trutro|tutro|tuto)s?$/ },
    { fam: 'Camarón', re: /^camar/ },
    { fam: 'Kanikama', re: /^kani/ },
    { fam: 'Papa', re: /^papa/ },
    { fam: 'Arroz', re: /^arroz/ },
    { fam: 'Churrasco', re: /^churrasco/ },
    { fam: 'Bandejas', re: /^bandeja/ },
    { fam: 'Palta', re: /^palta/ },
    { fam: 'Jamón', re: /^(jamon|arrollado)/ },
    { fam: 'Primavera', re: /^primavera/ },
    { fam: 'Pollo', re: /^(pollo|alas?$|alita)/ }
  ];
  var CONG = /^cong/;

  function norm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function palabras(t) { return norm(t).replace(/[^a-z0-9ñ.,\/ ]/g, ' ').split(/\s+/).filter(Boolean); }

  // Familia que nombra la línea (primera palabra que empieza como un producto).
  function familiaDe(t) {
    var p = palabras(t), hayCong = false;
    for (var i = 0; i < p.length; i++) {
      for (var j = 0; j < FAMILIAS.length; j++) if (FAMILIAS[j].re.test(p[i])) return FAMILIAS[j].fam;
      if (CONG.test(p[i])) hayCong = true;
    }
    return hayCong ? 'Desh' : null;   // "5 cong maki" = desh congelado
  }
  // Familia de un producto de la app ("Desh congelado Agro" → Desh, "Tutro congelado" → Tutro…)
  function familiaApp(nombre) {
    var n = norm(nombre);
    if (/^(desh|levo|bello)/.test(n)) return 'Desh';
    if (/^salm/.test(n)) return 'Salmón';
    if (/^(tutro|trutro|tuto)/.test(n)) return 'Tutro';
    if (/^camar/.test(n)) return 'Camarón';
    if (/^kani/.test(n)) return 'Kanikama';
    if (/^papa/.test(n)) return 'Papa';
    if (/^arroz/.test(n)) return 'Arroz';
    if (/^churrasco/.test(n)) return 'Churrasco';
    if (/^bandeja/.test(n)) return 'Bandejas';
    if (/^palta/.test(n)) return 'Palta';
    if (/^(jamon|arrollado)/.test(n)) return 'Jamón';
    if (/^primavera/.test(n)) return 'Primavera';
    if (/^(pollo|ala)/.test(n)) return 'Pollo';
    return null;
  }

  // Cantidad leída por la revisión: suma de todos los números de la línea que no son parte del producto
  // ("papa 12", "crunchy 4" no cuentan: el número va pegado a una palabra que no es unidad).
  function sinPrefijo(t) {   // quita "[20/12, 9:11 a. m.] Jano:" y "Cliente:" al inicio
    var x = String(t).replace(/^\s*\[[^\]]*\]\s*[^:]{1,40}:\s*/, '');
    var m = x.match(/^([^:]{1,40}):\s*(.+)$/); if (m && !familiaDe(m[1])) x = m[2];
    return x;
  }
  function cantidadDe(t, S) {
    var x = norm(S.fracciones(sinPrefijo(t))).replace(/(\d),(\d)/g, '$1.$2');
    x = x.replace(/\bpapas?\s*(7|12)\b(?=.*\d)/, 'papa');   // "1 cj papas 12" → el 12 es el tipo de papa
    var nums = [], re = /(\d+(?:\.\d+)?)\s*(kgs?|kilos?|k|cjs?|cajas?|un|unid|unidades?)?(?![a-z0-9])/g, m;
    var antes = x;
    while ((m = re.exec(x))) {
      var prev = antes.slice(0, m.index).trim().split(' ').pop() || '';
      // número que es parte de un nombre: "crunchy 4", "takumi 2", fechas 12/12
      if (/^[a-z]{3,}$/.test(prev) && !familiaDe(prev) && !/^(desh|cong\w*|con|sin|piel|y|de)$/.test(prev) && nums.length) continue;
      nums.push({ v: parseFloat(m[1]), u: m[2] ? (/^k/.test(m[2]) ? 'kg' : /^c/.test(m[2]) ? 'cajas' : 'unid') : null });
    }
    if (!nums.length) return null;
    // varios pesos con decimales seguidos ("desh 21.63 21.46"): se suman
    var dec = nums.filter(function (n) { return n.v % 1 !== 0; });
    if (nums.length > 1 && dec.length === nums.length) return { v: Math.round(nums.reduce(function (a, n) { return a + n.v; }, 0) * 1000) / 1000, u: 'kg' };
    return nums[0];
  }

  function totalApp(items) {
    var t = { kg: 0, cajas: 0, unid: 0 };
    items.forEach(function (it) { if (it.cant) { t.kg += it.cant.kg || 0; t.cajas += it.cant.cajas || 0; t.unid += it.cant.unid || 0; } });
    return t;
  }
  function cerca(a, b) { return Math.abs(a - b) < 0.001; }
  function fmt(n) { return String(Math.round(n * 1000) / 1000).replace('.', ','); }
  function cantTxt(c) {
    var p = [];
    if (c.cajas) p.push(fmt(c.cajas) + (c.cajas === 1 ? ' caja' : ' cajas'));
    if (c.kg) p.push(fmt(c.kg) + ' kg');
    if (c.unid) p.push(fmt(c.unid) + ' unid.');
    return p.join(' + ') || '0';
  }

  // r = resultado de SumaPedidos.sumar; aprobadas = { claveLinea: true }
  function revisar(texto, r, S, aprobadas) {
    aprobadas = aprobadas || {};
    var porLinea = {};
    (r.traza || []).forEach(function (tz) { var k = S.claveLinea(tz.linea); (porLinea[k] = porLinea[k] || []).push(tz); });
    var problemas = [], revisadas = 0, fam = {};
    String(texto).split(/\r?\n/).forEach(function (bruta, idx) {
      var t = String(bruta).trim(); if (!t) return;
      var k = S.claveLinea(t); if (!k) return;
      var n = norm(t);
      var f = familiaDe(sinPrefijo(t)), q = cantidadDe(t, S);
      if (!f) return;                                       // nombre de cliente, saludo, nota
      if (/^(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/.test(n.replace(/^\W+/, '')) && !q) return;   // encabezado del día
      revisadas++;
      var tz = porLinea[k] || [];
      if (tz.some(function (x) { return x.descontada || x.ignorada; })) return;   // 👍 / ❌ o línea marcada para no sumar
      var items = tz.filter(function (x) { return x.producto; });
      var corregida = tz.some(function (x) { return x.corregida; });
      // totales por familia, para la comparación general
      if (q) { var F = fam[f] = fam[f] || { kg: 0, cajas: 0, unid: 0, lineas: 0 }; F.lineas++; }
      if (aprobadas[k] || corregida) return;
      var base = { linea: t, clave: k, n: idx + 1, familia: f, leida: q, app: items };
      if (!items.length) { problemas.push(Object.assign(base, { tipo: 'nosumada', texto: 'Esta línea NO se sumó' })); return; }
      var famApp = items.map(function (x) { return familiaApp(x.producto); });
      if (famApp.indexOf(f) < 0 && famApp.every(function (x) { return x !== null; })) {
        problemas.push(Object.assign(base, { tipo: 'producto', texto: 'La línea dice ' + f + ', pero la app la sumó como ' + items.map(function (x) { return x.producto; }).join(' + ') })); return;
      }
      if (q && items.length === 1) {
        var tot = totalApp(items), v = q.v, vals = [tot.cajas, tot.kg, tot.unid].filter(function (x) { return x; });
        var ok = vals.length === 0 ? false : vals.some(function (x) { return cerca(x, v) || cerca(x, v * 2) || cerca(x, v * 10) || cerca(x, v * 10.2) || cerca(x, v * 12) || cerca(x / 10 + (tot.unid % 10) / 10, v); });
        if (f === 'Camarón' && tot.unid && (cerca(tot.unid, v) || cerca(tot.unid, v * 10))) ok = true;
        if (!ok) problemas.push(Object.assign(base, { tipo: 'cantidad', texto: 'La revisión leyó ' + fmt(v) + (q.u ? ' ' + q.u : '') + ', la app sumó ' + cantTxt(tot) }));
        else {
          var soloKg = tot.kg && !tot.cajas && !tot.unid, soloCj = tot.cajas && !tot.kg && !tot.unid;
          var convierte = cerca(tot.kg, v * 10.2) || cerca(tot.kg, v * 12);   // bandejas (10,2 kg) y Bello (12 kg) se pasan a kilos
          var malUnidad = !convierte && ((q.u === 'cajas' && soloKg) || (q.u === 'kg' && soloCj) || (!q.u && f === 'Desh' && v < 10 && soloKg && !/\d+[.,]\d+\s+\d+[.,]\d+/.test(t)));
          if (malUnidad) problemas.push(Object.assign(base, { tipo: 'unidad', texto: 'La revisión leyó ' + fmt(v) + (q.u ? ' ' + q.u : (f === 'Desh' ? ' cajas' : '')) + ', la app lo sumó como ' + cantTxt(tot) }));
        }
      }
      // cliente vacío o que parece producto
      items.forEach(function (x) {
        if (!x.cliente || familiaDe(x.cliente)) problemas.push(Object.assign({}, base, { tipo: 'cliente', texto: 'El cliente quedó como "' + (x.cliente || '—') + '"' }));
      });
    });
    // Control general: cada línea con producto quedó en la suma, descontada o ignorada
    var lineasConProd = revisadas;
    return { problemas: problemas, revisadas: lineasConProd, cantTxt: cantTxt };
  }

  var api = { revisar: revisar, familiaDe: familiaDe, cantTxt: cantTxt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.RevisionSuma = api;
})(this);
