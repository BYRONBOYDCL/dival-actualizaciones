// Puente web: hace que la misma app funcione en iPhone (Safari / app instalada en la pantalla de inicio).
// Imita las funciones que en Android entrega MainActivity (copiar, compartir, WhatsApp, imagen, dictado, versión).
// Solo se carga en la versión web; la app Android usa su propio puente.
(function () {
  window.DIVAL_WEB = true;
  var VERSION = '6.3';

  function aviso(t) {
    var d = document.createElement('div');
    d.textContent = t;
    d.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99;background:#222;color:#fff;' +
      'padding:12px 18px;border-radius:14px;font:600 15px Inter,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.5);max-width:86%;text-align:center';
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 2200);
  }
  function copiar(t) {
    function viejo() {
      var a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', '');
      a.style.cssText = 'position:fixed;top:-1000px'; document.body.appendChild(a); a.select();
      try { document.execCommand('copy'); } catch (e) {}
      a.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).catch(viejo); else viejo();
    aviso('Copiado');
  }
  function dataUrlAArchivo(url, nombre) {
    var p = url.split(','), bin = atob(p[1]), n = bin.length, u = new Uint8Array(n);
    while (n--) u[n] = bin.charCodeAt(n);
    return new File([u], nombre, { type: 'image/png' });
  }
  // Muestra la imagen con un botón para compartirla (el iPhone pide que el usuario toque para compartir).
  function visorImagen(url) {
    var d = document.createElement('div'); d.className = 'visor';
    d.innerHTML = '<div class="visor-in"><img alt="Resumen"><div class="botones">' +
      '<button class="prim" data-c>Compartir en WhatsApp</button><button data-x>Cerrar</button></div>' +
      '<p class="ayuda">Si no aparece WhatsApp, mantén presionada la imagen y elige "Compartir".</p></div>';
    d.querySelector('img').src = url;
    d.querySelector('[data-x]').onclick = function () { d.remove(); };
    d.querySelector('[data-c]').onclick = function () {
      var f = dataUrlAArchivo(url, 'resumen-dival.png');
      if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: 'Resumen DIVAL' }).catch(function () {});
      else aviso('Mantén presionada la imagen para compartirla');
    };
    document.body.appendChild(d);
  }

  window.Android = {
    version: function () { return VERSION; },
    copiar: copiar,
    compartir: function (t) {
      if (navigator.share) navigator.share({ text: t }).catch(function () {});
      else copiar(t);
    },
    whatsapp: function (t) {
      var u = 'https://wa.me/?text=' + encodeURIComponent(t);
      var w = window.open(u, '_blank'); if (!w) location.href = u;
    },
    whatsappImagen: function (url) {
      var f = dataUrlAArchivo(url, 'resumen-dival.png');
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        navigator.share({ files: [f], title: 'Resumen DIVAL' }).catch(function (e) { if (e && e.name !== 'AbortError') visorImagen(url); });
      } else visorImagen(url);
    },
    dictar: function () {
      var R = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!R) { aviso('Usa el micrófono del teclado para dictar'); var e = document.getElementById('wEntrada'); if (e) e.focus(); return; }
      var r = new R(); r.lang = 'es-CL'; r.interimResults = false; r.maxAlternatives = 1;
      r.onresult = function (ev) { var t = ev.results[0][0].transcript; if (window.recibirDictado) window.recibirDictado(t); };
      r.onerror = function () { aviso('No se pudo usar el micrófono. Usa el micrófono del teclado.'); };
      try { r.start(); aviso('Escuchando…'); } catch (e) {}
    }
  };

  // App instalable: guarda la app para usarla sin internet y se actualiza sola al abrirla.
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        reg.update();
        reg.addEventListener('updatefound', function () {
          var n = reg.installing;
          n && n.addEventListener('statechange', function () {
            if (n.state === 'installed' && navigator.serviceWorker.controller) aviso('DIVAL se actualizó a la última versión');
          });
        });
      }).catch(function () {});
    });
    var recargado = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (!recargado) { recargado = true; location.reload(); } });
  }
})();
