// filepath: docs/architecture/roughen.js
// Redraws a Graphviz SVG with rough.js, the library Excalidraw draws with:
// group boxes become hand-drawn rectangles with hachure fill, edges become sketchy
// strokes with Excalidraw's open two-line arrowheads. Positions come from Graphviz.
(() => {
  const svg = document.querySelector('svg');
  const rc = rough.svg(svg);
  let seed = 7;
  const nextSeed = () => (seed = (seed * 48271) % 2147483647);

  const pointsOf = (el) =>
    el.getAttribute('points').trim().split(/\s+/).map((p) => p.split(',').map(Number));

  const toPath = (el) => {
    if (el.tagName === 'path') return el.getAttribute('d');
    const pts = pointsOf(el);
    return 'M' + pts.map((p) => p.join(',')).join(' L') + ' Z';
  };

  // Mix two hex colours (t = share of b), for a hatch a shade darker than the fill
  const mix = (a, b, t) => {
    const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [x, y] = [p(a), p(b)];
    return '#' + x.map((v, i) => Math.round(v * (1 - t) + y[i] * t).toString(16).padStart(2, '0')).join('');
  };
  const isHex = (c) => /^#[0-9a-f]{6}$/i.test(c || '');

  // 1. Boxes (groups and text-only step nodes): flat tone + faint hatch + hand-drawn outline
  const boxes = [
    ...[...svg.querySelectorAll('g.cluster')].map((g) => g.querySelector('path, polygon')),
    ...[...svg.querySelectorAll('g.node')]
      .filter((g) => !g.querySelector('image'))
      .map((g) => g.querySelector('path, polygon')),
  ].filter(Boolean);

  for (const shape of boxes) {
    const stroke = shape.getAttribute('stroke') || '#495057';
    const fill = shape.getAttribute('fill');
    const filled = isHex(fill) && fill.toLowerCase() !== '#ffffff';
    const dashed = shape.hasAttribute('stroke-dasharray');
    const d = toPath(shape);
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    if (filled) {
      const flat = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      flat.setAttribute('d', d);
      flat.setAttribute('fill', fill);
      flat.setAttribute('stroke', 'none');
      group.appendChild(flat);
    }
    group.appendChild(
      rc.path(d, {
        seed: nextSeed(),
        roughness: 1.1,
        bowing: 0.8,
        stroke,
        strokeWidth: 1.6,
        fill: filled ? mix(fill, isHex(stroke) ? stroke : '#000000', 0.18) : undefined,
        fillStyle: 'hachure',
        hachureAngle: -45,
        hachureGap: 7,
        fillWeight: 0.7,
        strokeLineDash: dashed ? [6, 6] : undefined,
        disableMultiStroke: dashed,
      }),
    );
    shape.replaceWith(group);
  }

  // 2. Edges: sketchy shaft + open arrowhead (two strokes meeting at the tip)
  for (const g of svg.querySelectorAll('g.edge')) {
    const shaft = g.querySelector('path');
    if (!shaft) continue;
    const stroke = shaft.getAttribute('stroke') || '#1e1e1e';
    const dashed = shaft.hasAttribute('stroke-dasharray');
    const width = Math.max(1.3, parseFloat(shaft.getAttribute('stroke-width') || '1.3'));
    const common = { seed: nextSeed(), stroke, strokeWidth: width, roughness: 0.9, bowing: 0.6 };

    shaft.replaceWith(
      rc.path(shaft.getAttribute('d'), {
        ...common,
        strokeLineDash: dashed ? [4, 6] : undefined,
        disableMultiStroke: dashed,
      }),
    );

    for (const head of g.querySelectorAll('polygon')) {
      const pts = pointsOf(head);
      const tri = pts.length > 3 ? pts.slice(0, 3) : pts;
      const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      // the tip is the vertex opposite the shortest side (the arrowhead's base)
      let tipIdx = 0;
      let shortest = Infinity;
      for (let i = 0; i < 3; i++) {
        const side = dist(tri[(i + 1) % 3], tri[(i + 2) % 3]);
        if (side < shortest) {
          shortest = side;
          tipIdx = i;
        }
      }
      const tip = tri[tipIdx];
      const b1 = tri[(tipIdx + 1) % 3];
      const b2 = tri[(tipIdx + 2) % 3];
      const mid = [(b1[0] + b2[0]) / 2, (b1[1] + b2[1]) / 2];
      const len = dist(tip, mid) || 1;
      const back = [(mid[0] - tip[0]) / len, (mid[1] - tip[1]) / len];
      const armLen = 13;
      const angle = (28 * Math.PI) / 180;
      const rot = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
      const arm1 = rot(back, angle);
      const arm2 = rot(back, -angle);
      const p1 = [tip[0] + arm1[0] * armLen, tip[1] + arm1[1] * armLen];
      const p2 = [tip[0] + arm2[0] * armLen, tip[1] + arm2[1] * armLen];

      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      // close the gap Graphviz leaves for a filled head, then draw the open chevron
      group.appendChild(rc.line(mid[0], mid[1], tip[0], tip[1], { ...common, roughness: 0.6 }));
      group.appendChild(rc.linearPath([p1, tip, p2], { ...common, seed: nextSeed(), roughness: 0.8 }));
      head.replaceWith(group);
    }
  }

  // 3. Round line ends everywhere, like a marker pen
  for (const p of svg.querySelectorAll('g.edge path, g.cluster path')) {
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
  }
})();
