// SUMA PEDIDOS CLIENTES — lógica (reglas en el proyecto DIVAL: claude/suma-pedidos-clientes-reglas.md)
(function (global) {
  'use strict';

  var CLIENTES_JETRO = ['jinsei', 'sushilovers', 'lovers', 'crespa', 'ciano'];
  var CLIENTES_PAPA7 = ['entero', 'emporio', 'aito', 'oishi'];
  var CLIENTES_PAPA12 = ['wester', 'western'];
  var COLORES = ['rojo', 'roja', 'azul', 'verde', 'blanco', 'blanca', 'negro', 'negra', 'naranjo', 'naranja', 'morado', 'morada', 'rosado', 'rosada', 'cafe', 'gris', 'celeste', 'lila'];

  // Palabras que indican producto (sirven para separar el nombre del cliente de lo pedido).
  var CLAVE = /(salmon|kani|camaron|jetro|desh|levo|bello|agro|emulsion|cong|papa|arroz|churrasco|bandeja|trutro|tutro|tuto\b|pechuga|pollo|ala\b|alas\b|alita|queso|palta|nori|panko|tempura|salsa|aceite|cebollin|pulpo|atun|reineta|merluza|filete|hamburguesa|nugget|vienesa|longaniza|chorizo|costilla|lomo|posta|carne|cerdo|pavo)/;

  // Orden del resumen: Desh primero, luego salmón, tutro, camarones y después todo lo demás.
  var ORDEN = ['Desh', 'Desh Levo', 'Desh congelado', 'Desh congelado Agro', 'Desh Bello', 'Desh emulsionada',
               'Salmón con', 'Tutro', 'Tutro congelado', 'Camarón', 'Camarón Jetro',
               'Kanikama', 'Papa 7', 'Papa 12', 'Papa Gajo', 'Papa sin especificar',
               'Arroz', 'Churrasco', 'Bandejas'];

  function norm(t) { return String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function clave(t) { return norm(t).replace(/[.,;:!¡?¿'"()\-–]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function capital(t) { t = t.trim(); return t.charAt(0).toUpperCase() + t.slice(1); }
  function num(x) { var r = Math.round(x * 100) / 100; return String(r).replace('.', ','); }
  function contiene(lista, n) { return lista.some(function (c) { return new RegExp('\\b' + c + '\\b').test(n); }); }

  var EXCLUYE = /\u{1F44D}|❌/u;
  function limpiarEmojis(t) { return t.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{1F1E6}-\u{1F1FF}️‍]/gu, ' ').replace(/\s+/g, ' ').trim(); }

  function limpiarLinea(l) {
    // Prefijo de WhatsApp: "[15/12, 3:26 p.m.] Byron: " o "15/12/26 15:26 - Byron: " (con o sin año, a. m./p. m.)
    l = l.replace(/^[\s  ]*\[?\d{1,2}\/\d{1,2}(?:\/\d{2,4})?,?[\s  ]+\d{1,2}:\d{2}(?::\d{2})?(?:[\s  ]*[ap]\.?[\s  ]*m\.?)?\]?[\s  ]*(?:-[\s  ]*)?(?:[^:\[\]]{1,40}:[\s  ]*)?/i, '');
    l = l.replace(/^\s*[-•*·>]+\s*/, '').replace(/\*/g, '');
    return l.trim();
  }

  // Cantidad y unidad. Devuelve {valor, unidad: 'kg'|'cajas'|'unid'|null}
  var RE_CANT = /(?:x\s*)?(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|k|cjs?|cajas?|unidades?|unid|un|u)?(?![a-z0-9])/;
  function leerCantidad(n) {
    var m = n.match(RE_CANT);
    if (!m) return null;
    var u = m[2] || '', unidad = null;
    if (/^k/.test(u)) unidad = 'kg';
    else if (/^c/.test(u)) unidad = 'cajas';
    else if (/^u/.test(u)) unidad = 'unid';
    // Unidad escrita antes del número o junto al producto ("churrasco cj 2", "salmon kg 3")
    if (!unidad && /\b(cjs?|cajas?)\b/.test(n)) unidad = 'cajas';
    else if (!unidad && /\b(kgs?|kilos?)\b/.test(n)) unidad = 'kg';
    return { valor: parseFloat(m[1].replace(',', '.')), unidad: unidad };
  }

  // Clasifica el producto de un trozo de texto normalizado.
  function clasificar(n, cliente, supuestos) {
    var c = norm(cliente || '');
    var resto = n;

    if (/\bsalmon/.test(n)) return { nombre: 'Salmón con', tipo: 'salmon', resto: n };
    if (/\bkani/.test(n)) return { nombre: 'Kanikama', tipo: 'kanikama', resto: n };
    if (/\bcamaron/.test(n) || /\bjetro\b/.test(n)) {
      var esTino = /\b(teatinos|tino)\b/.test(c);
      var jetro = !esTino && (/\bjetro\b/.test(n) || (!/\bnormal\b/.test(n) && contiene(CLIENTES_JETRO, c)));
      if (jetro && !/\bjetro\b/.test(n)) supuestos.push('Camarón de ' + cliente + ' sin detalle → Jetro (cliente Jetro)');
      return { nombre: jetro ? 'Camarón Jetro' : 'Camarón', tipo: 'camaron', resto: n };
    }
    if (/\blevo/.test(n)) return { nombre: 'Desh Levo', tipo: 'desh', resto: n }; // Levo también es desh
    if (/\bbello\b/.test(n)) return { nombre: 'Desh Bello', tipo: 'bello', resto: n };
    if (/\bagro|\bamarill/.test(n) && (/desh|\bcong|agro/.test(n))) return { nombre: 'Desh congelado Agro', tipo: 'desh', resto: n };
    if (/\bemulsion/.test(n)) return { nombre: 'Desh emulsionada', tipo: 'desh', resto: n };
    // "2 trutro cong" es trutro congelado, no desh congelado (corrección 29-12-2026)
    if (/\b(trutro|tutro|tuto)s?\b/.test(n)) return { nombre: /\bcong(el|\b)/.test(n) ? 'Tutro congelado' : 'Tutro', tipo: 'tutro', resto: n };
    // "cong" solo indica desh congelado si la línea no nombra otro producto (papa cong, pollo cong, etc. siguen siendo su producto)
    var otroProd = /\b(papas?|arroz|churrasco|bandejas?|pechuga|pollo|alas?|alitas?|queso|palta|nori|panko|tempura|salsa|aceite|cebollin|pulpo|atun|reineta|merluza|filete|hamburguesas?|nuggets?|vienesas?|longaniza|chorizo|costillas?|lomo|posta|carne|cerdo|pavo)\b/.test(n);
    if (/\bcong(el|\b)/.test(n) && (/\bdesh/.test(n) || !otroProd)) {
      var fecha = n.match(/\b(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.]\d{2,4})?\b/);
      var color = COLORES.filter(function (k) { return new RegExp('\\b' + k + '\\b').test(n); })[0];
      if (fecha) { resto = n.replace(fecha[0], ' '); return { nombre: 'Desh congelado ' + fecha[1] + '/' + fecha[2], tipo: 'desh', resto: resto }; }
      if (color) return { nombre: 'Desh congelado ' + color, tipo: 'desh', resto: n };
      return { nombre: 'Desh congelado', tipo: 'desh', resto: n };
    }
    if (/\bdesh/.test(n)) return { nombre: 'Desh', tipo: 'desh', resto: n };
    if (/\bpapa/.test(n)) {
      if (/\bgajo/.test(n)) return { nombre: 'Papa Gajo', tipo: 'papa', resto: n };
      var t = n.match(/\bpapas?\s*(7|12)\s*(?:mm)?(?![0-9.,])/);
      var otros = (n.match(/\d+(?:[.,]\d+)?/g) || []).length;
      if (t && otros >= 2) return { nombre: 'Papa ' + t[1], tipo: 'papa', resto: n.replace(t[0], 'papa ') };
      if (t && otros === 1) supuestos.push('"' + n.trim() + '" (' + cliente + '): el ' + t[1] + ' se tomó como cantidad, no como tipo de papa');
      if (contiene(CLIENTES_PAPA7, c)) { supuestos.push('Papa de ' + cliente + ' → Papa 7'); return { nombre: 'Papa 7', tipo: 'papa', resto: n }; }
      if (contiene(CLIENTES_PAPA12, c)) { supuestos.push('Papa de ' + cliente + ' → Papa 12'); return { nombre: 'Papa 12', tipo: 'papa', resto: n }; }
      return { nombre: 'Papa sin especificar', tipo: 'papa', resto: n };
    }
    if (/\barroz/.test(n)) return { nombre: 'Arroz', tipo: 'kg', resto: n };
    if (/\bchurrasco/.test(n)) return { nombre: 'Churrasco', tipo: 'general', resto: n };
    if (/\bbandeja/.test(n)) return { nombre: 'Bandejas', tipo: 'bandeja', resto: n };
    if (/\b(trutro|tutro|tuto)s?\b/.test(n)) return { nombre: 'Tutro', tipo: 'tutro', resto: n };

    // Otros productos: su propia categoría con el nombre tal cual.
    var nombre = n.replace(/(?:x\s*)?\d+(?:[.,]\d+)?\s*(kgs?|kilos?|k|cjs?|cajas?|unidades?|unid|un|u)?(?![a-z0-9])/g, ' ')
                  .replace(/\b(de|del|la|el|los|las)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (!nombre) return null;
    return { nombre: capital(nombre), tipo: 'general', resto: n, otro: true };
  }

  // Convierte un ítem a cantidades {kg, cajas, unid} según su tipo.
  function medir(cl, n, cliente, supuestos) {
    var q = leerCantidad(cl.resto);
    if (cl.tipo === 'desh' || cl.tipo === 'kg' || cl.tipo === 'salmon') {
      var vp = variosPesos(cl.resto);
      if (vp) { q = vp; supuestos.push('"' + n.trim() + '" (' + cliente + '): ' + vp.n + ' pesos sumados = ' + num(vp.valor) + ' kg'); }
    }
    var r = { kg: 0, cajas: 0, unid: 0 }, det = null;
    if (!q) { q = { valor: 1, unidad: null }; supuestos.push('"' + n.trim() + '" (' + cliente + ') sin cantidad → se contó 1'); }
    var v = q.valor, u = q.unidad;
    switch (cl.tipo) {
      case 'kg':
        if (u === 'cajas') r.cajas = v; else if (u === 'unid') r.unid = v; else r.kg = v;
        break;
      case 'salmon':
        // Salmón (23-12-2026): "k/kg" = kilos, "un" = unidades. Sin unidad: con decimales o de 10 hacia arriba = kilos;
        // un número entero menor a 10 ("1 salmon lovers", "2 salmon bonsai se") = unidades.
        if (u === 'kg') r.kg = v;
        else if (u === 'unid') r.unid = v;
        else if (u === 'cajas') r.cajas = v;
        else if (v % 1 === 0 && v < 10) r.unid = v;
        else r.kg = v;
        break;
      case 'desh':
        // con decimales ("Desh 21.73") es peso en kg; pero media caja o un cuarto ("2.5 desh", "1/2 desh", menos de 10) son cajas
        var frac = Math.round((v % 1) * 100) / 100, mediaCaja = v < 10 && (frac === 0.5 || frac === 0.25 || frac === 0.75);
        if (u === 'kg' || (!u && v % 1 !== 0 && !mediaCaja)) r.kg = v;
        else r.cajas = v; // "1 desh" = 1 caja de pollo
        break;
      case 'kanikama':
        if (u === 'kg') { r.unid = v * 2; det = num(v) + ' kg'; }
        else if (u === 'cajas') r.cajas = v; // "1 cj kanikama" = 1 caja (no se convierte a unidades)
        else r.unid = v;
        break;
      case 'camaron':
        if (u === 'cajas') r.unid = v * 10; else r.unid = v;
        break;
      case 'bello':
        if (u === 'kg') r.kg = v; else { r.kg = v * 12; det = num(v) + ' Bello'; }
        break;
      case 'papa':
        if (u === 'cajas') r.cajas = v; else if (u === 'kg') r.kg = v; else r.unid = v;
        break;
      case 'bandeja':
        if (u === 'kg') r.kg = v;
        else if (u === 'unid') r.unid = v;
        else { r.kg = v * 10.2; det = num(v) + ' cj'; if (!u) supuestos.push('Bandejas "' + n.trim() + '" (' + cliente + ') sin unidad → cajas (1 cj = 10,20 kg)'); }
        break;
      case 'tutro':
        r.cajas = v;
        if (u === 'kg') supuestos.push('Tutro "' + n.trim() + '" (' + cliente + ') venía en kg → se contó como cajas');
        break;
      default:
        if (u === 'kg') r.kg = v; else if (u === 'cajas') r.cajas = v; else r.unid = v;
    }
    return { cant: r, det: det };
  }

  function textoCant(c, esCamaron) {
    if (esCamaron) {
      var cajas = Math.floor(c.unid / 10), sueltas = Math.round((c.unid - cajas * 10) * 100) / 100, p = [];
      if (cajas) p.push(cajas + (cajas === 1 ? ' caja' : ' cajas'));
      if (sueltas || !cajas) p.push(num(sueltas) + ' unid.');
      return p.join(' + ');
    }
    var o = [];
    if (c.kg) o.push(num(c.kg) + ' kg');
    if (c.cajas) o.push(num(c.cajas) + (c.cajas === 1 ? ' caja' : ' cajas'));
    if (c.unid) o.push(num(c.unid) + ' unid.');
    return o.join(' + ') || '0';
  }


  // Separa "desh cong wester" en producto "desh cong" y cliente "wester".
  var MODIF = ['con', 'sin', 'piel', 'cong', 'congel', 'congelado', 'congelada', 'congelados', 'agro', 'agrosuper', 'amarilla', 'amarillo',
               'bello', 'emulsionada', 'emulsionado', 'emulsion', 'normal', 'jetro', 'gajo', '7', '12', 'mm', 'desh', 'deshuesada', 'deshuesado',
               'pechuga', 'fresca', 'fresco', 'de', 'del', 'caja', 'cajas', 'cj',
               'ahumado', 'ahumada', 'trozado', 'trozada', 'pelado', 'pelados', 'desvenado', 'desvenados', 'cocido', 'cocidos', 'crudo', 'crudos',
               'crema', 'laminado', 'laminada', 'porcion', 'porciones', 'porcionado', 'filete', 'filetes', 'grande', 'grandes', 'chico', 'chica',
               'mediano', 'mediana', 'kg', 'kilo', 'kilos', 'unidad', 'unidades', 'un'].concat(COLORES);
  var DIRS = {};   // direcciones que vienen escritas en la lista de pedidos, por cliente
  // La palabra debe EMPEZAR con el producto: "almagro" no es "agro", "salmones" sí es salmón (corrección 30-12-2026)
  var CLAVE_INI = new RegExp('^' + CLAVE.source);
  function tieneClave(t) { return norm(t).split(/[^a-z0-9ñ]+/).some(function (w) { return w && CLAVE_INI.test(w); }); }
  function separarProductoCliente(t) {
    var pal = t.split(' '), i0 = -1;
    for (var i = 0; i < pal.length; i++) if (CLAVE_INI.test(norm(pal[i]))) { i0 = i; break; }
    if (i0 < 0) return { producto: t, cliente: '' };
    var j = i0 + 1;
    while (j < pal.length && (MODIF.indexOf(norm(pal[j])) >= 0 || CLAVE_INI.test(norm(pal[j])) || /^\d{1,2}[\/\-]\d{1,2}$/.test(pal[j]))) j++;
    // Una cantidad pegada al final del producto ("desh 21.63 21.46 bonsai") va con el producto
    while (j < pal.length && /^\d+(?:[.,]\d+)?(?:kgs?|k)?$/i.test(pal[j])) j++;
    var cli = pal.slice(0, i0).concat(pal.slice(j)).join(' ').trim();
    // Dirección escrita junto al cliente ("Karen. Arauco 5049", "Karen, Av. Arauco 5049"): el cliente es Karen y se guarda la dirección
    var md = cli.match(/^(.+?)\s*[.,;]\s+(.*\d.*)$/);
    if (md && !/\d/.test(md[1])) { cli = md[1].trim(); DIRS[clave(cli)] = md[2].trim(); }
    return { producto: pal.slice(i0, j).join(' '), cliente: cli };
  }

  // Renglones que no son clientes ni pedidos: saludos, avisos, pagos, notas de entrega, mensajes de sistema.
  var NOTA = /^(?:(?:hola|buen dia|buenos dias|buenas tardes|buenas noches|buenas|gracias|muchas gracias|ok|okey|oka|listo|lista|vale|dale|si|no|saludos|porfa|por favor|favor|dejar|deja|dejen|entregar|entrega|entregado|entregada|pasar|pasa|llamar|llama|avisar|avisa|pagad[oa]|pago|pague|nota|obs|despues|antes|hasta|manana|hoy|tarde|temprano|urgente|ojo|importante|mensaje eliminado|se elimino|este mensaje|ubicacion|direccion|horario|pedido|pedidos|chao|bendiciones)\b|confirm|recib|transfer|deposit|abon|multimedia omitid|imagen omitid|audio omitid|video omitid|sticker omitid|documento omitid|gif omitid|los mensajes y las llamadas|cifrad|se edito)/;
  function esNota(n) {
    n = n.replace(/[¡!¿?.,;:()"'<>]/g, ' ').replace(/\s+/g, ' ').trim();
    return NOTA.test(n) || n.split(' ').length > 6;
  }
  var CORRIGE = /\b(son|eran|corrijo|corregir|correccion|corrige|cambio|cambiar|cambia|perdon|mejor|en vez de|en lugar de|reemplaza|reemplazar)\b/;

  // Varios pesos seguidos ("desh 21.63 21.46"): son kilos que se suman.
  function variosPesos(t) {
    var m = norm(t).match(/\d+[.,]\d+/g);
    var todos = norm(t).match(/\d+(?:[.,]\d+)?/g) || [];
    if (!m || m.length < 2 || m.length !== todos.length) return null;
    var tot = 0; m.forEach(function (x) { tot += Math.round(parseFloat(x.replace(',', '.')) * 1000); });
    return { valor: tot / 1000, unidad: 'kg', n: m.length };
  }

  function esSoloCantidad(t) {
    return !/[a-z]/.test(norm(t).replace(/\b(kgs?|kilos?|k|cjs?|cajas?|unidades?|unid|un|u|de|x)\b/g, ''));
  }
  function separarItems(t) {
    return t.split(/\s*[;+]\s*|\s*(?:(?<!\d),|,(?!\d))\s*|\s+y\s+/).filter(function (s) { return s.trim(); });
  }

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
  function sumar(entrada, opciones) {
    DIRS = {};
    var lineas = fracciones(String(entrada)).split(/\r?\n/);
    var clientes = [], porCliente = {}, actual = null;
    var descontados = [], noReconocidas = [], encabezado = [], supuestos = [];
    var conteo = { leidas: 0, nombres: 0, sumadas: 0, descontadas: 0, encabezado: 0, sinReconocer: 0, notas: 0, duplicadas: 0 };
    var notas = [], revisar = [], vistasConHora = {}, vistasSinHora = {};
    var traza = [];   // qué leyó la app en cada línea (lo usa la Revisión interna)
    var CORR = (opciones && opciones.correcciones) || {};
    // ⭐ Zona marcada: si la lista trae clientes con estrella, solo se suman esos clientes (ej. reparto de Coquimbo antes que La Serena).
    var ESTRELLA = /[\u2B50\u2605\u{1F31F}]/u, modoEstrella = !(opciones && opciones.ignorarEstrella) && ESTRELLA.test(String(entrada)), lineaEstrella = false;

    function cliente(nombre, excluido) {
      nombre = limpiarEmojis(nombre).replace(/^[\s.,;:!¡?¿\-–]+|[\s.,;:!¡?¿\-–]+$/g, '').trim();
      var sinAM = nombre.replace(/\bAM\b/g, '');
      if (sinAM === sinAM.toLowerCase()) nombre = nombre.replace(/(^|\s)(\S)/g, function (m, a, b) { return a + b.toUpperCase(); });
      nombre = nombre.replace(/\bam\b/gi, 'AM');
      var k = clave(nombre);
      if (!porCliente[k]) { porCliente[k] = { nombre: nombre, items: [], descontados: 0 }; clientes.push(k); }
      porCliente[k].excluidoBloque = excluido || false;
      if (lineaEstrella) porCliente[k].estrella = true;
      return k;
    }

    function agregar(k, trozo, excluido, lineaOriginal) {
      var n = norm(trozo);
      var c = porCliente[k];
      if (lineaEstrella) c.estrella = true;
      var mot = excluido || c.excluidoBloque;
      if (mot) {
        descontados.push({ cliente: c.nombre, texto: lineaOriginal.trim(), motivo: mot === 'x' ? 'x' : 'ok' });
        traza.push({ linea: lineaOriginal.trim(), cliente: c.nombre, descontada: true });
        c.descontados++;
        return 'descontada';
      }
      var cl = clasificar(n, c.nombre, supuestos);
      if (!cl) { noReconocidas.push(c.nombre + ': ' + trozo.trim()); return 'nada'; }
      var m = medir(cl, n, c.nombre, supuestos);
      if (agregar.corrige) {
        var antes = c.items.filter(function (it) { return it.producto === cl.nombre; }).length;
        if (antes) {
          c.items = c.items.filter(function (it) { return it.producto !== cl.nombre; });
          supuestos.push('Corrección de ' + c.nombre + ': "' + lineaOriginal.trim() + '" reemplaza lo pedido antes de ' + cl.nombre);
        }
      }
      c.items.push({ producto: cl.nombre, cant: m.cant, det: m.det, otro: cl.otro, camaron: cl.tipo === 'camaron' });
      traza.push({ linea: lineaOriginal.trim(), cliente: c.nombre, producto: cl.nombre, cant: m.cant });
      return 'sumada';
    }

    lineas.forEach(function (bruta) {
      lineaEstrella = ESTRELLA.test(String(bruta));
      var l0 = limpiarLinea(bruta);
      if (!l0) return;
      var excl = /❌/.test(l0) ? 'x' : (/\u{1F44D}/u.test(l0) ? 'ok' : false);
      var l = limpiarEmojis(l0);
      if (!l) return;
      conteo.leidas++;
      var n = norm(l);
      agregar.corrige = false;
      // Corrección guardada por el usuario en "Revisión y mejora": esa línea se lee como él la dejó
      var co = CORR[clave(l)];
      if (co) {
        if (co.ignorar) { notas.push(l); conteo.notas++; traza.push({ linea: l0.trim(), corregida: true, ignorada: true }); return; }
        var kc0 = cliente(co.cliente, false), cc = porCliente[kc0];
        if (excl || cc.excluidoBloque) { descontados.push({ cliente: cc.nombre, texto: l0.trim(), motivo: excl === 'x' ? 'x' : 'ok' }); cc.descontados++; conteo.descontadas++; traza.push({ linea: l0.trim(), cliente: cc.nombre, descontada: true, corregida: true }); return; }
        var cn = { kg: +co.cant.kg || 0, cajas: +co.cant.cajas || 0, unid: +co.cant.unid || 0 };
        cc.items.push({ producto: co.producto, cant: cn, det: null, otro: ORDEN.indexOf(co.producto) < 0, camaron: /^camar/i.test(co.producto) });
        traza.push({ linea: l0.trim(), cliente: cc.nombre, producto: co.producto, cant: cn, corregida: true });
        supuestos.push('Corrección guardada: "' + l0.trim() + '" → ' + cc.nombre + ' · ' + co.producto);
        conteo.sumadas++; actual = kc0; return;
      }

      // Mensaje pegado dos veces (misma hora y mismo texto): se cuenta una sola vez.
      var conHora = l0 !== String(bruta).trim().replace(/\*/g, '') && /\d{1,2}:\d{2}/.test(bruta);
      var huella = String(bruta).replace(/\s+/g, ' ').trim();
      if (conHora) {
        if (vistasConHora[huella]) { conteo.duplicadas++; supuestos.push('Mensaje repetido (misma hora y mismo texto), se contó una vez: "' + l + '"'); return; }
        vistasConHora[huella] = true;
      } else if (/\d/.test(n) && tieneClave(n)) {
        var h2 = (actual === null ? "" : actual) + "|" + clave(l);   // mismo texto bajo otro cliente no es duplicado
        if (vistasSinHora[h2]) revisar.push('"' + l + '" aparece repetida: se sumó dos veces. Si es un duplicado, bórrala.');
        vistasSinHora[h2] = true;
      }

      // Notas, saludos, pagos y mensajes del sistema: no son clientes ni productos.
      if (!/\d/.test(n) && !tieneClave(n) && !EXCLUYE.test(l0) && esNota(n) && !/^[^:]{1,40}:\s*\S/.test(l)) { notas.push(l); conteo.notas++; return; }

      // Corrección ("son 3 desh no 2", "perdón, mejor 2 salmón"): reemplaza lo pedido antes de ese producto.
      if (CORRIGE.test(n) && /\d/.test(n) && tieneClave(n)) {
        agregar.corrige = true;
        l = l.replace(/\b(no|y no|en vez de|en lugar de)\s+\d+(?:[.,]\d+)?\s*(kgs?|kilos?|k|cjs?|cajas?|unidades?|unid|un)?\b.*$/i, '')
             .replace(/\b(son|eran|corrijo|corregir|correccion|corrige|cambio|cambiar|cambia|perdon|perdón|mejor|reemplaza|reemplazar|a)\b[:,]?/gi, ' ')
             .replace(/\s+/g, ' ').trim();
        n = norm(l);
      }

      // Varios productos con cantidad en una sola línea: "2 desh y 1 salmon bonsai", "3 desh, 2 salmon crunchy flo"
      var partes = l.split(/\s*(?:,|\+|;|\by\b)\s*(?=\d)/i);
      if (partes.length > 1 && /^\d/.test(partes[0]) && partes.every(function (x) { return /^\d/.test(x) && tieneClave(norm(x)); })) {
        var ult = partes[partes.length - 1].match(/^(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|k|cjs?|cajas?|unidades?|unid|un)?\.?\s+(.+)$/i);
        var sepU = ult ? separarProductoCliente(ult[3]) : { cliente: '' };
        var kM = sepU.cliente ? cliente(sepU.cliente, false) : actual;
        if (kM === null) { noReconocidas.push(l + ' (sin cliente)'); conteo.sinReconocer++; return; }
        var resM = [];
        partes.forEach(function (x, i) {
          var mx = x.match(/^(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|k|cjs?|cajas?|unidades?|unid|un)?\.?\s+(.+)$/i);
          if (!mx) return;
          var prod = i === partes.length - 1 ? sepU.producto : separarProductoCliente(mx[3]).producto;
          resM.push(agregar(kM, prod + ' ' + mx[1] + (mx[2] || ''), excl, l0));
        });
        if (resM.indexOf('sumada') >= 0) conteo.sumadas++; else if (resM.indexOf('descontada') >= 0) conteo.descontadas++; else conteo.sinReconocer++;
        return;
      }

      // Formato "producto cantidad cliente": "desh 2 bonsai", "salmon 3 kg crunchy flo"
      var pc = l.match(/^([a-záéíóúñ][^\d]*?)\s+(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|k|cjs?|cajas?|unidades?|unid|un)?\.?\s+([a-záéíóúñ].*)$/i);
      if (pc && tieneClave(norm(pc[1].split(' ')[0])) && !/\d/.test(pc[4]) &&
          pc[4].split(' ').some(function (w) { return MODIF.indexOf(norm(w)) < 0 && !CLAVE_INI.test(norm(w)); })) {
        var kp = actual = cliente(pc[4], false);
        var rp = agregar(kp, pc[1] + ' ' + pc[2] + (pc[3] || ''), excl, l0);
        if (rp === 'sumada') conteo.sumadas++; else if (rp === 'descontada') conteo.descontadas++; else conteo.sinReconocer++;
        return;
      }

      // Encabezado de precios: solo referencia, no se suma.
      if (/\$|\biva\b|\bprecios?\b|\bvalor(es)?\b/.test(n) ||
          (!/\(\s*\d/.test(n) && (/^(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/.test(n) || (/\b\d{1,3}\.\d{3}\b/.test(n) && !tieneClave(n) && !/\d\s*(kgs?|kilos?|k)\b/.test(n))))) { encabezado.push(l); conteo.encabezado++; actual = null; return; }

      var resultadoLinea = [];

      // Formato de las listas: "250k desh cong wester" / "10 cj bandejas maki" / "2 levo bonsai se"
      // = cantidad (+ unidad), producto y al final el cliente.
      var fq = l.match(/^(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|k|cjs?|cajas?|unidades?|unid|un)?\.?\s+(.+)$/i);
      if (fq) {
        var resto = fq[3].replace(/^(de|del)\s+/i, '');
        var sep2;
        if (CLAVE_INI.test(norm(resto.split(' ')[0]))) sep2 = separarProductoCliente(resto);
        else {
          var pal2 = resto.split(' ');
          sep2 = { producto: pal2[0], cliente: pal2.slice(1).join(' ') };
        }
        var kq = sep2.cliente ? cliente(sep2.cliente, false) : actual;
        if (kq === null) { noReconocidas.push(l + ' (sin cliente)'); conteo.sinReconocer++; return; }
        var r2 = agregar(kq, sep2.producto + ' ' + fq[1] + (fq[2] || ''), excl, l0);
        if (r2 === 'sumada') conteo.sumadas++; else if (r2 === 'descontada') conteo.descontadas++; else conteo.sinReconocer++;
        return;
      }

      // Formato "(250k) desh cong wester": cantidad entre paréntesis, luego producto y cliente.
      var par = l.match(/\(\s*(\d+(?:[.,]\d+)?\s*[a-zA-Z.]*)\s*\)/);
      if (par && tieneClave(n)) {
        var sinPar = (l.slice(0, par.index) + ' ' + l.slice(par.index + par[0].length)).replace(/\s+/g, ' ').trim();
        var sep = separarProductoCliente(sinPar);
        var kc = sep.cliente ? cliente(sep.cliente, false) : actual;
        if (kc === null) { noReconocidas.push(l + ' (sin cliente)'); conteo.sinReconocer++; return; }
        if (sep.cliente) actual = kc;
        var r1 = agregar(kc, sep.producto + ' ' + par[1], excl, l0);
        if (r1 === 'sumada') conteo.sumadas++; else if (r1 === 'descontada') conteo.descontadas++; else conteo.sinReconocer++;
        return;
      }

      var dp = l.match(/^([^:]{1,40}):\s*(.+)$/);
      if (dp && !norm(dp[1]).split(' ').some(function (w) { return CLAVE_INI.test(w); }) && tieneClave(norm(dp[2]))) {
        var k1 = actual = cliente(dp[1], false);
        separarItems(dp[2]).forEach(function (t) { resultadoLinea.push(agregar(k1, t, excl, l0)); });
      } else if (!tieneClave(n) && !/^\d/.test(n) && !/\d\s*(kgs?|kilos?|cjs?|cajas?|unid|un)\b/.test(n)) {
        actual = cliente(l, excl); conteo.nombres++; return;
      } else {
        var pos = n.search(CLAVE);
        var prefijo = pos > 0 ? l.slice(0, pos) : '';
        var item = pos > 0 ? l.slice(pos) : l;
        if (prefijo.trim() && !esSoloCantidad(prefijo)) {
          // Si el producto no trae cantidad, la cantidad del final del prefijo es del producto.
          if (!/\d/.test(item)) {
            var mc = prefijo.match(/((?:x\s*)?\d+(?:[.,]\d+)?\s*(?:kgs?|kilos?|cjs?|cajas?|unidades?|unid|un)?\s*)$/i);
            if (mc) { item = mc[1] + ' ' + item; prefijo = prefijo.slice(0, prefijo.length - mc[1].length); }
          }
          actual = cliente(prefijo, false);
        } else if (prefijo.trim()) {
          item = l; // "2 cj papa": la cantidad va con el producto
        }
        if (actual === null) { noReconocidas.push(l + ' (sin cliente)'); conteo.sinReconocer++; return; }
        var ka = actual;
        separarItems(item).forEach(function (t) { resultadoLinea.push(agregar(ka, t, excl, l0)); });
      }
      if (resultadoLinea.indexOf('sumada') >= 0) conteo.sumadas++;
      else if (resultadoLinea.indexOf('descontada') >= 0) conteo.descontadas++;
      else conteo.sinReconocer++;
    });

    // Cliente "fantasma": si un nombre termina con otro cliente de la lista ("Cola Crunchy Flo" y "Crunchy Flo"),
    // las palabras de más eran parte del producto ("3 coca cola crunchy flo"). Se junta con el cliente real.
    clientes.slice().forEach(function (k) {
      var real = clientes.filter(function (j) { return j !== k && k.length > j.length && k.slice(-(j.length + 1)) === ' ' + j; })
                         .sort(function (a, b) { return b.length - a.length; })[0];
      if (!real) return;
      var extra = porCliente[k].nombre.slice(0, porCliente[k].nombre.length - porCliente[real].nombre.length).trim();
      if (/\d/.test(extra) || extra.split(' ').length > 3) return;
      porCliente[k].items.forEach(function (it) {
        if (it.otro) it.producto = capital(it.producto + ' ' + extra.toLowerCase());
        porCliente[real].items.push(it);
      });
      porCliente[real].descontados += porCliente[k].descontados;
      if (porCliente[k].estrella) porCliente[real].estrella = true;
      descontados.forEach(function (d) { if (d.cliente === porCliente[k].nombre) d.cliente = porCliente[real].nombre; });
      revisar.push('"' + porCliente[k].nombre + '" se juntó con ' + porCliente[real].nombre + ' (se tomó "' + extra + '" como parte del producto). Si son clientes distintos, avísame.');
      clientes.splice(clientes.indexOf(k), 1);
    });

    // ⭐ Solo los clientes marcados con estrella; el resto queda fuera de esta carga (se lista aparte).
    var otraZona = [];
    if (modoEstrella) {
      clientes = clientes.filter(function (k) {
        var c = porCliente[k];
        if (c.estrella) return true;
        if (c.items.length || c.descontados) otraZona.push(c.nombre);
        return false;
      });
    }

    // Totales por producto (vía 1: por aportes de cada cliente)
    var productos = {}, sumados = [], recibidos = [], totalmenteDescontados = [], sinPedido = [];
    var U = ['kg', 'cajas', 'unid'];
    clientes.forEach(function (k) {
      var c = porCliente[k];
      if (!c.items.length && !c.descontados) { sinPedido.push(c.nombre); return; }
      recibidos.push(c.nombre);
      if (!c.items.length) { totalmenteDescontados.push(c.nombre); return; }
      sumados.push(c.nombre);
      c.items.forEach(function (it) {
        var p = productos[it.producto] || (productos[it.producto] = { nombre: it.producto, camaron: it.camaron, otro: it.otro, cant: { kg: 0, cajas: 0, unid: 0 }, aportes: [], idx: {} });
        U.forEach(function (u) { p.cant[u] += it.cant[u]; });
        var a = p.idx[k];
        if (!a) { a = p.idx[k] = { cliente: c.nombre, cant: { kg: 0, cajas: 0, unid: 0 }, det: [] }; p.aportes.push(a); }
        U.forEach(function (u) { a.cant[u] += it.cant[u]; });
        if (it.det) a.det.push(it.det);
      });
    });

    // Doble auditoría: (1) recalcular cada total desde los ítems y desde las filas por cliente; (2) cuadrar líneas.
    var aud1 = true;
    Object.keys(productos).forEach(function (pn) {
      var t = { kg: 0, cajas: 0, unid: 0 }, s = { kg: 0, cajas: 0, unid: 0 };
      sumados.forEach(function (nom) {
        porCliente[clave(nom)].items.forEach(function (it) { if (it.producto === pn) U.forEach(function (u) { t[u] += it.cant[u]; }); });
      });
      productos[pn].aportes.forEach(function (a) { U.forEach(function (u) { s[u] += a.cant[u]; }); });
      U.forEach(function (u) {
        if (Math.abs(t[u] - productos[pn].cant[u]) > 1e-9 || Math.abs(s[u] - productos[pn].cant[u]) > 1e-9) aud1 = false;
      });
    });
    var cuadra = conteo.nombres + conteo.sumadas + conteo.descontadas + conteo.encabezado + conteo.sinReconocer + conteo.notas + conteo.duplicadas === conteo.leidas;

    function pos(nombre) {
      var i = ORDEN.indexOf(nombre);
      if (i < 0 && nombre.indexOf('Desh congelado ') === 0) i = ORDEN.indexOf('Desh congelado Agro') + 0.5;
      return i < 0 ? 100 : i;
    }
    var lista = Object.keys(productos).map(function (k) { return productos[k]; })
      .sort(function (a, b) { return pos(a.nombre) - pos(b.nombre) || a.nombre.localeCompare(b.nombre); });

    var vistos = {};
    supuestos = supuestos.filter(function (s) { if (vistos[s]) return false; vistos[s] = true; return true; });

    return {
      productos: lista, sumados: sumados, recibidos: recibidos, totalmenteDescontados: totalmenteDescontados,
      estrella: modoEstrella, otraZona: otraZona,
      descontados: descontados, encabezado: encabezado, noReconocidas: noReconocidas, sinPedido: sinPedido,
      supuestos: supuestos, conteo: conteo, auditoria: { totales: aud1, lineas: cuadra }, notas: notas, revisar: revisar,
      traza: traza, clave: clave,
      direcciones: (function () { var d = {}; recibidos.forEach(function (c) { if (DIRS[clave(c)]) d[c] = DIRS[clave(c)]; }); return d; })()
    };
  }

  function detalleResumen(p) {
    if (p.nombre === 'Kanikama') return p.aportes.map(function (a) {
      var kg = kgPedidos(a);
      if (kg && Math.abs(a.cant.unid - kg * 2) < 1e-9) return a.cliente + ' (' + num(kg) + ' kg)'; // pedido en kilos: solo cliente y kilos
      return a.cliente + ' ' + kaniTexto(a.cant, true) + (a.det.length ? ' [' + a.det.join(' + ') + ']' : '');
    }).join(' + ');
    if (p.nombre === 'Salmón con') return p.aportes.map(function (a) { return a.cliente + ' ' + textoCant(a.cant); }).join(' + ');
    return '';
  }
  // Kilos que el cliente pidió en kg (kanikama "1k" = 2 unidades)
  function kgPedidos(a) {
    var t = 0;
    a.det.forEach(function (d) { var m = String(d).match(/^([\d.,]+) kg$/); if (m) t += parseFloat(m[1].replace(',', '.')); });
    return t;
  }

  // Kanikama: cajas y unidades por separado ("1 caja", "2 unidades", "1 caja + 2 unidades")
  function kaniTexto(c, corto) {
    var o = [];
    if (c.cajas) o.push(num(c.cajas) + (c.cajas === 1 ? ' caja' : ' cajas'));
    if (c.unid || !c.cajas) o.push(num(c.unid) + (corto ? ' unid.' : (c.unid === 1 ? ' unidad' : ' unidades')));
    return o.join(' + ');
  }
  // Kanikama: una línea por cliente, ej. { cliente: 'Oishi (1 kg)', cantidad: '2 unidades' }
  function lineasKanikama(p) {
    return p.aportes.map(function (a) {
      var kg = kgPedidos(a), u = a.cant.unid;
      return { cliente: a.cliente + (kg ? ' (' + num(kg) + ' kg)' : ''), cantidad: kaniTexto(a.cant) };
    });
  }

  function aporteTexto(p, a) {
    if (p.nombre === 'Kanikama') { var kg = kgPedidos(a); if (kg && !a.cant.cajas && Math.abs(a.cant.unid - kg * 2) < 1e-9) return num(kg) + ' kg'; }
    var base = p.nombre === 'Kanikama' ? kaniTexto(a.cant, true) : textoCant(a.cant, p.camaron);
    return base + (a.det.length ? ' [' + a.det.join(' + ') + ']' : '');
  }
  function totalTexto(p) {
    if (p.nombre === 'Kanikama') return kaniTexto(p.cant);
    return textoCant(p.cant, p.camaron);
  }
  function marcaAM(t) { return t.replace(/\bAM\b/gi, '*AM* 🚨'); }

  function comoTexto(r) {
    var o = ['🔴 RESULTADO FINAL VALIDADO 🔴', ''];
    if (r.estrella) o.push('⭐ *SOLO CLIENTES MARCADOS CON ⭐* (' + r.recibidos.length + ')', 'No incluidos: ' + (r.otraZona.length ? r.otraZona.map(marcaAM).join(', ') : 'ninguno'), '');
    o.push(
      'Clientes recibidos: ' + r.recibidos.length,
      'Aportan a la carga pendiente: ' + r.sumados.length,
      'Totalmente descontados: ' + r.totalmenteDescontados.length + (r.totalmenteDescontados.length ? ' (' + r.totalmenteDescontados.map(marcaAM).join(', ') + ')' : ''),
      '', '*RESUMEN TOTAL DE PRODUCTOS*');
    r.productos.forEach(function (p) {
      if (p.nombre === 'Kanikama') { o.push('• Kanikama: ' + totalTexto(p)); return; }
      var d = detalleResumen(p);
      o.push('• ' + p.nombre + ': ' + totalTexto(p) + (d ? ' (' + marcaAM(d) + ')' : ''));
    });
    o.push('', '*DETALLE POR PRODUCTO*');
    r.productos.forEach(function (p) {
      o.push('', '*' + p.nombre + ' — ' + totalTexto(p) + '*');
      p.aportes.forEach(function (a) { o.push('  ' + marcaAM(a.cliente) + ': ' + aporteTexto(p, a)); });
    });
    o.push('', '*PRODUCTOS DESCONTADOS 👍*');
    if (!r.descontados.length) o.push('  (ninguno)');
    r.descontados.forEach(function (d) { o.push('  ' + marcaAM(d.cliente) + ': ' + d.texto); });
    o.push('', '*CONTROL FINAL*');
    controlLineas(r).forEach(function (c) { o.push((c.ok ? '✅ ' : '⚠️ ') + c.texto); });
    if (r.supuestos.length) { o.push('', '*SUPUESTOS*'); r.supuestos.forEach(function (s) { o.push('  • ' + s); }); }
    o.push('', '*CLIENTES SUMADOS (' + r.sumados.length + ')*');
    r.sumados.forEach(function (c, i) { o.push((i + 1) + '. ' + marcaAM(c)); });
    return o.join('\n');
  }

  // Solo para WhatsApp: Resumen total de productos + Detalle por producto
  function textoWhatsApp(r) {
    var o = ['*RESUMEN TOTAL DE PRODUCTOS*'];
    r.productos.forEach(function (p) {
      if (p.nombre === 'Kanikama') { o.push('• Kanikama: ' + totalTexto(p)); return; }
      var d = detalleResumen(p);
      o.push('• ' + p.nombre + ': ' + totalTexto(p) + (d ? ' (' + marcaAM(d) + ')' : ''));
    });
    o.push('', '*DETALLE POR PRODUCTO*');
    r.productos.forEach(function (p) {
      o.push('', '*' + p.nombre + ' — ' + totalTexto(p) + '*');
      p.aportes.forEach(function (a) { o.push('  ' + marcaAM(a.cliente) + ': ' + aporteTexto(p, a)); });
    });
    return o.join('\n');
  }

  function controlLineas(r) {
    var c = r.conteo;
    return [
      { ok: r.auditoria.totales, texto: 'Auditoría 1: cada total coincide con la suma de sus clientes (calculado dos veces)' },
      { ok: r.auditoria.lineas, texto: 'Auditoría 2: ' + c.leidas + ' líneas leídas = ' + c.sumadas + ' sumadas + ' + c.descontadas + ' descontadas + ' + c.nombres + ' nombres de cliente + ' + c.encabezado + ' encabezado + ' + c.notas + ' notas/saludos + ' + c.duplicadas + ' mensajes repetidos + ' + c.sinReconocer + ' sin reconocer' },
      { ok: !r.noReconocidas.length, texto: r.noReconocidas.length ? r.noReconocidas.length + ' línea(s) sin reconocer: revisar abajo' : 'Todas las líneas con producto fueron reconocidas' }
    ];
  }

  function claveLinea(bruta) { return clave(limpiarEmojis(limpiarLinea(fracciones(String(bruta)))) || ''); }
  var api = { claveLinea: claveLinea, clave: clave, norm: norm, fracciones: fracciones, sumar: sumar, comoTexto: comoTexto, textoWhatsApp: textoWhatsApp, detalleResumen: detalleResumen, lineasKanikama: lineasKanikama, aporteTexto: aporteTexto,
              totalTexto: totalTexto, controlLineas: controlLineas, num: num };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.SumaPedidos = api;
})(this);
