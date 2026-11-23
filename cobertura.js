/* ===== Cobertura — mapa das cidades atendidas =====
   Adaptado do mapa de cobertura com Sorocaba (Wise Mídia).
   Base: https://github.com/henriquemalvar/br-geojson (malhas municipais de SP).
   Sedes: https://github.com/kelvins/municipios-brasileiros; Rechã: OSM node 2457621284;
   Sorocaba: Inventário da Oferta Turística da Prefeitura de Sorocaba (2024–2027).
   Para incluir uma cidade: acrescentar em assets/cobertura/mapa.json (towns) e em LAYOUT abaixo. */
(function () {
  'use strict';

  var map = document.getElementById('coverMap');
  if (!map) return;

  var LAYOUT = {
    'Angatuba': { desktop: [14, -16], phone: [10, -11], bend: 31 },
    'Buri': { desktop: [-15, 5], phone: [-10, 13], bend: -24 },
    'Campina do Monte Alegre': { desktop: [-15, -2], phone: [-87, 15], phoneAnchor: 'start', lines: ['Campina do', 'Monte Alegre'], bend: -40 },
    'Capão Bonito': { desktop: [16, 8], phone: [10, 17], bend: 28 },
    'Itapetininga': { desktop: [16, -13], phone: [10, -10], bend: -36 },
    'Paranapanema': { desktop: [15, 1], phone: [10, -9], bend: 45 },
    'Pilar do Sul': { desktop: [15, 5], phone: [0, -12], phoneAnchor: 'middle', bend: 62 },
    'Rechã': { desktop: [13, -13], phone: [9, -9], bend: 16 },
    'São Miguel Arcanjo': { desktop: [16, 16], phone: [11, 13], phoneLines: ['São Miguel', 'Arcanjo'], bend: -25 },
    'Sorocaba': { desktop: [15, -13], phone: [-3, -18], bend: 49 },
    'Taquarivaí': { desktop: [13, 17], phone: [3, 19], phoneAnchor: 'middle', bend: -48 }
  };

  var NS = 'http://www.w3.org/2000/svg';
  var frame = map.parentNode;
  var districts = map.querySelector('[data-layer="districts"]');
  var routes = map.querySelector('[data-layer="routes"]');
  var pulses = map.querySelector('[data-layer="pulses"]');
  var places = map.querySelector('[data-layer="places"]');
  var hub = map.querySelector('[data-layer="hub"]');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  var data = null;
  var mobile = null;
  var flows = [];
  var playing = !reduced.matches;
  var clock = 0;
  var lastFrame = null;
  var animationId = null;

  function el(tag, attributes) {
    var node = document.createElementNS(NS, tag);
    Object.keys(attributes).forEach(function (name) { node.setAttribute(name, attributes[name]); });
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  // o layout compacto vale pela largura do próprio mapa, não da janela
  function isCompact() { return frame.clientWidth < 700; }

  function render() {
    mobile = isCompact();
    var width = mobile ? 390 : 1100;
    var height = mobile ? 354 : 585;
    var scale = mobile ? 242 : 640;
    var centerLon = mobile ? -48.075 : -48.09;
    var centerLat = -23.695;
    var latScale = scale / Math.cos(centerLat * Math.PI / 180);
    function project(lon, lat) {
      return [+(width / 2 + (lon - centerLon) * scale).toFixed(2), +(height / 2 - (lat - centerLat) * latScale).toFixed(2)];
    }
    var hubPoint = project(-48.265, -23.745);
    var hubX = hubPoint[0], hubY = hubPoint[1];
    var pinRadius = mobile ? 4.5 : 6.5;
    var covered = {};
    data.towns.forEach(function (town) { covered[town[0]] = true; });

    map.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    map.classList.toggle('is-compact', mobile);
    [districts, routes, pulses, places].forEach(clear);
    hub.setAttribute('transform', 'translate(' + hubX + ' ' + hubY + ') scale(' + (mobile ? .68 : 1) + ')');

    data.features.forEach(function (feature) {
      var geometry = feature.geometry;
      var polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
      var d = '';
      polygons.forEach(function (polygon) {
        polygon.forEach(function (ring) {
          d += 'M' + ring.map(function (point) { return project(point[0], point[1]).join(' '); }).join('L') + 'Z';
        });
      });
      var district = el('path', { d: d, 'class': 'covermap__district', 'fill-rule': 'evenodd' });
      if (covered[feature.properties.nome]) district.setAttribute('data-covered', '');
      districts.appendChild(district);
    });

    flows = data.towns.map(function (town, index) {
      var name = town[0];
      var point = project(town[1], town[2]);
      var x = point[0], y = point[1];
      var style = LAYOUT[name] || { desktop: [14, -12], phone: [9, -9], bend: 20 };
      var dx = x - hubX, dy = y - hubY;
      var distance = Math.hypot(dx, dy);
      var bend = style.bend * (mobile ? .42 : 1);
      var nx = -dy / distance * bend, ny = dx / distance * bend;

      var route = el('path', {
        d: 'M ' + hubX + ' ' + hubY + ' C ' + (hubX + dx * .29 + nx) + ' ' + (hubY + dy * .29 + ny) + ', ' +
          (hubX + dx * .74 + nx) + ' ' + (hubY + dy * .74 + ny) + ', ' + x + ' ' + y,
        'class': 'covermap__route'
      });
      routes.appendChild(route);

      var marker = el('g', { 'data-localidade': name });
      marker.appendChild(el('circle', { cx: x, cy: y, r: pinRadius, 'class': 'covermap__ring' }));
      marker.appendChild(el('circle', { cx: x, cy: y, r: mobile ? 1.65 : 2.4, 'class': 'covermap__core' }));
      var offset = mobile ? style.phone : style.desktop;
      var labelX = x + offset[0];
      var anchor = (mobile && style.phoneAnchor) || (offset[0] < 0 ? 'end' : 'start');
      var label = el('text', { x: labelX, y: y + offset[1], 'class': 'covermap__name', 'text-anchor': anchor });
      ((mobile && style.phoneLines) || style.lines || [name]).forEach(function (line, lineIndex) {
        var part = el('tspan', { x: labelX, dy: lineIndex ? '1.08em' : '0' });
        part.textContent = line;
        label.appendChild(part);
      });
      marker.appendChild(label);
      places.appendChild(marker);

      var signals = ['out', 'back'].map(function (direction) {
        var signal = el('g', { 'class': 'covermap__pulse covermap__pulse--' + direction });
        var radius = mobile ? 2.3 : 3.1;
        signal.appendChild(el('circle', { r: radius * 2.2, opacity: .17 }));
        signal.appendChild(el('circle', { r: radius, 'class': 'covermap__pulse-dot', 'stroke-width': mobile ? .55 : .75 }));
        pulses.appendChild(signal);
        return signal;
      });
      return { route: route, length: route.getTotalLength(), index: index, signals: signals };
    });

    drawPulses(clock);
  }

  function drawPulses(elapsed) {
    flows.forEach(function (flow) {
      var cycle = 2.25 + flow.length / (mobile ? 108 : 145);
      flow.signals.forEach(function (signal, direction) {
        var phase = (elapsed / cycle + flow.index * .173 + direction * .37) % 1;
        var progress = Math.min(phase / .79, 1);
        var at = flow.route.getPointAtLength(flow.length * (direction ? 1 - progress : progress));
        var fade = Math.max(0, Math.min(1, progress * 13, (1 - progress) * 10));
        signal.setAttribute('transform', 'translate(' + at.x + ' ' + at.y + ')');
        signal.setAttribute('opacity', fade);
      });
    });
  }

  function tick(now) {
    if (lastFrame !== null) clock += Math.min(now - lastFrame, 60) / 1000;
    lastFrame = now;
    drawPulses(clock);
    animationId = requestAnimationFrame(tick);
  }

  function setMotion(enabled, hidePulses) {
    playing = enabled;
    cancelAnimationFrame(animationId);
    lastFrame = null;
    pulses.style.visibility = hidePulses ? 'hidden' : 'visible';
    if (enabled) animationId = requestAnimationFrame(tick);
  }

  fetch('assets/cobertura/mapa.json')
    .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
    .then(function (json) {
      data = json;
      render();
      setMotion(playing, reduced.matches);
      if (reduced.addEventListener) reduced.addEventListener('change', function (e) { setMotion(!e.matches, e.matches); });
      if ('ResizeObserver' in window) {
        new ResizeObserver(function () { if (isCompact() !== mobile) render(); }).observe(frame);
      }
      // pausa quando o mapa sai da tela, para não gastar bateria
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (!playing) return;
            cancelAnimationFrame(animationId);
            lastFrame = null;
            if (entry.isIntersecting) animationId = requestAnimationFrame(tick);
          });
        }).observe(map);
      }
    })
    .catch(function () { frame.classList.add('is-error'); });
})();
