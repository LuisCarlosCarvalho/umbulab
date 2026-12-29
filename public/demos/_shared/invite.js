/* Infraestrutura partilhada dos convites demonstrativos: contagem regressiva e partilha.
   [data-countdown="ISO-8601"] com filhos [data-u="d|h|m|s"]; [data-share] abre a partilha do WhatsApp
   (o próprio visitante decide se envia; nada é enviado pela página). */
(function () {
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  [].forEach.call(document.querySelectorAll('[data-countdown]'), function (el) {
    var t = new Date(el.getAttribute('data-countdown')).getTime();
    function tick() {
      var s = Math.max(0, Math.floor((t - Date.now()) / 1000));
      var v = { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
      [].forEach.call(el.querySelectorAll('[data-u]'), function (u) { var k = u.getAttribute('data-u'); u.textContent = k === 'd' ? v.d : pad(v[k]); });
      if (s === 0) { el.setAttribute('data-done', ''); return; }
      setTimeout(tick, 1000 - (Date.now() % 1000));
    }
    tick();
  });
  [].forEach.call(document.querySelectorAll('[data-share]'), function (a) {
    var text = (a.getAttribute('data-share') || document.title) + ' ' + location.href.split('#')[0];
    a.setAttribute('href', 'https://wa.me/?text=' + encodeURIComponent(text));
    a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener');
  });
})();
