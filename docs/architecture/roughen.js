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

  // 1. Group boxes: double hand-drawn outline + hachure in the group's pastel colour
  for (const g of svg.querySelectorAll('g.cluster')) {
    const shape = g.querySelector('path, polygon');
    if (!shape) continue;
    const stroke = shape.getAttribute('stroke') || '#495057';
    const fill = shape.getAttribute('fill');
    const dashed = shape.hasAttribute('stroke-dasharray');
    const drawn = rc.path(toPath(shape), {
      seed: nextSeed(),
      roughness: 1.4,
      bowing: 1.2,
      stroke,
      strokeWidth: 2,
      fill: fill && fill !== 'none' ? fill : undefined,
      fillStyle: 'hachure',
      hachureAngle: -41,
      hachureGap: 9,
      fillWeight: 1.6,
      strokeLineDash: dashed ? [12, 9] : undefined,
      disableMultiStroke: dashed,
    });
    shape.replaceWith(drawn);
  }

  // 2. Edges: sketchy shaft + open arrowhead (two strokes meeting at the tip)
  for (const g of svg.querySelectorAll('g.edge')) {
    const shaft = g.querySelector('path');
    if (!shaft) continue;
    const stroke = shaft.getAttribute('stroke') || '#1e1e1e';
    const dashed = shaft.hasAttribute('stroke-dasharray');
    const width = Math.max(1.6, parseFloat(shaft.getAttribute('stroke-width') || '1.6'));
    const common = { seed: nextSeed(), stroke, strokeWidth: width, roughness: 1.1, bowing: 1.4 };

    shaft.replaceWith(
      rc.path(shaft.getAttribute('d'), {
        ...common,
        strokeLineDash: dashed ? [8, 8] : undefined,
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
      const armLen = 15;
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
