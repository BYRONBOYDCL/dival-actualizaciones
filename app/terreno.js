// CÁLCULO VALORES EN TERRENO — lógica (reglas en el proyecto DIVAL: claude/valores-en-terreno-reglas.md)
(function (global) {
  'use strict';

  var DESPACHO = 3000;
  var IVA = 1.19;

  // Precios DIVAL. Desde el 17-12-2026 TODOS los precios son con IVA incluido (importe = cantidad × precio).
  // Los que estaban + IVA se pasaron a IVA incluido: precio × 1,19 redondeado al peso.
  // unidad: 'kg' (por kilo), 'un' (por unidad), 'bolsa' (por bolsa).
  var PRECIOS_BASE = [
    { id: 'desh',      nombre: 'Pechuga deshuesada',                precio: 5819,  iva: 'con', unidad: 'kg' },
    { id: 'desh_cong', nombre: 'Pechuga deshuesada congelada 12K',  precio: 4748,  iva: 'con', unidad: 'kg' },
    { id: 'salmon_crunchy', nombre: 'Salmón con piel (Crunchy)',   precio: 13990, iva: 'con', unidad: 'kg' },
    { id: 'salmon_otros',   nombre: 'Salmón con piel (otros)',     precio: 14990, iva: 'con', unidad: 'kg' },
    { id: 'trutro',    nombre: 'Trutro fresco',                     precio: 3590,  iva: 'con', unidad: 'kg' },
    { id: 'camaron',   nombre: 'Camarón pelado desvenado 36/40',    precio: 6390,  iva: 'con', unidad: 'kg' },
    { id: 'kanikama',  nombre: 'Kanikama congelado Jetro',          precio: 3490,  iva: 'con', unidad: 'kg' },
    { id: 'palta',     nombre: 'Puré de palta congelada',           precio: 4990,  iva: 'con', unidad: 'kg' },
    { id: 'arroz',     nombre: 'Arroz Tucapel G2',                  precio: 1550,  iva: 'con', unidad: 'kg' },
    { id: 'churrasco', nombre: 'Churrasco vacuno 90 g',             precio: 990,   iva: 'con', unidad: 'un' },
    { id: 'papas',     nombre: 'Papas prefritas 2,5 kg',            precio: 5190,  iva: 'con', unidad: 'un' },
    { id: 'arr_jq',    nombre: 'Arrollado jamón queso (40 un)',     precio: 11990, iva: 'con', unidad: 'bolsa' },
    { id: 'arr_prim',  nombre: 'Arrollado primavera (40 un)',       precio: 10990, iva: 'con', unidad: 'bolsa' }
  ];
  var UNIDADES = { kg: ['kg', 'kg'], un: ['unidad', 'unidades'], bolsa: ['bolsa', 'bolsas'] };
  function textoCant(x, unidad) {
    var u = UNIDADES[unidad || 'kg'];
    return kgCL(x) + ' ' + (unidad === 'kg' || !unidad ? 'kg' : (x === 1 ? u[0] : u[1]));
  }

  function norm(t) { return String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  // Qué producto de la lista de precios es una línea del pedido.
  function producto(n, salmonPiel) {
    if (/\bsalm/.test(n)) {
      var piel = /\bsin\b/.test(n) ? 'sin' : (/\bcon\b/.test(n) ? 'con' : salmonPiel);
      return piel === 'sin' ? 'salmon_sin' : 'salmon';
    }
    if (/\barrollad/.test(n) && /\bprimavera/.test(n) || /\bprimavera/.test(n)) return 'arr_prim';
    if (/\barrollad/.test(n) || /\bjamon/.test(n)) return 'arr_jq';
    if (/\b(pechuga|desh)/.test(n) && /\b(cong|wester|western|olimpo|bello|agro|amarill|12k)/.test(n)) return 'desh_cong';
    if (/\b(pechuga|desh)/.test(n)) return 'desh';
    if (/\b(cong|congelad\w*)\b/.test(n) && /\b(wester|western|olimpo|bello|agro|amarill)/.test(n)) return 'desh_cong';
    if (/\b(trutro|tutro|tuto)s?\b/.test(n)) return 'trutro';
    if (/\barroz/.test(n)) return 'arroz';
    if (/\bcamar/.test(n)) return 'camaron';
    if (/\bkani/.test(n)) return 'kanikama';
    if (/\bpalta/.test(n)) return 'palta';
    if (/\bchurrasco/.test(n)) return 'churrasco';
    if (/\bpapa/.test(n)) return 'papas';
    return null;
  }

  // Pesos de una línea: todos los números se suman (ej. "Desh 21.63 21.46").
  function pesos(n) {
    var t = n.replace(/(\d),(\d)/g, '$1.$2');
    var m = t.match(/\d+(?:\.\d+)?/g) || [];
    return m.map(parseFloat);
  }

  // Clientes que necesitan guía de despacho física: Crunchy (todas sus sucursales) y Casa Campo / Casa Campos
  function requiereGuia(cliente) { var n = norm(cliente).trim(); return /^crunchy/.test(n) || /\bcasa\s*campos?\b/.test(n); }

  // Pasa a IVA incluido cualquier precio guardado como + IVA (precio × 1,19 redondeado al peso).
  function aIvaIncluido(lista) {
    var cambio = false;
    lista.forEach(function (p) { if (p.iva === 'sin' && p.precio > 0) { p.precio = Math.round(p.precio * IVA); cambio = true; } p.iva = 'con'; });
    return cambio;
  }

  function esCrunchy(cliente) { return /^\s*crunchy/i.test(norm(cliente)); }

  function pesosCL(x) { return '$' + Math.round(x).toLocaleString('es-CL'); }
  function kgCL(x) { return (Math.round(x * 1000) / 1000).toLocaleString('es-CL', { maximumFractionDigits: 3 }); }

  // precios: mapa id -> {nombre, precio, iva}; opciones: {salmonPiel:'con'|'sin', despacho:true}
  function calcular(cliente, pedido, precios, opciones) {
    opciones = opciones || {};
    // Si el nombre del cliente viene escrito en el pedido (línea sin producto ni números), se toma como cliente.
    var lineasPed = String(pedido).split(/\r?\n/), sinNombre = !String(cliente || '').trim() || /^sin nombre$/i.test(String(cliente).trim());
    var guiaEnPedido = false;
    lineasPed = lineasPed.filter(function (linea) {
      var l = linea.replace(/^\s*[-•*·]+\s*/, '').replace(/[:\s]+$/, '').trim(), n = norm(l);
      if (!l || /\d/.test(l) || producto(n, 'con')) return true;
      if (Object.keys(precios).some(function (k) { return precios[k].clave && new RegExp('\\b' + precios[k].clave).test(n); })) return true;
      if (requiereGuia(l)) { guiaEnPedido = true; if (sinNombre) { cliente = l; sinNombre = false; } return false; }
      if (sinNombre) { cliente = l; sinNombre = false; return false; }
      return true;
    });
    var crunchy = esCrunchy(cliente);
    var filas = [], faltan = [], revision = [], sinUnidad = false;
    lineasPed.forEach(function (linea) {
      var l = linea.replace(/^\s*[-•*·]+\s*/, '').trim();
      if (!l) return;
      var n = norm(l);
      var id = producto(n, opciones.salmonPiel || 'con');
      if (!id) Object.keys(precios).forEach(function (k) { if (!id && precios[k].clave && new RegExp('\\b' + precios[k].clave).test(n)) id = k; });
      var ps = pesos(n);
      if (!id) { faltan.push({ linea: l, motivo: 'producto sin precio en la lista' }); return; }
      if (!ps.length) { faltan.push({ linea: l, motivo: 'falta el peso' }); return; }
      if (id === 'salmon') id = crunchy ? 'salmon_crunchy' : 'salmon_otros';
      var p = precios[id];
      // Producto por kilo pedido en cajas: no se puede cobrar sin el peso real.
      if (p && (p.unidad || 'kg') === 'kg' && /\b(cjs?|cajas?)\b|\d\s*cj/.test(n)) { faltan.push({ linea: l, motivo: 'viene en cajas: escribe los kilos de cada caja' }); return; }
      if (p && (p.unidad || 'kg') === 'kg' && !/\d\s*(kg|kgs|kilos?|k)\b/.test(n)) sinUnidad = true;
      if (!p || !(p.precio > 0)) { faltan.push({ linea: l, motivo: 'no hay precio vigente para ' + (p ? p.nombre : (id === 'salmon_sin' ? 'Salmón sin piel' : id)) }); return; }
      var kg = ps.reduce(function (a, b) { return a + b; }, 0);
      var bruto = kg * p.precio;
      filas.push({ id: id, nombre: p.nombre, kg: kg, pesos: ps, precio: p.precio, iva: 'con', unidad: p.unidad || 'kg', importe: Math.round(bruto) });
    });

    // Productos repetidos en varias líneas se muestran juntos
    var porId = {}, juntas = [];
    filas.forEach(function (f) {
      var g = porId[f.id];
      if (!g) { g = porId[f.id] = { id: f.id, nombre: f.nombre, kg: 0, pesos: [], precio: f.precio, iva: f.iva, unidad: f.unidad }; juntas.push(g); }
      g.kg += f.kg; g.pesos = g.pesos.concat(f.pesos);
    });
    juntas.forEach(function (g) { g.importe = Math.round(g.kg * g.precio); });

    var despacho = opciones.despacho === false ? 0 : DESPACHO;
    var subtotal = juntas.reduce(function (a, g) { return a + g.importe; }, 0);
    var total = subtotal + despacho;

    // Revisión de operaciones: se recalcula todo por otro camino y se compara.
    var control = 0;
    juntas.forEach(function (g) {
      var k = 0; g.pesos.forEach(function (x) { k += Math.round(x * 1000); });
      control += Math.round((k / 1000) * g.precio);
    });
    var cuadra = control + despacho === total;

    if (sinUnidad) revision.push('Productos por kilo: números sin unidad tomados como kilogramos.');
    if (juntas.some(function (g) { return g.unidad !== 'kg'; })) revision.push('Productos por unidad o bolsa: el número es la cantidad de unidades o bolsas.');
    if (juntas.some(function (g) { return g.pesos.length > 1; })) revision.push('Varios pesos de un mismo producto se sumaron como uno solo.');
    revision.push('Todos los precios con IVA incluido: cantidad × precio, sin agregar IVA.');
    if (juntas.some(function (g) { return /^salmon_/.test(g.id); })) revision.push(crunchy ? 'Cliente Crunchy: precio especial de salmón (' + pesosCL((precios.salmon_crunchy || {}).precio || 0) + ' IVA incluido).' : 'Cliente no Crunchy: precio de salmón para otros clientes.');
    revision.push(despacho ? 'Despacho $3.000 sumado una vez.' : 'Despacho quitado a pedido del usuario.');
    revision.push('Cada importe redondeado al peso; total = suma de importes + despacho.');

    return { cliente: cliente, crunchy: crunchy, guia: guiaEnPedido || requiereGuia(cliente), productos: juntas, faltan: faltan, despacho: despacho,
             subtotal: subtotal, total: total, cuadra: cuadra, revision: revision };
  }

  function huella(cliente, pedido) { return norm(cliente).replace(/\s+/g, ' ').trim() + '|' + norm(pedido).replace(/\s+/g, ' ').trim(); }

  function fechaLarga(d) {
    var s = d.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function hoyClave(d) { return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  function comoTexto(r, fecha) {
    var o = ['*' + fecha + '*', '*Cliente:* ' + r.cliente, ''];
    r.productos.forEach(function (g) {
      o.push('• ' + g.nombre + ': ' + textoCant(g.kg, g.unidad) + (g.pesos.length > 1 ? ' (' + g.pesos.map(kgCL).join(' + ') + ')' : '') +
        ' × ' + pesosCL(g.precio) + ' IVA incl.' + ' = ' + pesosCL(g.importe));
    });
    if (r.despacho) o.push('• Despacho: ' + pesosCL(r.despacho));
    o.push('', '*TOTAL: ' + pesosCL(r.total) + '*');
    return o.join('\n');
  }

  var api = { PRECIOS_BASE: PRECIOS_BASE, calcular: calcular, huella: huella, fechaLarga: fechaLarga, hoyClave: hoyClave,
              comoTexto: comoTexto, textoCant: textoCant, pesosCL: pesosCL, kgCL: kgCL, esCrunchy: esCrunchy, aIvaIncluido: aIvaIncluido, requiereGuia: requiereGuia, norm: norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.Terreno = api;
})(this);
