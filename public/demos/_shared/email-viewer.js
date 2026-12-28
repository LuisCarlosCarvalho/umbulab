/* Visualizador de campanhas de e-mail (infraestrutura partilhada das demonstrações).
   A página que o usa define data-from, data-subject, data-preheader e data-initial no <body>
   e tem um email.html (template real, com tabelas e CSS inline) na mesma pasta. Nada é enviado. */
(function () {
  var d = document.body.dataset;
  var css = '' +
    '*{box-sizing:border-box;margin:0;padding:0}' +
    'body{background:#ECEDEF;color:#1B1D22;font:400 15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;min-height:100vh}' +
    '.ev-top{background:#fff;border-bottom:1px solid #DADCE0;padding:12px 20px;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;position:sticky;top:0;z-index:2}' +
    '.ev-note{font-size:12px;color:#5F6368}' +
    '.ev-tools{display:flex;gap:6px;flex-wrap:wrap}' +
    '.ev-tools button{border:1px solid #DADCE0;background:#fff;border-radius:8px;padding:7px 12px;font:600 13px system-ui,sans-serif;cursor:pointer;color:#1B1D22}' +
    '.ev-tools button[aria-pressed=true]{background:#1B1D22;color:#fff;border-color:#1B1D22}' +
    '.ev-inbox{max-width:760px;margin:22px auto 0;background:#fff;border-radius:12px;padding:16px 18px;display:grid;grid-template-columns:44px 1fr;gap:12px;align-items:center;box-shadow:0 1px 2px rgba(0,0,0,.06)}' +
    '.ev-av{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:700}' +
    '.ev-from{font-weight:700}.ev-subj{font-weight:600}.ev-pre{color:#5F6368}' +
    '.ev-line{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.ev-stage{display:flex;justify-content:center;padding:22px 12px 90px}' +
    '.ev-frame{background:#fff;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.08);overflow:hidden;transition:width .35s ease;width:640px;max-width:100%}' +
    '.ev-frame.mob{width:390px}' +
    '.ev-frame iframe{display:block;width:100%;border:0;min-height:600px}' +
    '.ev-code{position:fixed;inset:0;background:rgba(0,0,0,.55);display:none;align-items:center;justify-content:center;padding:20px;z-index:5}' +
    '.ev-code.on{display:flex}' +
    '.ev-code div{background:#111;color:#e6e6e6;border-radius:12px;width:min(900px,100%);max-height:85vh;display:flex;flex-direction:column}' +
    '.ev-code header{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid #333;font-size:13px}' +
    '.ev-code header button{background:#333;color:#fff;border:0;border-radius:6px;padding:6px 10px;cursor:pointer}' +
    '.ev-code pre{overflow:auto;padding:16px;font:12px/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-all}' +
    'button:focus-visible{outline:2px solid #1A73E8;outline-offset:2px}' +
    '@media(max-width:640px){.ev-tools{width:100%}.ev-inbox{margin:14px 10px 0}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var color = d.accent || '#444';
  document.body.innerHTML =
    '<div class="ev-top"><span class="ev-note"><b>Pré-visualização de e-mail marketing</b> · projeto demonstrativo UmbuLab · nenhum e-mail é enviado</span>' +
    '<div class="ev-tools" role="group" aria-label="Pré-visualização">' +
    '<button type="button" data-w="desk" aria-pressed="true">Computador</button>' +
    '<button type="button" data-w="mob" aria-pressed="false">Celular</button>' +
    '<button type="button" id="ev-src">Ver código HTML</button></div></div>' +
    '<div class="ev-inbox" aria-label="Como aparece na caixa de entrada"><div class="ev-av" style="background:' + color + '">' + (d.initial || (d.from || '?')[0]) + '</div>' +
    '<div style="min-width:0"><div class="ev-line"><span class="ev-from">' + (d.from || '') + '</span></div>' +
    '<div class="ev-line"><span class="ev-subj">' + (d.subject || '') + '</span> <span class="ev-pre">— ' + (d.preheader || '') + '</span></div></div></div>' +
    '<div class="ev-stage"><div class="ev-frame" id="ev-frame"><iframe id="ev-if" title="Conteúdo do e-mail" src="email.html"></iframe></div></div>' +
    '<div class="ev-code" id="ev-code" role="dialog" aria-modal="true" aria-label="Código HTML do e-mail"><div><header><span>email.html · tabelas e CSS inline, sem JavaScript</span><button type="button" id="ev-close">Fechar</button></header><pre id="ev-pre"></pre></div></div>';
  var ifr = document.getElementById('ev-if'), frame = document.getElementById('ev-frame');
  function fit() { try { var h = ifr.contentDocument.documentElement.scrollHeight; ifr.style.height = h + 'px'; } catch (e) {} }
  ifr.addEventListener('load', function () { fit(); setTimeout(fit, 600); setTimeout(fit, 1500); });
  [].forEach.call(document.querySelectorAll('[data-w]'), function (b) {
    b.onclick = function () {
      [].forEach.call(document.querySelectorAll('[data-w]'), function (x) { x.setAttribute('aria-pressed', x === b); });
      frame.classList.toggle('mob', b.dataset.w === 'mob'); setTimeout(fit, 400);
    };
  });
  document.getElementById('ev-src').onclick = function () {
    fetch('email.html').then(function (r) { return r.text(); }).then(function (t) {
      document.getElementById('ev-pre').textContent = t; document.getElementById('ev-code').classList.add('on'); document.getElementById('ev-close').focus();
    });
  };
  document.getElementById('ev-close').onclick = function () { document.getElementById('ev-code').classList.remove('on'); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') document.getElementById('ev-code').classList.remove('on'); });
})();
