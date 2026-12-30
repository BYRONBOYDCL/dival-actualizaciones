// CONTEO DE CLIENTES — lógica (reglas en el proyecto DIVAL: claude/conteo-clientes-reglas.md)
// Usa la misma lectura de líneas que Suma pedidos para reconocer a los clientes en cualquier formato.
(function (global) {
  'use strict';
  var S = (typeof module !== 'undefined' && module.exports) ? require('./suma.js') : global.SumaPedidos;

  var DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function norm(t) { return String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function clave(t) { return norm(t).replace(/\s+/g, ' ').trim(); }

  function fechaLarga(d) {
    var s = d.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // Fecha de la lista: la que trae el texto; si solo trae el día, el último de ese día hasta hoy; si nada, hoy.
  function fechaLista(texto, hoy) {
    var n = norm(texto.split(/\r?\n/).slice(0, 5).join(' '));
    var nota = null, d = null;
    var f = n.match(/\b(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?\b/);
    var fl = n.match(new RegExp('\\b(\\d{1,2})\\s+de\\s+(' + MESES.join('|') + ')(?:\\s+(?:de\\s+)?(\\d{4}))?'));
    if (fl) d = new Date(fl[3] ? +fl[3] : hoy.getFullYear(), MESES.indexOf(fl[2]), +fl[1]);
    else if (f && +f[2] >= 1 && +f[2] <= 12) { var y = f[3] ? +f[3] : hoy.getFullYear(); if (y < 100) y += 2000; d = new Date(y, +f[2] - 1, +f[1]); }
    var dm = n.match(new RegExp('\\b(' + DIAS.join('|') + ')\\b'));
    if (d) {
      if (dm && DIAS[d.getDay()] !== dm[1]) nota = 'El día escrito (' + dm[1] + ') no coincide con la fecha ' + fechaLarga(d) + '. Se usó la fecha.';
      return { fecha: d, nota: nota };
    }
    if (dm) {
      d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
      while (DIAS[d.getDay()] !== dm[1]) d.setDate(d.getDate() - 1);
      return { fecha: d, nota: d.getDate() === hoy.getDate() ? null : 'La lista dice "' + dm[1] + '": se tomó el ' + fechaLarga(d) + '.' };
    }
    return { fecha: hoy, nota: 'La lista no trae fecha: se usó la de hoy.' };
  }

  // opciones.pendientes = true: los clientes con 👍 (ya entregados) NO se cuentan → "cuántos clientes van quedando".
  // Sin esa opción, 👍 se cuenta (total del día). ❌ nunca se cuenta.
  function contar(texto, hoy, opciones) {
    hoy = hoy || new Date();
    var pendientes = !!(opciones && opciones.pendientes);
    var corr = {}; try { if (typeof localStorage !== 'undefined') corr = JSON.parse(localStorage.getItem('suma_correcciones') || '{}') || {}; } catch (e) {}
    var r = S.sumar(texto, { ignorarEstrella: true, correcciones: corr });
    var EQ = /❌/u, OK = /\u{1F44D}/u;

    // Por cliente: líneas sumadas, 👍 y ❌
    var info = {};
    r.recibidos.forEach(function (c) { info[clave(c)] = { nombre: c, x: 0, ok: 0 }; });
    r.descontados.forEach(function (d) {
      var i = info[clave(d.cliente)]; if (!i) return;
      if (d.motivo === 'x' || EQ.test(d.texto)) i.x++; else i.ok++;
    });
    var sumados = {}; r.sumados.forEach(function (c) { sumados[clave(c)] = true; });

    var lista = [], excluidos = [], ambiguos = [], entregados = [];
    r.recibidos.forEach(function (c) {
      var i = info[clave(c)];
      var soloX = i.x > 0 && !i.ok && !sumados[clave(c)];
      if (soloX) excluidos.push(c);
      else if (pendientes && i.ok > 0 && !sumados[clave(c)]) entregados.push(c);   // todo lo suyo con 👍
      else {
        if (pendientes && i.ok > 0) ambiguos.push(c + ' tiene líneas con 👍 y otras sin 👍: se contó como pendiente.');
        lista.push(c);
        if (i.x > 0) ambiguos.push(c + ' tiene una línea con ❌ y otras sin ❌: se contó. Revisa si se le entregó.');
      }
    });
    r.sinPedido.forEach(function (c) { ambiguos.push('"' + c + '" aparece sin productos: no se contó. Si es un cliente, agrégalo.'); });
    r.noReconocidas.forEach(function (c) { ambiguos.push('Línea sin reconocer: ' + c); });
    (r.revisar || []).forEach(function (c) { ambiguos.push(c); });

    // Control: sin duplicados y numeración = total
    var vistos = {}, dup = false;
    lista.forEach(function (c) { var k = clave(c); if (vistos[k]) dup = true; vistos[k] = true; });
    var f = fechaLista(texto, hoy);
    return { fecha: f.fecha, notaFecha: f.nota, clientes: lista, total: lista.length, excluidos: excluidos, ambiguos: ambiguos,
             pendientes: pendientes, entregados: entregados,
             control: { sinDuplicados: !dup, cuadra: lista.length === Object.keys(vistos).length } };
  }

  function comoTexto(r) {
    var o = [(r.pendientes ? '*CLIENTES QUE QUEDAN POR ENTREGAR — ' : '*CANTIDAD EXACTA DE CLIENTES — ') + fechaLarga(r.fecha) + '*', '',
             r.pendientes ? 'Sin contar los clientes con 👍 (ya entregados), en el orden original:' : 'Contando cada cliente una sola vez y respetando el orden original:', ''];
    r.clientes.forEach(function (c, i) { o.push((i + 1) + '. ' + c.replace(/\bAM\b/gi, '*AM* 🚨')); });
    o.push('', r.pendientes ? '*QUEDAN: ' + r.total + ' CLIENTES*' : '*TOTAL: ' + r.total + ' CLIENTES*');
    if (r.pendientes && r.entregados.length) o.push('', '👍 Ya entregados (' + r.entregados.length + '): ' + r.entregados.join(', '));
    if (r.excluidos.length) o.push('', '❌ No contabilizados (no estaban en su domicilio): ' + r.excluidos.join(', '));
    if (r.ambiguos.length) { o.push('', 'Revisar:'); r.ambiguos.forEach(function (a) { o.push('• ' + a); }); }
    return o.join('\n');
  }

  var api = { contar: contar, comoTexto: comoTexto, fechaLarga: fechaLarga };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.Conteo = api;
})(this);
