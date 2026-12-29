/* Inclinação 3D suave para apresentações de marca (respeita movimento reduzido). Uso: data-tilt num elemento com perspectiva no pai. */
(function(){
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var els = document.querySelectorAll('[data-tilt]');
  Array.prototype.forEach.call(els, function(el){
    var max = +el.getAttribute('data-tilt') || 14, host = el.parentElement, base = getComputedStyle(el).transform; if (!base || base === 'none') base = '';
    host.addEventListener('pointermove', function(e){
      var r = host.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      el.style.transform = base + ' rotateY(' + (x * max) + 'deg) rotateX(' + (-y * max) + 'deg)';
    });
    host.addEventListener('pointerleave', function(){ el.style.transform = ''; });
  });
})();
