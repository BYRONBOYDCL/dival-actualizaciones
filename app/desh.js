// SUMA DESH FACTURAS — lógica (reglas en el proyecto DIVAL: claude/suma-desh-facturas-reglas.md)
(function (global) {
  'use strict';

  var COLORES = ['roja', 'rojo', 'amarilla', 'amarillo'];
  var CLAVE = /^(desh|deshuesad\w*|bello|salm\w*|kani\w*|camar\w*|trutro\w*|tutro\w*|tuto\w*|arroz|papas?|churrasco\w*|jam[oó]n\w*|palta\w*|levo\w*|primavera\w*|pechuga\w*|pollo|bandeja\w*)$/;
  var MODIF = ['con', 'sin', 'piel', 'cong', 'congel', 'congelado', 'congelada', 'congelados', 'agro', 'agrosuper', 'wester', 'western',
               'westerfood', 'jetro', 'gag', 'normal', '7', '12', 'mm', 'gajo', 'de', 'del', 'roja', 'rojo', 'amarilla', 'amarillo', 'bello', 'desh', 'fresca',
               'fresco', 'ahumado', 'ahumada', 'trozado', 'trozada', 'pelado', 'pelados', 'desvenado', 'cocido', 'crudo', 'crema', 'laminado',
               'porcion', 'porciones', 'filete', 'filetes', 'grande', 'chico', 'mediano'];
  // Renglones que no son clientes: saludos, avisos y mensajes del sistema de WhatsApp.
  var NOTA = /^(?:(?:hola|buen dia|buenos dias|buenas tardes|buenas noches|buenas|gracias|muchas gracias|ok|okey|oka|listo|lista|vale|dale|si|no|saludos|porfa|por favor|favor|dejar|deja|dejen|entregar|entrega|entregado|entregada|pasar|pasa|llamar|llama|avisar|avisa|nota|obs|despues|antes|hasta|manana|hoy|tarde|temprano|urgente|ojo|importante|mensaje eliminado|se elimino|este mensaje|ubicacion|direccion|horario|pedido|pedidos|chao|bendiciones)\b|confirm|recib|multimedia omitid|imagen omitid|audio omitid|video omitid|sticker omitid|documento omitid|gif omitid|los mensajes y las llamadas|cifrad|se edito)/;
  function esNota(n) { n = n.replace(/[¡!¿?.,;:()"'<>]/g, ' ').replace(/\s+/g, ' ').trim(); return NOTA.test(n) || n.split(' ').length > 6; }
  function claveCli(t) { return norm(t).replace(/[.,;:!¡?¿'"()\-–]/g, ' ').replace(/\s+/g, ' ').trim(); }
  var ORDEN = ['Desh normal', 'Desh Levo', 'Desh congelada', 'Desh roja', 'Desh amarilla', 'Desh Westerfood', 'Desh Agro', 'Desh Bello',
               'Trutro', 'Camarón normal', 'Camarón Jetro', 'Camarón GAG', 'Salmón con',
               'Arroz', 'Papa 7', 'Papa 12', 'Kanikama', 'Churrasco', 'Jamón', 'Palta', 'Levo', 'Primavera'];
  // Desh, Kanikama y Salmón: precio por kg con IVA incluido (21-12-2026). Desh $5.819 = $4.890 + IVA; Kanikama $3.490.
  var PRECIOS_BASE = { 'Desh': 5819, 'Kanikama': 3490, 'Trutro': 2990, 'Camarón': 5370, 'Salmón con': 12596 };
  var CON_IVA = ['Desh', 'Kanikama', 'Salmón con'];

  function norm(t) { return String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function limpiar(l) {
    // Prefijo de WhatsApp: "[15/12, 3:26 p.m.] Byron: " o "15/12/26 15:26 - Byron: " (con o sin año, a. m./p. m.)
    l = l.replace(/^[\s  ]*\[?\d{1,2}\/\d{1,2}(?:\/\d{2,4})?,?[\s  ]+\d{1,2}:\d{2}(?::\d{2})?(?:[\s  ]*[ap]\.?[\s  ]*m\.?)?\]?[\s  ]*(?:-[\s  ]*)?(?:[^:\[\]]{1,40}:[\s  ]*)?/i, '');
    l = l.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}️‍]/gu, ' ').replace(/\*/g, ' ').replace(/^\s*[-•·>]+\s*/, '');
    return l.replace(/\s+/g, ' ').trim();
  }
  function titulo(t) {
    var sin = t.replace(/\bAM\b/g, '');
    if (sin === sin.toLowerCase()) t = t.replace(/(^|\s)(\S)/g, function (m, a, b) { return a + b.toUpperCase(); });
    return t.replace(/\bam\b/gi, 'AM');
  }
  // Números exactos: se suman en milésimas para no perder decimales.
  function mil(x) { return Math.round(parseFloat(String(x).replace(',', '.')) * 1000); }
  function fmt(m) { return (m / 1000).toLocaleString('es-CL', { maximumFractionDigits: 3 }); }

  function categoria(p) {
    var n = norm(p);
    if (/\blevo/.test(n)) return 'Desh Levo'; // Levo también es desh
    if (/\bbello\b/.test(n)) return 'Desh Bello';
    if (/\bdesh|deshues/.test(n) || /^(cong|congelad\w*)$/.test(n)) {
      if (/wester/.test(n)) return 'Desh Westerfood';
      if (/\bagro/.test(n)) return 'Desh Agro';
      if (/amarill/.test(n)) return 'Desh amarilla';
      if (/\broj/.test(n)) return 'Desh roja';
      if (/\bcong/.test(n)) return 'Desh congelada';
      return 'Desh normal';
    }
    if (/\bcamar/.test(n)) return /jetro/.test(n) ? 'Camarón Jetro' : (/\bgag\b/.test(n) ? 'Camarón GAG' : 'Camarón normal');
    if (/\bsalm/.test(n)) return 'Salmón con'; // ya no hay salmón sin piel: todo salmón es con piel
    if (/\b(trutro|tutro|tuto)/.test(n)) return 'Trutro';
    if (/\barroz/.test(n)) return 'Arroz';
    if (/\bpapa/.test(n)) return /\b12\b/.test(n) ? 'Papa 12' : (/\b7\b/.test(n) ? 'Papa 7' : 'Papa');
    if (/\bkani/.test(n)) return 'Kanikama';
    if (/\bchurrasco/.test(n)) return 'Churrasco';
    if (/\bjamon/.test(n)) return 'Jamón';
    if (/\bpalta/.test(n)) return 'Palta';
    if (/\blevo/.test(n)) return 'Levo';
    if (/\bprimavera/.test(n)) return 'Primavera';
    var w = p.trim().split(' ')[0];
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  }
  function esDesh(cat) { return cat.indexOf('Desh') === 0; }

  var RE_NUM = /^(\d+(?:[.,]\d+)?)(k|kg|kgs|kilos?|cj|cjs|cajas?|un|unid|unidades?|u)?$/i;
  var RE_UNI = /^(k|kg|kgs|kilos?|cj|cjs|cajas?|un|unid|unidades?)$/i;
  function unidad(u) { u = norm(u || ''); if (!u) return null; if (u[0] === 'k') return 'kg'; if (u[0] === 'c') return 'cj'; return 'un'; }

  // Fracciones y medias cajas ("1/2 desh", "1 1/2 desh", "½ desh", "2 y media desh", "media caja desh") → número decimal (corrección 30-12-2026)
  function fracciones(t) {
    var F = { '½': 0.5, '¼': 0.25, '¾': 0.75 };
    return String(t)
      .replace(/(\d+)\s*([½¼¾])/g, function (m, a, f) { return String(+a + F[f]); })
      .replace(/[½¼¾]/g, function (f) { return String(F[f]); })
      .replace(/(^|[^\d\/])(\d+)\s+([1-3])\/([2-4])(?![\d\/])/g, function (m, p, a, b, c) { return +b < +c ? p + String(+a + b / c) : m; })
      .replace(/(^|[^\d\/.,])([1-3])\/([2-4])(?![\d\/])/g, function (m, p, b, c) { return +b < +c ? p + String(b / c) : m; })
      .replace(/(\d+)\s+y\s+medi[oa]\b/gi, function (m, a) { return String(+a + 0.5); })
      .replace(/(^|[\s(])medi[oa]\s+(cajas?|cjs?|desh|levo|trutro|tutro|tuto)\b/gi, function (m, p, w) { return p + '0.5 ' + w; });
  }
  function procesar(texto, opciones) {
    opciones = opciones || {};
    // media caja en Desh facturas = 0,5 caja (no 0,5 kg)
    texto = String(texto).split(/\r?\n/).map(function (l) {
      if (!/[½¼¾]|(^|[^\d\/])[1-3]\/[2-4](?![\d\/])|\by\s+medi[oa]\b|(^|[\s(])medi[oa]\s/i.test(l)) return l;
      var f = fracciones(l);
      return /\b(cjs?|cajas?)\b/i.test(f) ? f : f.replace(/(\d+(?:\.\d+)?)/, '$1 cj');
    }).join('\n');
    var fusiones = {};
    String(opciones.fusiones || '').split(/\r?\n/).forEach(function (l) {
      var p = l.split('+').map(function (x) { return x.trim(); }).filter(Boolean);
      if (p.length > 1) p.slice(1).forEach(function (x) { fusiones[claveCli(x)] = p[0]; });
    });

    var orden = [], C = {}, actual = null, supuestos = [], pendientes = [], encabezado = [];
    var conteo = { leidas: 0, productos: 0, nombres: 0, pagos: 0, encabezado: 0, pendientes: 0, notas: 0, duplicadas: 0 };
    var vistasConHora = {};

    // Varios productos en una línea ("3 desh y 1 salmon crunchy flo"): se separan en una línea por producto, con el mismo cliente.
    var lineasTexto = [];
    String(texto).split(/\r?\n/).forEach(function (bruta) {
      var l = limpiar(bruta);
      var partes = l.split(/\s*(?:,|\+|;|\by\b)\s*(?=\d)/i);
      if (partes.length < 2 || !/^\d/.test(partes[0]) || !partes.every(function (x) { return /^\d/.test(x) && x.split(' ').some(function (w) { return CLAVE.test(norm(w)); }); })) {
        lineasTexto.push(bruta); return;
      }
      var ult = partes[partes.length - 1].split(' '), j = 0;
      while (j < ult.length && (RE_NUM.test(ult[j]) || RE_UNI.test(ult[j]) || CLAVE.test(norm(ult[j])) || MODIF.indexOf(norm(ult[j])) >= 0)) j++;
      var cli = ult.slice(j).join(' ');
      partes[partes.length - 1] = ult.slice(0, j).join(' ');
      partes.forEach(function (x) { lineasTexto.push(x + (cli ? ' ' + cli : '')); });
      supuestos.push('"' + l + '" tenía varios productos: se separó en ' + partes.length + ' líneas.');
    });

    function cliente(nombre) {
      nombre = titulo(nombre.replace(/^[\s.,;:!¡?¿\-–]+|[\s.,;:!¡?¿\-–]+$/g, '').trim());
      var k = claveCli(nombre);
      if (fusiones[k]) { nombre = titulo(fusiones[k]); k = claveCli(nombre); }
      if (!C[k]) { C[k] = { nombre: nombre, prod: {}, ordenProd: [], obs: [] }; orden.push(k); }
      return k;
    }
    function sumar(k, cat, cant, uni, texto) {
      var c = C[k], p = c.prod[cat];
      if (!p) { p = c.prod[cat] = { kg: 0, cj: 0, un: 0, sinU: 0, bello: 0, pesos: [] }; c.ordenProd.push(cat); }
      if (texto && cant && (uni === 'kg' || (esDesh(cat) && !uni && cat !== 'Desh Bello'))) p.pesos.push(texto);
      if (cat === 'Desh Bello' && uni !== 'kg') { p.bello += cant; p.kg += cant * 12; return; }
      if (esDesh(cat) && !uni) { p.kg += cant; return; }
      if (uni === 'kg') p.kg += cant; else if (uni === 'cj') p.cj += cant; else if (uni === 'un') p.un += cant; else p.sinU += cant;
    }

    lineasTexto.forEach(function (bruta) {
      var l = limpiar(bruta);
      if (!l) return;
      conteo.leidas++;
      var n = norm(l);

      // Mensaje pegado dos veces (misma hora y mismo texto): se cuenta una sola vez.
      if (l !== String(bruta).replace(/\s+/g, ' ').trim() && /\d{1,2}:\d{2}/.test(bruta)) {
        var huella = String(bruta).replace(/\s+/g, ' ').trim();
        if (vistasConHora[huella]) { conteo.duplicadas++; supuestos.push('Mensaje repetido (misma hora y mismo texto), se contó una vez: "' + l + '"'); return; }
        vistasConHora[huella] = true;
      }
      // Saludos, avisos y mensajes del sistema: no son clientes.
      if (!/\d/.test(n) && !n.split(' ').some(function (w) { return CLAVE.test(w); }) && esNota(n) && !/^[^:]{1,40}:\s*\S/.test(l)) {
        conteo.notas++; return;
      }

      var cuerpo = l, dp = l.match(/^([^:\d]{2,40}):\s*(.*)$/);
      // Pagos (antes que el encabezado: '150.000' es un monto) y transferencias: observación, no producto.
      if (/\b(pag(o|ado|ada|ó|o)|transfer\w*|abono|deposit\w*)\b/.test(norm(l)) && !/\d\s*(k|kg)\b/.test(norm(l))) {
        if (actual === null && !dp) { pendientes.push(l + ' (pago sin cliente)'); conteo.pendientes++; return; }
        if (dp) actual = cliente(dp[1]);
        C[actual].obs.push(dp ? dp[2] : l); conteo.pagos++; return;
      }

      if (/^(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/.test(n) || /\b\d{1,3}\.\d{3}\b/.test(n) && !/\bkg|\bk\b/.test(n) || /\$|\biva\b|\bprecios?\b/.test(n)) {
        encabezado.push(l); conteo.encabezado++; return;
      }
      if (dp) { actual = cliente(dp[1]); cuerpo = dp[2]; if (!cuerpo) { conteo.nombres++; return; } }

      var tokens = cuerpo.split(' '), nums = [], palabras = [], ultimoNum = null;
      tokens.forEach(function (t) {
        var m = t.match(RE_NUM);
        if (m) { ultimoNum = { v: mil(m[1]), u: unidad(m[2]), r: m[1].replace(',', '.') }; nums.push(ultimoNum); return; }
        if (RE_UNI.test(t) && ultimoNum && !ultimoNum.u) { ultimoNum.u = unidad(t); return; }
        ultimoNum = null; palabras.push(t);
      });

      // Producto = primera palabra clave y sus modificadores; el resto son palabras del cliente.
      var i0 = -1;
      for (var i = 0; i < palabras.length; i++) if (CLAVE.test(norm(palabras[i]))) { i0 = i; break; }
      var prodPal = [], cliPal = palabras;
      if (i0 >= 0) {
        var j = i0 + 1;
        while (j < palabras.length && MODIF.concat(COLORES).indexOf(norm(palabras[j])) >= 0) j++;
        prodPal = palabras.slice(i0, j); cliPal = palabras.slice(0, i0).concat(palabras.slice(j));
        // "desh cong wester": si no queda nombre de cliente, "wester" al final es el cliente
        if (!cliPal.length && prodPal.length > 1 && /^wester/.test(norm(prodPal[prodPal.length - 1]))) cliPal = [prodPal.pop()];
      } else if (nums.length && palabras.length >= 2 && RE_NUM.test(tokens[0])) {
        prodPal = [palabras[0]]; cliPal = palabras.slice(1);
        supuestos.push('"' + palabras[0] + '" se tomó como producto (no está en la lista de productos conocidos).');
      }
      cliPal = cliPal.filter(function (w) { return !/^(de|del|para|y)$/i.test(w); });

      if (!nums.length && !prodPal.length) { actual = cliente(cuerpo); conteo.nombres++; return; }
      if (cliPal.length) {
        var posible = cliPal.join(' ');
        if (!prodPal.length && nums.length && !C[claveCli(posible)] && actual !== null && cliPal.length === 1) {
          // "3 xxx": palabra desconocida con un cliente en curso: producto desconocido de ese cliente
          prodPal = cliPal; cliPal = [];
          supuestos.push('"' + posible + '" se tomó como producto del cliente ' + C[actual].nombre + '.');
        } else actual = cliente(posible);
      }
      if (actual === null) { pendientes.push(l + ' (sin cliente)'); conteo.pendientes++; return; }

      var cat;
      if (!prodPal.length) {
        cat = 'Desh normal';
        supuestos.push('Pesos sueltos sin producto ("' + l + '") → Desh normal.');
      } else cat = categoria(prodPal.join(' '));
      if (!nums.length) { pendientes.push(C[actual].nombre + ': "' + l + '" sin cantidad (pendiente de aclaración)'); conteo.pendientes++; return; }

      // Papa 7 / Papa 12: si el 7 o 12 está pegado a "papa" y hay otra cifra, es el tipo, no la cantidad.
      if (/^Papa/.test(cat) && nums.length > 1 && /papas?\s+(7|12)\b/.test(norm(cuerpo))) {
        var tipo = norm(cuerpo).match(/papas?\s+(7|12)\b/)[1];
        cat = 'Papa ' + tipo;
        var idx = -1; nums.forEach(function (x, k) { if (idx < 0 && x.v === +tipo * 1000 && !x.u) idx = k; });
        if (idx >= 0) nums.splice(idx, 1);
      }
      var estiloConteo = esDesh(cat) && cat !== 'Desh Bello' && RE_NUM.test(tokens[0]) && nums.length === 1 && !nums[0].u && nums[0].v % 1000 === 0;
      if (estiloConteo) {
        sumar(actual, cat, 0, 'kg'); // crea la fila del producto
        C[actual].prod[cat].sinU += nums[0].v;
      } else nums.forEach(function (x) { sumar(actual, cat, x.v, x.u, x.r); });
      conteo.productos++;
    });


    // Cliente "fantasma" ("Ahumado Bonsai" cuando existe "Bonsai"): las palabras de más eran parte del producto.
    orden.slice().forEach(function (k) {
      var real = orden.filter(function (j) { return j !== k && k.length > j.length && k.slice(-(j.length + 1)) === ' ' + j; })
                      .sort(function (a, b) { return b.length - a.length; })[0];
      if (!real) return;
      var extra = C[k].nombre.slice(0, C[k].nombre.length - C[real].nombre.length).trim();
      if (/\d/.test(extra) || extra.split(' ').length > 3) return;
      C[k].ordenProd.forEach(function (cat) {
        var a = C[k].prod[cat], b = C[real].prod[cat];
        if (!b) { C[real].prod[cat] = a; C[real].ordenProd.push(cat); return; }
        ['kg', 'cj', 'un', 'sinU', 'bello'].forEach(function (u) { b[u] += a[u]; });
        b.pesos = b.pesos.concat(a.pesos);
      });
      C[real].obs = C[real].obs.concat(C[k].obs);
      supuestos.push('"' + C[k].nombre + '" se leyó como ' + C[real].nombre + ' (la palabra "' + extra + '" es parte del producto).');
      orden.splice(orden.indexOf(k), 1);
    });
    // Nombres sin ningún producto: no son facturas; se avisan para revisar.
    orden.slice().forEach(function (k) {
      if (C[k].ordenProd.length) return;
      pendientes.push('"' + C[k].nombre + '" aparece sin productos: no se contó como factura' + (C[k].obs.length ? ' (' + C[k].obs.join('; ') + ')' : '') + '.');
      orden.splice(orden.indexOf(k), 1);
    });

    // Totales por producto (vía 1) y re-suma independiente (vía 2)
    var totales = {}, U = ['kg', 'cj', 'un', 'sinU', 'bello'];
    orden.forEach(function (k) {
      C[k].ordenProd.forEach(function (cat) {
        var t = totales[cat] || (totales[cat] = { kg: 0, cj: 0, un: 0, sinU: 0, bello: 0 });
        U.forEach(function (u) { t[u] += C[k].prod[cat][u]; });
      });
    });
    var ok = Object.keys(totales).every(function (cat) {
      return U.every(function (u) {
        var s = 0; orden.forEach(function (k) { if (C[k].prod[cat]) s += C[k].prod[cat][u]; });
        return s === totales[cat][u];
      });
    });
    var cuadra = conteo.productos + conteo.nombres + conteo.pagos + conteo.encabezado + conteo.pendientes + conteo.notas + conteo.duplicadas === conteo.leidas;

    // Comparación con la lista del usuario
    var faltanEnMensajes = [], noEstanEnLista = [];
    if (opciones.lista && opciones.lista.trim()) {
      var mia = opciones.lista.split(/\r?\n/).map(function (x) { return x.replace(/^\s*\d+[.)-]?\s*/, '').trim(); }).filter(Boolean);
      var miaN = mia.map(function (x) { var k = claveCli(x); return fusiones[k] ? claveCli(fusiones[k]) : k; });
      mia.forEach(function (x, i) { if (!C[miaN[i]]) faltanEnMensajes.push(x); });
      orden.forEach(function (k) { if (miaN.indexOf(k) < 0) noEstanEnLista.push(C[k].nombre); });
    }

    var vistos = {};
    supuestos = supuestos.filter(function (s) { if (vistos[s]) return false; vistos[s] = true; return true; });
    var cats = Object.keys(totales).sort(function (a, b) {
      var ia = ORDEN.indexOf(a), ib = ORDEN.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    });
    return { clientes: orden.map(function (k) { return C[k]; }), totales: totales, categorias: cats, supuestos: supuestos,
             pendientes: pendientes, encabezado: encabezado, conteo: conteo, auditoria: { totales: ok, lineas: cuadra },
             faltanEnMensajes: faltanEnMensajes, noEstanEnLista: noEstanEnLista };
  }

  function cantTexto(p) {
    var o = [];
    if (p.kg) o.push(fmt(p.kg) + ' kg' + (p.bello ? ' (' + fmt(p.bello) + ' Bello)' : ''));
    if (p.cj) o.push(fmt(p.cj) + ' cj');
    if (p.un) o.push(fmt(p.un) + ' unid.');
    if (p.sinU) o.push(fmt(p.sinU));
    return o.join(' + ') || '0';
  }

  // Grupo de precio de cada categoría
  function grupoPrecio(cat) {
    if (esDesh(cat)) return 'Desh';
    if (cat.indexOf('Camarón') === 0) return 'Camarón';
    return cat;
  }
  function gruposPresentes(r) {
    var g = [];
    r.categorias.forEach(function (c) { var x = grupoPrecio(c); if (g.indexOf(x) < 0 && r.totales[c].kg) g.push(x); });
    return g;
  }

  // Monto por cliente = kg × precio (redondeado por producto); total = suma de montos redondeados.
  function montos(r, precios) {
    var porCliente = [], total = 0, sinPrecio = [];
    r.clientes.forEach(function (c) {
      var m = 0;
      c.ordenProd.forEach(function (cat) {
        var kg = c.prod[cat].kg; if (!kg) return;
        var pr = precios[grupoPrecio(cat)];
        if (!(pr > 0)) { if (sinPrecio.indexOf(grupoPrecio(cat)) < 0) sinPrecio.push(grupoPrecio(cat)); return; }
        m += Math.round(kg / 1000 * pr);
      });
      porCliente.push({ nombre: c.nombre, monto: m }); total += m;
    });
    return { porCliente: porCliente, total: total, sinPrecio: sinPrecio };
  }

  function fechaLarga(d) { var s = d.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return s.charAt(0).toUpperCase() + s.slice(1); }
  function pesos(x) { return '$' + Math.round(x).toLocaleString('es-CL'); }

  function comoTexto(r, fecha, m) {
    var o = ['📋 SUMA DESH FACTURAS — ' + fecha, 'Total de clientes: ' + r.clientes.length, ''];
    r.clientes.forEach(function (c, i) {
      o.push('┌ ' + (i + 1) + '. ' + c.nombre.replace(/\bAM\b/g, '*AM* 🚨'));
      if (!c.ordenProd.length) o.push('│ (sin productos)');
      c.ordenProd.forEach(function (cat) { o.push('│ ' + cat + ': ' + cantTexto(c.prod[cat])); });
      c.obs.forEach(function (x) { o.push('│ Obs.: ' + x); });
      if (m) { var mc = m.porCliente[i]; if (mc.monto) o.push('│ Monto: ' + pesos(mc.monto)); }
      o.push('└────────');
    });
    o.push('', '🔴 RESULTADO FINAL VALIDADO 🔴');
    r.categorias.forEach(function (cat) { o.push('• ' + cat + ': ' + cantTexto(r.totales[cat])); });
    if (m) o.push('', 'TOTAL MONTOS: ' + pesos(m.total));
    if (r.supuestos.length || r.pendientes.length) {
      o.push('', 'Notas:');
      r.supuestos.forEach(function (s) { o.push('• ' + s); });
      r.pendientes.forEach(function (s) { o.push('• Pendiente: ' + s); });
    }
    o.push('', 'Auditoría: ' + r.clientes.length + ' clientes · ' + r.conteo.leidas + ' líneas leídas · totales re-sumados ' + (r.auditoria.totales && r.auditoria.lineas ? '✅' : '⚠️'));
    return o.join('\n');
  }

  // Texto para WhatsApp: formato CUADRATURA en letra de ancho fijo (bloque ```), solo datos para facturar.
  // Una cifra por producto (los pesos de desh se suman), punto decimal, ancho 26 para que no se corte en el teléfono.
  var ANCHO = 26;
  function kgP(m) { var x = Math.round(m) / 1000; return Number.isInteger(x) ? String(x) : (Math.round(x * 1000) % 10 ? x.toFixed(3) : x.toFixed(2)); }
  function nomCorto(cat) { return cat === 'Desh normal' ? 'Desh' : (cat === 'Salmón con' ? 'Salmón' : cat); }
  function partesCant(p) {
    var o = [];
    if (p.kg) o.push(kgP(p.kg) + ' kg');
    if (p.bello) o.push('(' + kgP(p.bello) + ' kg Bello)');
    if (p.cj) o.push(kgP(p.cj) + (p.cj === 1000 ? ' caja' : ' cajas'));
    if (p.un) o.push(kgP(p.un) + ' unid.');
    if (p.sinU) o.push(kgP(p.sinU));
    return o.length ? o : ['0'];
  }
  function fila(a, b) {
    if (a.length + b.length + 1 > ANCHO) return [a, new Array(Math.max(0, ANCHO - b.length) + 1).join(' ') + b];
    return [a + new Array(ANCHO - a.length - b.length + 1).join(' ') + b];
  }
  function centro(t) { var e = Math.max(0, Math.floor((ANCHO - t.length) / 2)); return new Array(e + 1).join(' ') + t; }
  function productoLineas(nombre, p) {
    var o = [];
    partesCant(p).forEach(function (q, k) { o = o.concat(fila(k ? '' : nombre, q)); });
    return o;
  }
  function textoFacturas(r) {
    // Formato propio de WhatsApp (negritas y viñetas), sin columnas ni bordes: se ve igual en cualquier teléfono.
    // "FACTURA 01 · CLIENTE", productos debajo y una línea blanca de separación al final de cada factura.
    var BARRA = '▬▬▬▬▬▬▬▬▬▬▬▬';
    var d = new Date(), hoy = ('0' + d.getDate()).slice(-2) + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + d.getFullYear();
    var n = r.clientes.length;
    var o = ['📋 *DIVAL DISTRIBUIDORA*', '_Facturas · ' + hoy + ' · ' + n + (n === 1 ? ' cliente' : ' clientes') + '_', BARRA];
    r.clientes.forEach(function (c, i) {
      o.push('', '*FACTURA ' + (i < 9 ? '0' : '') + (i + 1) + ' · ' + c.nombre.toUpperCase() + '*');
      if (!c.ordenProd.length) o.push('▸ Sin productos');
      c.ordenProd.forEach(function (cat) { o.push('▸ ' + nomCorto(cat) + ': *' + partesCant(c.prod[cat]).join(' + ') + '*'); });
      c.obs.forEach(function (x) { o.push('_Obs.: ' + x + '_'); });
      o.push(BARRA);
    });
    o.push('', '_DIVAL Distribuidora_');
    return o.join('\n');
  }

  var api = { textoFacturas: textoFacturas, procesar: procesar, cantTexto: cantTexto, montos: montos, gruposPresentes: gruposPresentes, PRECIOS_BASE: PRECIOS_BASE, CON_IVA: CON_IVA,
              comoTexto: comoTexto, fechaLarga: fechaLarga, pesos: pesos, fmt: fmt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.Desh = api;
})(this);
