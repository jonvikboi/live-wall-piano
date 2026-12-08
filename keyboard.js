/* Independently hinged piano keys, adapted from Florian Krohs's piano-gl model.
   See models/PIANO-GL-LICENSE.txt. The embedded GLB works from a local file. */
(() => {
  'use strict';

  const first = 60;
  const count = 36;
  const pitch = .023571429; // White-key spacing in meters.
  const steps = [0, 9.8214/23.571429, 1, 37.3214/23.571429, 2, 3,
    78.5714/23.571429, 4, 106.0714/23.571429, 5, 133.5714/23.571429, 6];
  const names = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  const accents = ['#53e1b8', '#51d9ee', '#8297ff', '#bc87eb'];
  const homeView = {yaw: -.25, elevation: .42};
  const noteData = Array.from({length: count}, (_, n) => ({
    midi: first + n, black: names[n % 12].includes('♯'),
    name: names[n % 12] + (4 + Math.floor(n/12)),
    x: (.5 + steps[n % 12] + Math.floor(n/12) * 7) / 21
  }));

  // This asset contains uncompressed indexed meshes with tightly packed FLOAT
  // position/normal triples and UNSIGNED_SHORT indices, and translation-only nodes.
  function readModel(T) {
    const bytes = Uint8Array.from(atob(window.PianoKeyboardGLB), char => char.charCodeAt(0));
    const header = new DataView(bytes.buffer);
    const jsonLength = header.getUint32(12, true);
    const model = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
    const binOffset = 28 + jsonLength;
    function attr(index) {
      const item = model.accessors[index];
      const view = model.bufferViews[item.bufferView];
      const offset = binOffset + (view.byteOffset || 0) + (item.byteOffset || 0);
      const size = item.type === 'VEC3' ? 3 : 1;
      const Type = item.componentType === 5123 ? Uint16Array : Float32Array;
      return new T.BufferAttribute(new Type(bytes.buffer, offset, size * item.count), size);
    }
    const shapes = model.meshes.map(mesh => {
      const primitive = mesh.primitives[0];
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', attr(primitive.attributes.POSITION));
      geometry.setAttribute('normal', attr(primitive.attributes.NORMAL));
      geometry.setIndex(attr(primitive.indices));
      return geometry;
    });
    return {shapes, nodes: model.nodes};
  }

  // Softbox reflections on polished keytops, contact shading beside the
  // sharps, and the diffuse reflection from a note's strike at the hinge.
  function finishKey(material, key) {
    key.pressure = {value: 0};
    material.onBeforeCompile = shader => {
      shader.uniforms.keyAccent = {value: key.tint};
      shader.uniforms.keyPressure = key.pressure;
      const varyings = 'varying vec3 keyPos; varying vec3 keyNormal; varying float keyWorldX;\n';
      shader.vertexShader = varyings + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        keyPos = position;
        keyNormal = normal;
        keyWorldX = (modelMatrix * vec4(position, 1.0)).x;
      `);
      shader.fragmentShader = varyings + 'uniform vec3 keyAccent; uniform float keyPressure;\n' + shader.fragmentShader;
      const finish = key.black ? `
        float strip = exp(-pow((keyPos.x+.0036)/.0027,2.0));
        float face = smoothstep(.1,.9,keyNormal.y);
        float lengthwise = smoothstep(.0,.088,keyPos.z);
        diffuseColor.rgb *= .64 + .47*lengthwise + .93*strip*face;
        diffuseColor.rgb += vec3(.009,.012,.018)*strip*face;
      ` : `
        // The five black centers in one octave are derived from the source model.
        float u = mod(keyWorldX/.023571429 + 10.5 - .067, 7.);
        float d = min(min(abs(u-.91667),abs(u-2.08333)),min(abs(u-3.83333),min(abs(u-5.),abs(u-6.16667))));
        vec2 edge = max(vec2(d-.285,(keyPos.z-.105)/.023571429),0.);
        float contact = exp(-length(edge * vec2(7.5,4.8)));
        float topFace = smoothstep(.2,.88,keyNormal.y);
        float frontHeight = clamp((keyPos.y+.011)/.022,0.,1.);
        float sideShade = mix(.43,.89,frontHeight);
        float softbox = .79 + .28*smoothstep(.0,.82,depth);
        softbox += .065*exp(-pow((depth-.85)/.115,2.0));
        diffuseColor.rgb *= mix(sideShade,softbox,topFace) * (1.-.47*contact);
        float frontBevel = smoothstep(.94,.995,depth)*smoothstep(.008,.0108,keyPos.y);
        diffuseColor.rgb += vec3(.12,.115,.095)*frontBevel;
      `;
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float depth = clamp(keyPos.z/.156,0.,1.);
        ${finish}
        float strikeReflection = keyPressure * (.28 + .36*pow(1.-depth,1.2));
        diffuseColor.rgb = mix(diffuseColor.rgb,keyAccent,strikeReflection);
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += keyAccent*keyPressure*(.075+.24*pow(1.-depth,2.5));
      `);
    };
    material.customProgramCacheKey = () => key.black ? 'ebony' : 'ivory';
  }

  // Trace each model's narrow rear and wide lip into a soft-edged light map.
  // Three octaves share the same eight footprint textures.
  function outlineMap(T, geometry, black) {
    geometry.computeBoundingBox();
    const {min, max} = geometry.boundingBox;
    const positions = geometry.attributes.position;
    let rearLeft = max.x, rearRight = min.x;
    for (let i = 0; i < positions.count; i++) {
      if (positions.getZ(i) < .012) {
        rearLeft = Math.min(rearLeft, positions.getX(i));
        rearRight = Math.max(rearRight, positions.getX(i));
      }
    }
    const shoulder = .105;
    const points = black ? [[min.x,min.z],[max.x,min.z],[max.x,max.z],[min.x,max.z]] :
      [[rearLeft,min.z],[rearRight,min.z],[rearRight,shoulder],[max.x,shoulder],
       [max.x,max.z],[min.x,max.z],[min.x,shoulder],[rearLeft,shoulder]];
    const width = max.x - min.x + .025, length = max.z - min.z + .025;
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = Math.ceil(160 * length / width);
    const ctx = canvas.getContext('2d');
    ctx.scale(canvas.width / width, canvas.height / length);
    ctx.translate(.0125 - min.x, .0125 - min.z);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach(([x,z], i) => i ? ctx.lineTo(x,z) : ctx.moveTo(x,z));
    ctx.closePath();
    // Overlapping translucent strokes produce a continuous halo around the rim.
    for (let i = 12; i > 0; i--) {
      ctx.lineWidth = .0016 * i;
      ctx.strokeStyle = 'rgba(255,255,255,' + (.018 + .14 * (1-i/12)**2) + ')';
      ctx.stroke();
    }
    ctx.strokeStyle = 'white';
    ctx.lineWidth = .0013;
    ctx.stroke();
    const map = new T.CanvasTexture(canvas);
    return {map, width, length, z:(min.z + max.z)/2, y:max.y};
  }

  function create(container, {onPress, onRelease}) {
    const T = window.THREE;
    container.classList.add('kb-instrument');
    const labels = document.createElement('div');
    labels.className = 'kb-labels';
    const keyList = noteData.map(data => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'kb-key' + (data.black ? ' kb-black' : '');
      el.dataset.midi = data.midi;
      el.style.left = (100 * data.x) + '%';
      el.tabIndex = data.midi === first ? 0 : -1;
      el.setAttribute('aria-label', data.name);
      el.setAttribute('aria-pressed', 'false');
      const binding = document.createElement('span');
      binding.className = 'kb-binding';
      el.append(binding);
      if (data.midi % 12 === 0) {
        const octave = document.createElement('span');
        octave.className = 'kb-octave';
        octave.textContent = data.name;
        el.append(octave);
      }
      labels.append(el);
      return {...data, el, binding, down: false, travel: 0};
    });
    container.append(labels);

    let renderer, scene, camera, raycaster, pointer, score, flatScore, letteringContext, letteringTexture;
    let raf = 0, lastFrame = 0;
    let paused = false;
    let yaw = homeView.yaw, elevation = homeView.elevation;
    const disposable = new Set();
    const meshes = [];

    function casePart(width, depth, height, x, y, z, color, radius, bevel) {
      const shape = new T.Shape();
      const w = width / 2, d = depth / 2, r = radius;
      shape.moveTo(-w + r, -d);
      shape.lineTo(w - r, -d);
      shape.quadraticCurveTo(w, -d, w, -d + r);
      shape.lineTo(w, d - r);
      shape.quadraticCurveTo(w, d, w - r, d);
      shape.lineTo(-w + r, d);
      shape.quadraticCurveTo(-w, d, -w, d - r);
      shape.lineTo(-w, -d + r);
      shape.quadraticCurveTo(-w, -d, -w + r, -d);
      const geometry = new T.ExtrudeGeometry(shape, {
        depth: height, bevelEnabled: true, bevelThickness: bevel,
        bevelSize: bevel, bevelSegments: 3, curveSegments: 5
      });
      geometry.rotateX(-Math.PI / 2);
      geometry.translate(0, -height / 2, 0);
      const material = new T.MeshStandardMaterial({color, roughness: .48, metalness: .18});
      const part = new T.Mesh(geometry, material);
      part.position.set(x, y, z);
      part.castShadow = true;
      part.receiveShadow = true;
      scene.add(part);
      meshes.push(part);
      disposable.add(geometry);
      disposable.add(material);
    }

    function buildCase() {
      casePart(.521, .192, .020, 0, -.022, .065, '#302f30', .006, .0018);
      casePart(.516, .189, .002, 0, -.032, .065, '#605c54', .005, .0006);
      casePart(.509, .183, .004, 0, -.035, .065, '#282826', .005, .001);
      casePart(.519, .032, .025, 0, -.0005, -.018, '#343538', .004, .0018);
      casePart(.494, .0028, .002, 0, .0102, -.0008, '#695349', .0008, .0003);
      for (const side of [-1, 1]) {
        casePart(.0115, .186, .027, side * .2541, -.0009, .066, '#353538', .0038, .0015);
      }

      // Diffuse contact shadow on the paper under the instrument.
      const image = document.createElement('canvas');
      image.width = 640; image.height = 320;
      const g = image.getContext('2d');
      for (const [blur, alpha, inset] of [[24,.18,55],[11,.19,65],[5,.13,71]]) {
        g.fillStyle = 'rgba(39,33,26,' + alpha + ')';
        g.filter = 'blur(' + blur + 'px)';
        g.fillRect(inset, 67, 640 - inset * 2, 179);
      }
      const map = new T.CanvasTexture(image);
      map.colorSpace = T.SRGBColorSpace;
      const geometry = new T.PlaneGeometry(.655, .327);
      const material = new T.MeshBasicMaterial({map, transparent:true, depthWrite:false});
      const shadow = new T.Mesh(geometry, material);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(.007, -.040, .059);
      shadow.renderOrder = -3;
      scene.add(shadow);
      [map, geometry, material].forEach(item => disposable.add(item));
    }

    function buildLettering() {
      const atlas = document.createElement('canvas');
      atlas.width = 1024;
      atlas.height = 640;
      letteringContext = atlas.getContext('2d');
      letteringTexture = new T.CanvasTexture(atlas);
      letteringTexture.colorSpace = T.SRGBColorSpace;
      letteringTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const material = new T.MeshBasicMaterial({map:letteringTexture, transparent:true, depthWrite:false,
        polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1});
      disposable.add(letteringTexture);
      disposable.add(material);
      keyList.forEach((key, index) => {
        const geometry = new T.PlaneGeometry(key.black ? .011 : .020, key.black ? .013 : .023);
        const uv = geometry.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(i, (index % 8 + uv.getX(i)) / 8, (4 - Math.floor(index / 8) + uv.getY(i)) / 5);
        }
        const ink = new T.Mesh(geometry, material);
        ink.rotation.x = -Math.PI / 2;
        ink.position.set(0, key.black ? .02445 : .01133, key.black ? .068 : .132);
        key.mesh.add(ink);
        key.ink = ink;
        disposable.add(geometry);
      });
    }

    function printLabels(mapping) {
      const g = letteringContext;
      if (!g) return;
      g.clearRect(0, 0, 1024, 640);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      keyList.forEach((key, index) => {
        const x = index % 8 * 128 + 64, y = Math.floor(index / 8) * 128;
        const root = key.midi % 12 === 0;
        g.fillStyle = key.black ? '#d8d9d9' : '#41433e';
        g.font = (key.black ? '70' : '50') + 'px Consolas, monospace';
        g.fillText(mapping.get(key.midi) || '', x, y + (root ? 44 : 64));
        if (root) {
          g.font = 'bold 31px Consolas, monospace';
          g.fillText(key.name, x, y + 93);
        }
      });
      letteringTexture.needsUpdate = true;
    }
    function build() {
      renderer = new T.WebGLRenderer({alpha: false, antialias: true, powerPreference: 'low-power'});
      renderer.domElement.className = 'kb-render';
      renderer.domElement.setAttribute('aria-hidden', 'true');
      container.prepend(renderer.domElement);
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.setClearColor(getComputedStyle(container).backgroundColor);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      scene = new T.Scene();
      camera = new T.PerspectiveCamera(32, 1, .01, 8);
      raycaster = new T.Raycaster();
      pointer = new T.Vector2();
      scene.add(new T.HemisphereLight(0xfffaf4, 0x8c8a8a, 1.2));
      const light = new T.DirectionalLight(0xfffaf1, 2.05);
      light.position.set(-.22,.8,.32);
      scene.add(light);
      const rim = new T.DirectionalLight(0xdae9ff, .85);
      rim.position.set(.2,.1,-.35);
      scene.add(rim);
      const {shapes, nodes} = readModel(T);
      shapes.forEach(g => disposable.add(g));
      const outlines = new Map();
      const flareCanvas = document.createElement('canvas');
      flareCanvas.width = flareCanvas.height = 96;
      const brush = flareCanvas.getContext('2d');
      const flare = brush.createRadialGradient(48,48,0,48,48,48);
      for (const [offset, alpha] of [[0,.98],[.09,.85],[.25,.45],[.55,.13],[1,0]]) {
        flare.addColorStop(offset, 'rgba(255,255,255,' + alpha + ')');
      }
      brush.fillStyle = flare;
      brush.fillRect(0,0,96,96);
      const flareMap = new T.CanvasTexture(flareCanvas);
      disposable.add(flareMap);
      for (const node of nodes) {
        const key = keyList[node.extras.midi - first];
        const mat = new T.MeshStandardMaterial({
          color: key.black ? '#262932' : '#e7e5db',
          metalness: key.black ? .26 : .05, roughness: key.black ? .30 : .37
        });
        const mesh = new T.Mesh(shapes[node.mesh], mat);
        mesh.position.fromArray(node.translation);
        mesh.userData.midi = key.midi;
        mesh.castShadow = key.black;
        mesh.receiveShadow = !key.black;
        scene.add(mesh);
        meshes.push(mesh);
        disposable.add(mat);
        key.mesh = mesh;
        key.tint = new T.Color();
        finishKey(mat, key);
        let footprint = outlines.get(node.mesh);
        if (!footprint) {
          footprint = outlineMap(T, mesh.geometry, key.black);
          footprint.plane = new T.PlaneGeometry(footprint.width, footprint.length);
          disposable.add(footprint.map);
          disposable.add(footprint.plane);
          outlines.set(node.mesh, footprint);
        }
        const rimMat = new T.MeshBasicMaterial({map:footprint.map, transparent:true, depthWrite:false, toneMapped:false});
        rimMat.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
            #include <map_fragment>
            float core = smoothstep(.84, .99, diffuseColor.a);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), .83 * core);
          `);
        };
        const glowMat = new T.SpriteMaterial({map:flareMap, transparent:true, depthWrite:false,
          blending:T.AdditiveBlending, toneMapped:false});
        rimMat.color = glowMat.color = key.tint;
        disposable.add(rimMat);
        disposable.add(glowMat);
        const outline = new T.Mesh(footprint.plane, rimMat);
        outline.rotation.x = -Math.PI / 2;
        outline.position.set(0, footprint.y + .00065, footprint.z);
        const aura = new T.Sprite(glowMat);
        aura.scale.set(.059,.044,1);
        aura.position.set(0,footprint.y + .006,.011);
        const lipGlow = new T.Sprite(glowMat);
        lipGlow.scale.set(key.black ? .023 : .036,.014,1);
        lipGlow.position.set(0,footprint.y,mesh.geometry.boundingBox.max.z);
        key.glow = new T.Group();
        key.glow.add(outline, aura, lipGlow);
        key.glow.visible = false;
        key.mesh.add(key.glow);
        key.glowMaterials = [rimMat, glowMat];
      }
      buildCase();
      buildLettering();
      score = window.ScoreStage.create(T, scene);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      light.castShadow = true;
      Object.assign(light.shadow.camera, {left:-.31,right:.31,top:.21,bottom:-.21,near:.01,far:2});
      light.shadow.camera.updateProjectionMatrix();
      light.shadow.mapSize.set(1024,512);
      light.shadow.bias = -.00016;
      light.shadow.normalBias = .00022;
      const canvas = renderer.domElement;
      canvas.addEventListener('webglcontextlost', e => {
        e.preventDefault();
        score.clear();
        useFlatKeyboard();
      });
      canvas.addEventListener('webglcontextrestored', () => {
        flatScore?.destroy();
        flatScore = null;
        renderer.shadowMap.needsUpdate = true;
        container.classList.remove('kb-fallback');
        resize();
      });
    }

    function useFlatKeyboard() {
      container.classList.add('kb-fallback');
      for (const key of keyList) key.el.style.left = (100 * key.x) + '%';
      flatScore ??= window.ScoreStage.createFlat(container, labels);
    }

    function setKeyColors() {
      keyList.forEach(key => {
        const t = key.x * (accents.length - 1);
        const i = Math.min(accents.length - 2, Math.floor(t));
        if (key.tint) {
          key.tint.set(accents[i]).lerp(new T.Color(accents[i+1]), t-i);
          key.el.style.setProperty('--key-accent', '#' + key.tint.getHexString());
        } else {
          key.el.style.setProperty('--key-accent', accents[Math.round(t)]);
        }
      });
      requestRender();
    }
    function draw(time) {
      raf = 0;
      if (paused) return;
      if (flatScore) {
        if (flatScore.update(time)) requestRender();
        return;
      }
      const dt = lastFrame ? Math.min(.10, (time-lastFrame)/1000) : 1/60;
      lastFrame = time;
      let moving = false;
      for (const key of keyList) {
        const target = +key.down;
        if (key.travel === target) continue;
        key.travel += (target-key.travel) * (1 - Math.exp(-dt * (key.down ? 39 : 25)));
        if (Math.abs(target-key.travel) < .002) key.travel = target;
        else moving = true;
        key.mesh.rotation.x = key.travel * .045;
        key.pressure.value = key.travel;
        key.glow.visible = key.travel > 0;
        for (const mat of key.glowMaterials) mat.opacity = Math.sqrt(key.travel) * .62;
        renderer.shadowMap.needsUpdate = true;
      }
      const trailsMoving = score.update(time);
      renderer.render(scene, camera);
      if (moving || trailsMoving) requestRender();
      else lastFrame = 0;
    }
    function requestRender() {
      if (!raf && !paused) raf = requestAnimationFrame(draw);
    }
    function frameView() {
      if (flatScore || !renderer || !camera) return;
      const width = Math.max(1, container.clientWidth), height = Math.max(1, container.clientHeight);
      camera.aspect = width / height;
      // Keep a natural product-camera focal length, even on a panoramic display.
      const tanHalfY = Math.min(.33, .49 / camera.aspect);
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(tanHalfY));
      const target = new T.Vector3(0, .012, .051);
      const direction = new T.Vector3(Math.sin(yaw) * Math.cos(elevation), Math.sin(elevation), Math.cos(yaw) * Math.cos(elevation));
      camera.position.copy(target).add(direction);
      camera.lookAt(target);
      const inverse = camera.quaternion.clone().invert();
      let distance = .12;
      // Fit the actual oblique footprint and the score in camera coordinates.
      function include(x, y, z, marginX, marginY) {
        const p = new T.Vector3(x, y, z).sub(target).applyQuaternion(inverse);
        distance = Math.max(distance, p.z + Math.abs(p.x) / (tanHalfY * camera.aspect * marginX),
          p.z + Math.abs(p.y) / (tanHalfY * marginY));
      }
      for (const x of [-.262,.262]) {
        for (const y of [-.038,.024]) {
          for (const z of [-.035,.164]) include(x,y,z, .90, .90);
        }
      }
      for (const x of [-.285,.285]) include(x, .107, -.073, .96, .94);
      camera.position.copy(target).addScaledVector(direction, distance);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      score.setView(camera);
      for (const key of keyList) {
        if (!key.ink) continue;
        const p = key.ink.getWorldPosition(new T.Vector3()).project(camera);
        key.el.style.left = (p.x + 1) * 50 + '%';
        key.el.style.top = (1 - p.y) * 50 + '%';
      }
      requestRender();
    }
    function resize() {
      if (flatScore) {
        flatScore.resize();
        requestRender();
        return;
      }
      if (!renderer) return;
      renderer.setSize(Math.max(1,container.clientWidth), Math.max(1,container.clientHeight), false);
      if (!container.classList.contains('kb-fallback')) frameView();
    }
    try {
      if (!T) throw new Error('Three.js unavailable');
      build();
    } catch (error) {
      console.warn('Using the lightweight piano renderer.', error.message);
      if (renderer) { renderer.domElement.remove(); renderer.dispose(); renderer = null; }
      useFlatKeyboard();
    }
    setKeyColors();
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    // Raycast the actual hinged keys, including the narrower, offset sharps.
    function hit(e) {
      const rect = container.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return null;
      if (renderer && !container.classList.contains('kb-fallback')) {
        pointer.set(x*2-1, 1-y*2);
        raycaster.setFromCamera(pointer, camera);
        const intersect = raycaster.intersectObjects(meshes,false)[0];
        return intersect?.object.userData.midi ?? null;
      }
      const panel = labels.getBoundingClientRect();
      const localX = (e.clientX - panel.left - labels.clientLeft) / labels.clientWidth;
      const localY = (e.clientY - panel.top - labels.clientTop) / labels.clientHeight;
      if (localX < 0 || localX > 1 || localY < 0 || localY > 1) return null;
      const black = localY < .63 && keyList.find(k => k.black && Math.abs(k.x-localX) < .28/21);
      return (black || keyList.find(k => !k.black && Math.abs(k.x-localX) <= .5/21))?.midi ?? null;
    }
    const touches = new Map();
    let orbit = null;
    const events = new AbortController();
    const listen = (el, type, fn) => el.addEventListener(type,fn,{signal:events.signal});
    function movePointer(e) {
      const old = touches.get(e.pointerId);
      const next = hit(e);
      if (old === next) return;
      const source = 'pointer-' + e.pointerId;
      if (old != null) onRelease(old,source);
      touches.set(e.pointerId,next);
      if (next != null) onPress(next,source);
    }
    function endPointer(e) {
      if (orbit?.id === e.pointerId) {
        orbit = null;
        container.classList.remove('kb-orbiting');
      }
      const midi = touches.get(e.pointerId);
      if (midi != null) onRelease(midi,'pointer-' + e.pointerId);
      touches.delete(e.pointerId);
    }
    listen(container,'pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      container.setPointerCapture(e.pointerId);
      if (renderer && !container.classList.contains('kb-fallback') && hit(e) === null) {
        if (!orbit) {
          orbit = {id:e.pointerId, x:e.clientX, y:e.clientY, yaw, elevation};
          container.classList.add('kb-orbiting');
        }
        return;
      }
      touches.set(e.pointerId,null);
      movePointer(e);
    });
    listen(container,'pointermove', e => {
      if (orbit?.id === e.pointerId) {
        const dx = (e.clientX - orbit.x) / Math.max(300, container.clientWidth);
        const dy = (e.clientY - orbit.y) / Math.max(240, container.clientHeight);
        yaw = T.MathUtils.clamp(orbit.yaw - dx * 2.8, -.85, .85);
        elevation = T.MathUtils.clamp(orbit.elevation + dy * 1.5, .33, 1.12);
        frameView();
      } else if (touches.has(e.pointerId)) movePointer(e);
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) listen(container,type,endPointer);
    listen(window,'blur', () => {
      if (orbit) endPointer({pointerId:orbit.id});
      for (const pointerId of touches.keys()) endPointer({pointerId});
    });

    // A single tab stop leads into the instrument. Arrow keys explore pitches
    // and Enter plays the focused note, leaving Space available for sustain.
    listen(labels,'keydown', e => {
      const key = keyList[Number(e.target.dataset.midi)-first];
      if (!key) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault(); e.stopPropagation();
        if (!e.repeat) onPress(key.midi,'focused-key');
      } else if (['ArrowRight','ArrowLeft','Home','End'].includes(e.code)) {
        e.preventDefault(); e.stopPropagation();
        const next = e.code === 'Home' ? 0 : e.code === 'End' ? count-1 :
          Math.max(0,Math.min(count-1,key.midi-first+(e.code === 'ArrowRight' ? 1 : -1)));
        key.el.tabIndex = -1;
        keyList[next].el.tabIndex = 0;
        keyList[next].el.focus();
      }
    });
    listen(labels,'keyup', e => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault(); e.stopPropagation();
        onRelease(Number(e.target.dataset.midi),'focused-key');
      }
    });
    listen(labels,'focusout', e => onRelease(Number(e.target.dataset.midi),'focused-key'));
    listen(labels,'click', e => {
      const el = e.target.closest('button');
      // Assistive technology may issue a click without a lower-level key event.
      if (el && e.detail === 0) {
        const midi = Number(el.dataset.midi);
        const source = 'assistive-' + midi;
        onPress(midi,source);
        window.setTimeout(() => onRelease(midi,source),170);
      }
    });
    return {
      beginTrail(midi) {
        const key = keyList[midi-first];
        if (!key || paused) return;
        const strike = flatScore ? flatScore.noteOn(midi, key.x) : score.noteOn(midi, key.mesh.position.x);
        requestRender();
        return strike;
      },
      endTrail(strike) {
        (flatScore || score).noteOff(strike);
        requestRender();
      },
      setActive(midi,value) {
        const key = keyList[midi-first];
        if (!key || key.down === Boolean(value)) return;
        key.down = Boolean(value);
        if (key.down && key.mesh) key.travel = Math.max(.42, key.travel);
        key.el.classList.toggle('kb-down',key.down);
        key.el.setAttribute('aria-pressed',String(key.down));
        requestRender();
      },
      refreshTheme() {
        renderer?.setClearColor(getComputedStyle(container).backgroundColor);
        score?.refreshTheme();
        flatScore?.refreshTheme();
        requestRender();
      },
      setMapping(mapping) {
        for (const key of keyList) {
          const label = mapping.get(key.midi) || '';
          key.binding.textContent = label;
          key.el.setAttribute('aria-label', key.name + (label ? ', laptop key '+label : ''));
          key.el.title = key.name + (label ? ' · '+label : '');
        }
        printLabels(mapping);
        requestRender();
      },
      rotateView(direction) {
        if (!renderer) return;
        yaw = T.MathUtils.clamp(yaw + direction * .20, -.85, .85);
        frameView();
      },
      resetView() {
        yaw = homeView.yaw;
        elevation = homeView.elevation;
        frameView();
      },
      setPaused(value) {
        paused = Boolean(value);
        if (paused) {
          cancelAnimationFrame(raf);
          raf = 0;
          lastFrame = 0;
          score?.clear();
          flatScore?.clear();
          if (renderer) renderer.shadowMap.needsUpdate = true;
          for (const key of keyList) {
            if (key.down || !key.mesh) continue;
            key.travel = 0;
            key.mesh.rotation.x = 0;
            key.pressure.value = 0;
            key.glow.visible = false;
          }
        } else requestRender();
      },
      resize,
      destroy() {
        for (const id of touches.keys()) endPointer({pointerId:id});
        events.abort();
        observer.disconnect();
        cancelAnimationFrame(raf);
        score?.destroy();
        flatScore?.destroy();
        disposable.forEach(item => item.dispose());
        renderer?.dispose();
        renderer?.domElement.remove();
        labels.remove();
        container.classList.remove('kb-instrument','kb-fallback');
      }
    };
  }
  window.PianoKeyboard = {create};
})();
