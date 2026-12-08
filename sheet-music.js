/* An engraved score and the ribbons of light share the instrument's world coordinates. */
(() => {
  'use strict';

  function scoreCanvas(page = document.createElement('canvas')) {
    page.width = 2048;
    page.height = 360;
    const ctx = page.getContext('2d');
    const space = 15;
    const theme = getComputedStyle(document.documentElement);
    const ink = theme.getPropertyValue('--ink').trim();
    const rules = theme.getPropertyValue('--rules').trim();
    const left = 28;
    const right = 2028;
    const bass = 267;
    const treble = 113;

    function line(x1, y1, x2, y2, width, color = ink) {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    function strokePath(path, width) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = width;
      ctx.stroke(new Path2D(path));
    }
    function dot(x, y, rx, ry, rotate = 0) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rotate, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
    }
    function clefs() {
      ctx.save();
      ctx.translate(left + 45, treble - space);
      ctx.scale(1.28, 1.28);
      ctx.lineCap = 'round';
      strokePath('M 1 34 C 15 36 13 28 11 19 L -1 -34 C -7 -63 11 -61 7 -42 C 4 -30 -12 -21 -16 -9 C -23 12 5 24 16 11 C 31 -9 7 -25 -3 -12 C -10 -3 -4 5 2 6', 2.7);
      strokePath('M -12 -13 C -27 6 -10 23 8 16 M -3 -12 C 11 -26 30 -6 16 11', 5);
      dot(2, 31, 5.1, 4.2, -.2);
      ctx.restore();
      ctx.save();
      ctx.translate(left + 43, bass - 3 * space);
      ctx.scale(1.24, 1.24);
      strokePath('M -12 0 C -14 -15 8 -21 12 -7 C 16 8 4 22 -14 28 C 1 20 7 9 7 -3 C 7 -18 -10 -16 -12 0', 2.3);
      dot(-9, 0, 5.5, 5.7);
      dot(22, -6, 2.5, 2.5);
      dot(22, 6, 2.5, 2.5);
      ctx.restore();
    }

    [treble, bass].forEach(bottom => {
      for (let n = 0; n < 5; n++) line(left, bottom - n * space, right, bottom - n * space, 1.65, rules);
      ctx.fillStyle = ink;
      ctx.font = 'bold 39px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('4', left + 107, bottom - space * 2.08);
      ctx.fillText('4', left + 107, bottom - 1);
    });
    clefs();
    line(left, treble - space * 4, left, bass, 2.5);
    ctx.save();
    ctx.translate(left - 6, treble - space * 4);
    const staffHeight = bass - treble + space * 4;
    ctx.scale(1, staffHeight / 100);
    ctx.fillStyle = ink;
    ctx.fill(new Path2D('M 3 0 C -13 14 6 36 -6 50 C 6 64 -13 86 3 100 C -7 84 12 62 -1 50 C 12 38 -7 16 3 0 Z'));
    ctx.restore();

    // Diatonic steps from the bottom line: E4 in treble, G2 in bass.
    const melody = [
      [[0,1],[2,.5],[3,.5],[2,1],[0,1]],
      [[-1,1],[0,1],[2,2]],
      [[3,1],[5,.5],[4,.5],[3,1],[1,1]],
      [[0,1],[-1,1],[-2,2]]
    ];
    const harmony = [[3,7],[0,4],[6,3],[0,3]];
    const firstBar = left + 146;
    const barWidth = (right - firstBar) / 4;
    function note(bottom, x, step, length, stemDown) {
      const y = bottom - step * space / 2;
      // Middle C, for instance, takes a ledger line beneath the treble staff.
      for (let s = -2; s >= step; s -= 2) line(x - 15, bottom - s * space / 2, x + 15, bottom - s * space / 2, 2);
      for (let s = 10; s <= step; s += 2) line(x - 15, bottom - s * space / 2, x + 15, bottom - s * space / 2, 2);
      ctx.beginPath();
      ctx.ellipse(x, y, 10, 6.4, -.32, 0, Math.PI * 2);
      if (length < 2) { ctx.fillStyle = ink; ctx.fill(); }
      else { ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.stroke(); }
      const dx = stemDown ? -9 : 9;
      const end = y + (stemDown ? 1 : -1) * space * 3.35;
      line(x + dx, y, x + dx, end, 2.4);
      return [x + dx, end];
    }
    for (let bar = 0; bar < 4; bar++) {
      let beat = 0;
      let eighth = null;
      const xAt = t => firstBar + bar * barWidth + 34 + t * (barWidth - 45) / 4;
      for (const [step, length] of melody[bar]) {
        const stem = note(treble, xAt(beat), step, length, length === .5 ? bar === 2 : step >= 4);
        if (length === .5) {
          if (eighth) { line(eighth[0], eighth[1], stem[0], stem[1], 7.2); eighth = null; }
          else eighth = stem;
        }
        beat += length;
      }
      harmony[bar].forEach((step, i) => note(bass, xAt(i * 2), step, 2, step >= 4));
      const next = firstBar + (bar + 1) * barWidth;
      line(next, treble - 4 * space, next, bass, bar === 3 ? 5.2 : 1.9);
      if (bar === 3) line(next - 8, treble - 4 * space, next - 8, bass, 1.8);
    }
    return page;
  }

  // A faceted cross-section keeps its width and highlights as the stroke grows.
  function crystalGeometry(T) {
    const cross = [[-.35,.5],[.35,.5],[.5,.33],[.5,-.33],
      [.35,-.5],[-.35,-.5],[-.5,-.33],[-.5,.33]];
    const vertices = [];
    const vertex = (index, y, bevel) => [cross[index][0] * bevel, y, cross[index][1] * bevel];
    const levels = [[0,1],[1,1]];
    for (let ring = 0; ring < levels.length - 1; ring++) {
      for (let i = 0; i < cross.length; i++) {
        const j = (i + 1) % cross.length;
        const a = vertex(i, ...levels[ring]), b = vertex(j, ...levels[ring]);
        const c = vertex(j, ...levels[ring + 1]), d = vertex(i, ...levels[ring + 1]);
        vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    }
    for (let i = 1; i < cross.length - 1; i++) {
      vertices.push(...vertex(0, 0, 1), ...vertex(i + 1, 0, 1), ...vertex(i, 0, 1));
      vertices.push(...vertex(0, 1, 1), ...vertex(i, 1, 1), ...vertex(i + 1, 1, 1));
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  const speed = .135; // World metres per second, for both ends of every stroke.

  // One object per attack. The leading end starts on key-down, and the trailing
  // end starts on key-up. Both then travel on the same clock at the same speed.
  function noteStream(makeBlock, placeBlock, dropBlock) {
    const strikes = new Set();

    function noteOn(midi, x) {
      if (!Number.isFinite(x) || !Number.isInteger(midi) || midi < 60 || midi > 95) return;
      const strike = {block: makeBlock(midi, x), start: performance.now(), end: null};
      strikes.add(strike);
      return strike;
    }
    function noteOff(strike) {
      if (strikes.has(strike) && strike.end === null) strike.end = performance.now();
    }
    function update(now) {
      for (const strike of strikes) {
        const heldMs = Math.max(0, (strike.end ?? now) - strike.start);
        const flightMs = strike.end === null ? 0 : Math.max(0, now - strike.end);
        const length = Math.max(.0025, speed * heldMs / 1000);
        const lift = speed * flightMs / 1000;
        if (!placeBlock(strike.block, lift, length, now)) {
          dropBlock(strike.block);
          strikes.delete(strike);
        }
      }
      return strikes.size > 0;
    }
    function clear() {
      for (const strike of strikes) dropBlock(strike.block);
      strikes.clear();
    }
    return {noteOn, noteOff, update, clear};
  }

  function create(T, scene) {
    const group = new T.Group();
    group.name = 'Score and played notes';
    scene.add(group);
    const texture = new T.CanvasTexture(scoreCanvas());
    texture.colorSpace = T.SRGBColorSpace;
    const score = new T.Mesh(
      new T.PlaneGeometry(.57, .57 * 360 / 2048),
      new T.MeshBasicMaterial({map:texture, transparent:true, opacity:.8, depthWrite:false, side:T.DoubleSide, toneMapped:false})
    );
    score.name = 'Engraved grand staff';
    score.position.set(0,.057,-.073);
    group.add(score);

    const prism = crystalGeometry(T);
    const edges = new T.EdgesGeometry(prism, 16);
    const auraPadding = .03; // Fixed world-space reach on every side of the note.
    const glowPlane = new T.PlaneGeometry(1, 1);
    const hueStops = ['#47dfbb','#47bce8','#8983ee','#bb73df'].map(hex => new T.Color(hex));
    const laneMaterials = new Map();
    const flowDistance = {value: 0};
    const topPlane = new T.Plane();
    const eye = new T.Vector3();

    function setView(camera) {
      // In camera space the upper frustum plane is y = -z * tan(fov/2).
      // A block leaves when its *trailing* end clears that plane, at any orbit.
      topPlane.setComponents(0, 1, Math.tan(T.MathUtils.degToRad(camera.fov / 2)), 0)
        .normalize().applyMatrix4(camera.matrixWorld);
      eye.copy(camera.position);
    }

    function materials(midi) {
      if (laneMaterials.has(midi)) return laneMaterials.get(midi);
      const fraction = (midi - 60) / 35 * (hueStops.length - 1);
      const i = Math.min(hueStops.length - 2, Math.floor(fraction));
      const hue = hueStops[i].clone().lerp(hueStops[i + 1], fraction - i);
      const body = new T.MeshStandardMaterial({
        color:hue, emissive:hue, emissiveIntensity:.31, metalness:.09,
        roughness:.22, transparent:true, opacity:.88, depthWrite:false
      });
      // The glints travel along world Y. Light keeps streaming out of a held
      // key even after the leading end of its block has passed above the view.
      body.onBeforeCompile = shader => {
        shader.uniforms.flowDistance = flowDistance;
        shader.vertexShader = 'varying vec2 crystalPosition;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          crystalPosition = vec2(position.x, (modelMatrix * vec4(position, 1.)).y);
        `);
        shader.fragmentShader = 'varying vec2 crystalPosition; uniform float flowDistance;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
          #include <emissivemap_fragment>
          float phase = (crystalPosition.y - flowDistance) / .064 + .18 * crystalPosition.x;
          float sheen = pow(.5 + .5 * cos(6.2831853 * phase), 12.);
          totalEmissiveRadiance += sheen * vec3(.32, .36, .38);
        `);
      };
      const outline = new T.LineBasicMaterial({
        color:hue.clone().lerp(new T.Color('#ffffff'),.62), transparent:true, opacity:.87, depthWrite:false
      });
      const halo = new T.MeshBasicMaterial({
        color:hue, side:T.BackSide, transparent:true, opacity:.14, depthWrite:false
      });
      const bloom = new T.MeshBasicMaterial({color:hue, side:T.DoubleSide,
        transparent:true, opacity:.82, depthWrite:false, toneMapped:false});
      // Measure distance to the crystal in metres so taps get a round halo
      // and long notes keep the same feathered edge all the way to their tips.
      bloom.onBeforeCompile = shader => {
        const varyings = 'varying vec2 auraCoord; varying vec2 auraHalfSize;\n';
        shader.uniforms.auraPadding = {value:auraPadding};
        shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          auraHalfSize = .5 * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
          auraCoord = position.xy * 2. * auraHalfSize;
        `);
        shader.fragmentShader = varyings + 'uniform float auraPadding;\n' +
          shader.fragmentShader.replace('#include <color_fragment>', `
            #include <color_fragment>
            vec2 outside = max(abs(auraCoord) - (auraHalfSize - auraPadding), 0.);
            float d = length(outside) / auraPadding;
            float inner = exp(-36. * d * d);
            float haze = exp(-4.5 * d * d);
            diffuseColor.a *= (.52 * inner + .48 * haze) * (1. - smoothstep(.82, 1., d));
          `);
      };
      const result = {body, outline, halo, bloom};
      laneMaterials.set(midi, result);
      return result;
    }

    function makeBlock(midi, worldX) {
      const mat = materials(midi);
      const mesh = new T.Mesh(prism, mat.body);
      const outline = new T.LineSegments(edges, mat.outline);
      const halo = new T.Mesh(prism, mat.halo);
      const bloom = new T.Mesh(glowPlane, mat.bloom);
      mesh.name = 'Note ' + midi;
      halo.scale.set(1.35,1,1.55);
      mesh.add(halo, outline);
      const black = [1,3,6,8,10].includes(midi % 12);
      const base = black ? .025 : .012;
      mesh.position.set(worldX, base, .006);
      mesh.scale.set(black ? .0085 : .012, .0025, .007);
      mesh.renderOrder = 2;
      halo.renderOrder = 1;
      outline.renderOrder = 3;
      bloom.scale.set(mesh.scale.x + 2 * auraPadding, .01, 1);
      bloom.position.copy(mesh.position);
      group.add(mesh, bloom);
      return {mesh, bloom, base};
    }

    function placeBlock({mesh, bloom, base}, lift, length, now) {
      const {x, z} = mesh.position;
      const n = topPlane.normal;
      const exitY = -(n.x * x + n.z * z + topPlane.constant) / n.y;
      const buffer = (2 * auraPadding + mesh.scale.x) / n.y; // Include the width of the crystal and its glow.
      mesh.position.y = base + lift;
      if (lift > 0 && mesh.position.y > exitY + buffer) return false;
      // Keep GPU coordinates small for an hours-long hold. The complete stroke
      // duration is retained; the cap lies beyond the visible instrument space.
      const drawLength = Math.min(length, Math.max(1, exitY - base + buffer));
      mesh.scale.y = drawLength;
      bloom.position.y = mesh.position.y + drawLength / 2;
      bloom.scale.y = drawLength + 2 * auraPadding;
      bloom.rotation.y = Math.atan2(eye.x - x, eye.z - z);
      flowDistance.value = (now * speed / 1000) % .064;
      return true;
    }
    const stream = noteStream(makeBlock, placeBlock, ({mesh, bloom}) => group.remove(mesh, bloom));
    function destroy() {
      stream.clear();
      scene.remove(group);
      for (const mat of laneMaterials.values()) Object.values(mat).forEach(item => item.dispose());
      laneMaterials.clear();
      texture.dispose();
      score.geometry.dispose();
      score.material.dispose();
      prism.dispose();
      edges.dispose();
      glowPlane.dispose();
    }
    return {...stream, setView, destroy, refreshTheme() {
      scoreCanvas(texture.image);
      texture.needsUpdate = true;
    }};
  }

  // The lightweight keyboard uses the same stroke timing if WebGL is unavailable.
  function createFlat(container, labels) {
    const layer = document.createElement('div');
    layer.className = 'kb-flat-trails';
    layer.setAttribute('aria-hidden', 'true');
    container.insertBefore(layer, labels);
    const staff = scoreCanvas();
    staff.className = 'kb-flat-score';
    staff.setAttribute('aria-hidden', 'true');
    container.insertBefore(staff, layer);
    let span, pixelsPerMetre;
    function resize() {
      span = labels.offsetTop + labels.clientTop;
      staff.style.bottom = (container.clientHeight - span + 18) + 'px';
      pixelsPerMetre = Math.max(labels.clientWidth / .495, span / .4);
      layer.style.cssText = 'left:' + (labels.offsetLeft + labels.clientLeft) + 'px;width:' + labels.clientWidth +
        'px;height:' + span + 'px';
    }
    function makeBlock(midi, x) {
      const block = document.createElement('i');
      block.style.left = (100 * x) + '%';
      block.style.color = 'hsl(' + (162 + 118 * (midi - 60) / 35) + ' 74% 59%)';
      layer.append(block);
      return block;
    }
    function placeBlock(block, lift, length, now) {
      const y = lift * pixelsPerMetre;
      if (y > span + 12) return false;
      block.style.height = Math.min(length * pixelsPerMetre, span + 12) + 'px';
      block.style.transform = 'translate(-50%, ' + (-y) + 'px)';
      block.style.backgroundPositionY = (-(now * speed / 1000 - lift) * pixelsPerMetre % 38) + 'px';
      return true;
    }
    resize();
    const stream = noteStream(makeBlock, placeBlock, block => block.remove());
    return {...stream, resize, refreshTheme() { scoreCanvas(staff); }, destroy() { stream.clear(); layer.remove(); staff.remove(); }};
  }
  window.ScoreStage = {create, createFlat};
})();
