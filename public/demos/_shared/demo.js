/*
 * Infraestrutura comum das demonstrações do portfólio UmbuLab.
 * - Mostra um selo discreto "Projeto demonstrativo" (fora de iframes do visualizador, que já o mostra).
 * - Formulários com data-demo-form nunca enviam dados: mostram uma confirmação local.
 * Não altera o visual de cada projeto: cada demonstração tem o seu próprio CSS.
 */
(function () {
  var inViewer = false;
  try { inViewer = window.self !== window.top; } catch (e) { inViewer = true; }

  function badge() {
    if (inViewer || document.getElementById('umbu-demo-badge')) return;
    var a = document.createElement('a');
    a.id = 'umbu-demo-badge';
    a.href = '/portfolio';
    a.setAttribute('aria-label', 'Projeto demonstrativo criado pela UmbuLab. Voltar ao portfólio');
    a.innerHTML = '<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#FFDF00;margin-right:8px"></span>Projeto demonstrativo · UmbuLab';
    a.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483000;font:500 12px/1 system-ui,-apple-system,Segoe UI,sans-serif;color:#fff;background:rgba(0,39,118,.92);padding:9px 12px;border-radius:999px;text-decoration:none;box-shadow:0 6px 20px rgba(0,0,0,.18);letter-spacing:.01em';
    document.body.appendChild(a);
  }

  function forms() {
    var list = document.querySelectorAll('form[data-demo-form]');
    for (var i = 0; i < list.length; i++) {
      list[i].addEventListener('submit', function (ev) {
        ev.preventDefault();
        var f = ev.currentTarget;
        if (typeof f.reportValidity === 'function' && !f.reportValidity()) return;
        var msg = f.getAttribute('data-demo-message') || 'Recebido! Esta é uma demonstração: nenhum dado foi enviado.';
        var out = f.querySelector('[data-demo-output]');
        if (!out) {
          out = document.createElement('p');
          out.setAttribute('data-demo-output', '');
          f.appendChild(out);
        }
        out.setAttribute('role', 'status');
        out.textContent = msg;
        f.classList.add('is-sent');
      });
    }
  }

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }
  ready(function () { badge(); forms(); });
})();
