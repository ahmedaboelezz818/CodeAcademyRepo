/* ==========================================================================
   Code Academy — real 3D hero (lazy, isolated, disposable)
   - Three.js is loaded only when a hero exists and WebGL is available.
   - The scene pauses off-screen / in background tabs and disposes with the DOM.
   - Falls back silently to the existing CSS hero when WebGL or the CDN fails.
   ========================================================================== */
window.CA = window.CA || {};

(function () {
  "use strict";

  const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
  const reduceQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const fineQuery = window.matchMedia ? window.matchMedia("(hover: hover) and (pointer: fine)") : null;
  const instances = new Map();
  let threePromise = null;
  let scanQueued = false;
  let observer = null;

  function isSmall() { return window.innerWidth < 760; }
  function reduced() { return !!reduceQuery?.matches; }

  function supportsWebGL() {
    try {
      const c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch (error) {
      return false;
    }
  }

  function loadThree() {
    if (!threePromise) threePromise = import(THREE_URL);
    return threePromise;
  }

  function buildChips() {
    const layer = document.createElement("div");
    layer.className = "hero-float-layer";
    layer.setAttribute("aria-hidden", "true");
    ["{ }", "</>", "AI", "DB", "0x1F", "=>"].forEach(function (label) {
      const chip = document.createElement("span");
      chip.className = "hero-float-chip";
      chip.textContent = label;
      layer.appendChild(chip);
    });
    return layer;
  }

  function addFloating(group, mesh, baseY, amp, speed, phase) {
    group.add(mesh);
    return { mesh: mesh, baseY: baseY, amp: amp, speed: speed, phase: phase };
  }

  function setup(THREE, inst) {
    const { hero, canvas, chips } = inst;
    const rect = hero.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const small = isSmall();

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        alpha: true,
        antialias: !small,
        powerPreference: "high-performance"
      });
    } catch (error) {
      fail(inst);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.6));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0, 8);
    camera.lookAt(0, 0, 0);

    const group = new THREE.Group();
    scene.add(group);

    const floats = [];

    /* wireframe icosahedron — "structure" */
    const ico = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.02, small ? 0 : 1),
      new THREE.MeshBasicMaterial({ color: 0x06d6a0, wireframe: true, transparent: true, opacity: 0.42 })
    );
    ico.position.set(-2.4, 1.05, 0);
    floats.push(addFloating(group, ico, 1.05, 0.16, 0.8, 0));

    /* torus knot — "algorithms" */
    const knot = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.5, 0.15, small ? 56 : 84, small ? 8 : 12, 2, 3),
      new THREE.MeshStandardMaterial({
        color: 0x0b5b4b, metalness: 0.72, roughness: 0.28,
        emissive: 0x00e5ff, emissiveIntensity: 0.28
      })
    );
    knot.position.set(2.25, 0.85, -0.2);
    floats.push(addFloating(group, knot, 0.85, 0.12, 0.65, 1.7));

    /* octahedron — "data" */
    const octa = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.52, 0),
      new THREE.MeshStandardMaterial({
        color: 0x0a3b31, metalness: 0.5, roughness: 0.34,
        emissive: 0x06d6a0, emissiveIntensity: 0.3
      })
    );
    octa.position.set(1.35, -1.35, -0.5);
    floats.push(addFloating(group, octa, -1.35, 0.14, 0.9, 3.2));

    /* instanced small cubes — "tokens" */
    const cubeCount = small ? 7 : 14;
    const cubes = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.15, 0.15, 0.15),
      new THREE.MeshStandardMaterial({ color: 0x0e4a3c, metalness: 0.55, roughness: 0.35, emissive: 0x06d6a0, emissiveIntensity: 0.22 }),
      cubeCount
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < cubeCount; i++) {
      const angle = (i / cubeCount) * Math.PI * 2;
      const radius = 2.1 + (i % 3) * 0.42;
      dummy.position.set(Math.cos(angle) * radius, Math.sin(angle * 1.7) * 1.4, -1.2 - (i % 4) * 0.35);
      dummy.rotation.set(angle, angle * 0.6, angle * 0.3);
      dummy.updateMatrix();
      cubes.setMatrixAt(i, dummy.matrix);
    }
    cubes.instanceMatrix.needsUpdate = true;
    group.add(cubes);

    /* orbit ring */
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.55, 0.008, 6, small ? 80 : 140),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.2 })
    );
    ring.rotation.x = Math.PI / 2.35;
    ring.rotation.z = 0.3;
    group.add(ring);

    /* particles */
    const particleCount = small ? 110 : 220;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 9;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 5.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 5 - 1;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particles = new THREE.Points(
      particleGeo,
      new THREE.PointsMaterial({
        color: 0x06d6a0, size: 0.026, transparent: true, opacity: 0.55,
        depthWrite: false, blending: THREE.AdditiveBlending
      })
    );
    group.add(particles);

    /* lighting */
    scene.add(new THREE.AmbientLight(0x9ad9c8, 0.72));
    const key = new THREE.PointLight(0x06d6a0, 26, 24, 2);
    key.position.set(3.4, 3.2, 4.2);
    scene.add(key);
    const rim = new THREE.PointLight(0x00e5ff, 18, 22, 2);
    rim.position.set(-4.2, -2.2, 3.2);
    scene.add(rim);
    const top = new THREE.DirectionalLight(0xffffff, 0.55);
    top.position.set(0, 5, 3);
    scene.add(top);

    const pointer = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    const clock = new THREE.Clock();
    let time = 0;

    function onPointerMove(event) {
      if (!fineQuery?.matches) return;
      const r = hero.getBoundingClientRect();
      target.x = ((event.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
      target.y = ((event.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
    }
    function onPointerLeave() { target.x = 0; target.y = 0; }

    function resize() {
      const r = hero.getBoundingClientRect();
      const w = Math.max(1, r.width);
      const h = Math.max(1, r.height);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    function frame() {
      if (!inst.running) return;
      inst.raf = requestAnimationFrame(frame);
      const dt = Math.min(clock.getDelta(), 0.05);
      time += dt;

      pointer.x += (target.x - pointer.x) * 0.055;
      pointer.y += (target.y - pointer.y) * 0.055;

      group.rotation.y = time * 0.065 + pointer.x * 0.2;
      group.rotation.x = pointer.y * 0.1 + Math.sin(time * 0.24) * 0.018;
      camera.position.x = pointer.x * 0.42;
      camera.position.y = -pointer.y * 0.28;
      camera.lookAt(0, 0, 0);

      for (const item of floats) {
        item.mesh.position.y = item.baseY + Math.sin(time * item.speed + item.phase) * item.amp;
        item.mesh.rotation.x += dt * 0.16;
        item.mesh.rotation.y += dt * 0.22;
      }
      cubes.rotation.y = time * 0.045;
      particles.rotation.y = time * 0.012;
      ring.rotation.z = 0.3 + time * 0.03;

      renderer.render(scene, camera);
    }

    function start() {
      if (inst.running || reduced()) return;
      inst.running = true;
      clock.start();
      frame();
    }
    function stop() {
      inst.running = false;
      if (inst.raf) cancelAnimationFrame(inst.raf);
      inst.raf = 0;
    }

    inst.scene = scene;
    inst.renderer = renderer;
    inst.disposeScene = function () {
      stop();
      scene.traverse(function (obj) {
        if (obj.geometry) obj.geometry.dispose();
        const material = obj.material;
        if (!material) return;
        if (Array.isArray(material)) material.forEach(function (m) { m.dispose(); });
        else material.dispose();
      });
      renderer.dispose();
    };

    /* pause when off-screen / hidden */
    let visible = true;
    if ("IntersectionObserver" in window) {
      inst.io = new IntersectionObserver(function (entries) {
        visible = !!entries[0]?.isIntersecting;
        inst.visible = visible;
        if (visible && !document.hidden) start();
        else stop();
      }, { threshold: 0.05 });
      inst.io.observe(hero);
    }
    inst.onVisibility = function () {
      if (document.hidden) stop();
      else if (visible) start();
    };
    document.addEventListener("visibilitychange", inst.onVisibility);

    /* resize */
    if ("ResizeObserver" in window) {
      inst.ro = new ResizeObserver(resize);
      inst.ro.observe(hero);
    } else {
      inst.onResize = resize;
      window.addEventListener("resize", inst.onResize);
    }

    if (fineQuery?.matches) {
      hero.addEventListener("pointermove", onPointerMove, { passive: true });
      hero.addEventListener("pointerleave", onPointerLeave, { passive: true });
    }
    inst.onPointerMove = onPointerMove;
    inst.onPointerLeave = onPointerLeave;

    renderer.render(scene, camera);
    hero.classList.add("hero-3d-ready");
    start();
  }

  function fail(inst) {
    const { hero, canvas, chips } = inst;
    if (inst.io) inst.io.disconnect();
    if (inst.ro) inst.ro.disconnect();
    if (inst.onVisibility) document.removeEventListener("visibilitychange", inst.onVisibility);
    if (inst.onResize) window.removeEventListener("resize", inst.onResize);
    hero.classList.remove("hero-3d-ready");
    hero.classList.add("hero-3d-fallback");
    if (canvas) canvas.remove();
    if (chips) chips.remove();
    instances.delete(hero);
  }

  function dispose(inst) {
    const { hero, canvas, chips } = inst;
    if (inst.running) {
      inst.running = false;
      if (inst.raf) cancelAnimationFrame(inst.raf);
      inst.raf = 0;
    }
    if (inst.io) inst.io.disconnect();
    if (inst.ro) inst.ro.disconnect();
    if (inst.onVisibility) document.removeEventListener("visibilitychange", inst.onVisibility);
    if (inst.onResize) window.removeEventListener("resize", inst.onResize);
    if (inst.onPointerMove) hero.removeEventListener("pointermove", inst.onPointerMove);
    if (inst.onPointerLeave) hero.removeEventListener("pointerleave", inst.onPointerLeave);
    if (inst.disposeScene) inst.disposeScene();
    if (canvas) canvas.remove();
    if (chips) chips.remove();
    hero.classList.remove("hero-3d-ready");
    hero.removeAttribute("data-three-mounted");
    instances.delete(hero);
  }

  function mount(hero) {
    if (!hero || instances.has(hero) || hero.dataset.threeMounted === "1") return;
    hero.dataset.threeMounted = "1";

    if (reduced() || !supportsWebGL()) {
      hero.classList.add("hero-3d-fallback");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.className = "hero-3d-canvas";
    canvas.setAttribute("aria-hidden", "true");
    const chips = buildChips();

    hero.prepend(canvas);
    hero.prepend(chips);

    const inst = {
      hero: hero, canvas: canvas, chips: chips,
      running: false, raf: 0, visible: true, time: 0
    };
    instances.set(hero, inst);

    loadThree()
      .then(function (THREE) {
        if (!hero.isConnected) { dispose(inst); return; }
        setup(THREE, inst);
      })
      .catch(function (error) {
        console.warn("3D hero unavailable, using CSS fallback.", error);
        fail(inst);
      });
  }

  function scan() {
    const heroes = document.querySelectorAll(".welcome-hero, [data-three-hero]");
    heroes.forEach(function (hero) { mount(hero); });
    instances.forEach(function (inst, hero) {
      if (!hero.isConnected) dispose(inst);
    });
  }

  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(function () { scanQueued = false; scan(); });
  }

  function init() {
    scan();
    const root = document.getElementById("view") || document.body;
    if ("MutationObserver" in window) {
      observer = new MutationObserver(queueScan);
      observer.observe(root, { childList: true, subtree: true });
    }
    window.addEventListener("hashchange", queueScan);
    window.addEventListener("pagehide", function () {
      instances.forEach(function (inst) { dispose(inst); });
    }, { once: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.CA.threeHero = {
    refresh: queueScan,
    dispose: function () { instances.forEach(function (inst) { dispose(inst); }); },
    VERSION: "1.0"
  };
})();
