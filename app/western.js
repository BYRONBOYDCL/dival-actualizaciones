// Lógica de la pestaña SUMA CAJAS WESTERN FOOD (reglas en el proyecto DIVAL: claude/suma-western-food-reglas.md).
(function (global) {
  'use strict';

  var UMBRAL_KG = 0.7; // diferencia con la mediana a partir de la cual una caja se avisa (~1 kg según la regla)

  // Convierte lo dictado o escrito en una lista de pesos (cada número = una caja, en orden).
  function leerPesos(texto) {
    var t = String(texto).toLowerCase()
      .replace(/(\d+)\s*(?:coma|punto)\s*(\d+)/g, '$1.$2')   // "10 coma 12" -> 10.12
      .replace(/(\d),(\d)/g, '$1.$2');                         // "10,12" -> 10.12
    var m = t.match(/\d+(?:\.\d+)?/g) || [];
    return m.map(function (x) { return x; });                  // se guardan como texto para sumar exacto
  }
  // Texto que no se pudo leer como número (ej. "diez coma doce" en palabras): se avisa para que no se pierda una caja.
  function sinLeer(texto) {
    var t = String(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\d+(?:[.,]\d+)?/g, ' ').replace(/\b(coma|punto|y|kg|kgs|kilos?|cajas?|caja|total)\b/g, ' ').replace(/[^a-z]+/g, ' ').trim();
    return t;
  }

  // Suma exacta en centésimas/milésimas usando enteros (sin errores de coma flotante).
  function sumaExacta(lista) {
    var dec = 0;
    lista.forEach(function (x) { var p = x.split('.')[1]; if (p && p.length > dec) dec = p.length; });
    var f = Math.pow(10, dec), total = 0;
    lista.forEach(function (x) {
      var partes = x.split('.'), ent = partes[0], fr = (partes[1] || '');
      while (fr.length < dec) fr += '0';
      total += parseInt(ent, 10) * f + (fr ? parseInt(fr, 10) : 0);
    });
    return { entero: total, factor: f, valor: total / f };
  }

  function mediana(v) {
    var s = v.slice().sort(function (a, b) { return a - b; });
    var n = s.length, h = Math.floor(n / 2);
    return n % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
  }

  // Busca el peso más probable si fue un error de tipeo (un solo dígito distinto), el más cercano a la mediana.
  function correccionProbable(x, med) {
    var mejor = null;
    for (var i = 0; i < x.length; i++) {
      if (x[i] === '.') continue;
      for (var d = 0; d <= 9; d++) {
        var c = x.slice(0, i) + d + x.slice(i + 1);
        if (c === x) continue;
        var v = parseFloat(c);
        if (Math.abs(v - med) < UMBRAL_KG && (!mejor || Math.abs(v - med) < Math.abs(parseFloat(mejor) - med))) mejor = c;
      }
    }
    return mejor;
  }

  function kg(v) {
    return (Math.round(v * 100) / 100).toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function calcular(texto) {
    var lista = leerPesos(texto), avisos = [];
    var resto = sinLeer(texto);
    if (resto) avisos.push('No se pudo leer como número: "' + resto + '". Si era una caja, escríbela con cifras (ej. 10,12).');
    // Coma perdida al dictar: "1012" es 10,12 kg (una caja Western pesa ~10 kg)
    lista = lista.map(function (x, i) {
      if (/^\d{3,4}$/.test(x) && +x >= 500 && +x <= 3000) {
        var y = (+x / 100).toFixed(2);
        avisos.push('Caja ' + (i + 1) + ': "' + x + '" venía sin coma; se tomó como ' + y.replace('.', ',') + ' kg.');
        return y;
      }
      return x;
    });
    var n = lista.length;
    if (!n) return { cajas: 0, lista: [], avisos: avisos };
    var suma = sumaExacta(lista);
    var nums = lista.map(parseFloat);
    var med = mediana(nums);
    var alertas = [];
    if (n >= 5) {
      lista.forEach(function (x, i) {
        var v = nums[i];
        if (Math.abs(v - med) >= UMBRAL_KG) {
          var corr = correccionProbable(x, med);
          var a = { caja: i + 1, peso: v, diferencia: v - med };
          if (corr) {
            var otra = lista.slice(); otra[i] = corr;
            a.sugerido = parseFloat(corr);
            a.totalCorregido = sumaExacta(otra).valor;
          }
          a.totalSinCaja = (suma.entero - Math.round(v * suma.factor)) / suma.factor;
          alertas.push(a);
        }
      });
    }
    return {
      cajas: n, lista: nums, total: suma.valor, promedio: suma.valor / n,
      minimo: Math.min.apply(null, nums), maximo: Math.max.apply(null, nums), mediana: med, alertas: alertas, avisos: avisos
    };
  }

  function comoTexto(r) {
    var o = ['*SUMA WESTERN FOOD*',
      '• Total de cajas: ' + r.cajas,
      '• Peso total: ' + kg(r.total) + ' kg',
      '• Promedio por caja: ' + kg(r.promedio) + ' kg'];
    r.alertas.forEach(function (a) {
      o.push('⚠️ Caja ' + a.caja + ' = ' + kg(a.peso) + ' kg (fuera de rango)' +
        (a.sugerido != null ? '; si era ' + kg(a.sugerido) + ', el total sería ' + kg(a.totalCorregido) + ' kg' : ''));
    });
    return o.join('\n');
  }

  var api = { calcular: calcular, comoTexto: comoTexto, kg: kg, leerPesos: leerPesos };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.Western = api;
})(this);
