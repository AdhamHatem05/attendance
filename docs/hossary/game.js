/* Hossary Square - 3D driving game. Classic script: expects window.THREE and window.HT_TEXTURES. */
(function () {
  'use strict';
  var TX = window.HT_TEXTURES || {};

  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function damp(cur, target, rate, dt) { var f = 1 - Math.exp(-rate * Math.min(Math.max(dt, 0), 0.1)); return cur + (target - cur) * f; }

  var STREET_HALF = 11;          // main street half width
  var PLAZA_X = 72, PLAZA_Z = 50; // square paved area half extents
  var WORLD_Z = 215;

  function start(canvas, opts) {
    opts = opts || {};
    var isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    var quality = opts.quality || (isTouch ? 'mobile' : 'desktop');

    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: quality !== 'mobile', powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'mobile' ? 1.6 : 2));
    renderer.setClearColor(0xcfe0ec, 1);

    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xd3e2ee, 150, 520);

    var camera = new THREE.PerspectiveCamera(66, 1, 0.3, 900);
    camera.position.set(0, 6, -18);

    // ---------------- lights ----------------
    var hemi = new THREE.HemisphereLight(0xdff0ff, 0x8d8674, 1.15);
    scene.add(hemi);
    var sun = new THREE.DirectionalLight(0xfff2d8, 1.35);
    sun.position.set(-90, 130, 70);
    scene.add(sun);
    var amb = new THREE.AmbientLight(0xffffff, 0.25);
    scene.add(amb);

    // ---------------- texture helpers ----------------
    var loader = new THREE.TextureLoader();
    var texCache = {};
    var maxAniso = renderer.capabilities.getMaxAnisotropy ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;

    function tex(name, rx, ry) {
      if (!TX[name]) return null;
      var key = name + '_' + rx + '_' + ry;
      if (texCache[key]) return texCache[key];
      var t = loader.load(TX[name]);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.anisotropy = maxAniso;
      if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
      texCache[key] = t;
      return t;
    }
    function plainTex(name) {
      if (!TX[name]) return null;
      if (texCache[name]) return texCache[name];
      var t = loader.load(TX[name]);
      t.anisotropy = maxAniso;
      if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
      texCache[name] = t;
      return t;
    }

    // ---------------- procedural textures ----------------
    function canvasTex(w, h, draw) {
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var ctx = c.getContext('2d'); draw(ctx, w, h);
      var t = new THREE.CanvasTexture(c);
      if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
      return t;
    }

    var roadTex = canvasTex(256, 256, function (ctx, w, h) {
      ctx.fillStyle = '#3b3f45'; ctx.fillRect(0, 0, w, h);
      var rnd = mulberry32(7);
      for (var i = 0; i < 2600; i++) {
        var g = 40 + Math.floor(rnd() * 32);
        ctx.fillStyle = 'rgba(' + g + ',' + g + ',' + (g + 4) + ',0.55)';
        ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 3, 2 + rnd() * 3);
      }
    });
    roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(40, 40);

    var paveTex = canvasTex(128, 128, function (ctx, w, h) {
      ctx.fillStyle = '#b9b2a4'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(120,114,104,0.55)'; ctx.lineWidth = 2;
      for (var x = 0; x <= w; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (var y = 0; y <= h; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    });
    paveTex.wrapS = paveTex.wrapT = THREE.RepeatWrapping;
    paveTex.repeat.set(26, 26);

    var grassTex = canvasTex(128, 128, function (ctx, w, h) {
      ctx.fillStyle = '#4d7a3d'; ctx.fillRect(0, 0, w, h);
      var rnd = mulberry32(11);
      for (var i = 0; i < 1400; i++) {
        var g = 90 + Math.floor(rnd() * 60);
        ctx.fillStyle = 'rgba(' + Math.floor(g * 0.55) + ',' + g + ',' + Math.floor(g * 0.42) + ',0.75)';
        ctx.fillRect(rnd() * w, rnd() * h, 3, 3);
      }
    });
    grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
    grassTex.repeat.set(10, 10);

    var domeTex = canvasTex(512, 256, function (ctx, w, h) {
      ctx.fillStyle = '#e3d3ac'; ctx.fillRect(0, 0, w, h);
      var n = 44;
      for (var i = 0; i < n; i++) {
        var x = i * w / n;
        ctx.fillStyle = i % 2 ? 'rgba(198,180,142,0.30)' : 'rgba(246,236,213,0.26)';
        ctx.fillRect(x, 0, w / n * 0.55, h);
      }
      ctx.strokeStyle = 'rgba(180,158,116,0.28)'; ctx.lineWidth = 2;
      for (var y = h * 0.25; y < h; y += h * 0.25) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    });

    var skyTex = canvasTex(16, 256, function (ctx, w, h) {
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#4f9ed6'); g.addColorStop(0.45, '#9ecdea'); g.addColorStop(0.72, '#d9e9f2'); g.addColorStop(1, '#efe4cf');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    });

    function textTex(text, bg, fg, w, h, size) {
      return canvasTex(w, h, function (ctx) {
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.fillStyle = fg;
        ctx.font = '700 ' + size + 'px "Noto Naskh Arabic","Segoe UI",Tahoma,Arial,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.direction = 'rtl';
        ctx.fillText(text, w / 2, h / 2 + 2);
      });
    }

    // ---------------- sky ----------------
    var sky = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
    scene.add(sky);

    // ---------------- world containers ----------------
    var colliders = [];   // {x1,x2,z1,z2}
    var obstacles = [];   // {x,z,r}
    var mapRects = [];    // for minimap {x1,x2,z1,z2,kind}

    function addBox(x1, x2, z1, z2) { colliders.push({ x1: x1, x2: x2, z1: z1, z2: z2 }); }

    // ground
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({ color: 0xa89f8d }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; scene.add(ground);

    // asphalt: plaza + street strips
    var roadMat = new THREE.MeshLambertMaterial({ map: roadTex });
    var plaza = new THREE.Mesh(new THREE.PlaneGeometry(PLAZA_X * 2, PLAZA_Z * 2), roadMat);
    plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.01; scene.add(plaza);
    var stripLen = WORLD_Z - PLAZA_Z;
    [-1, 1].forEach(function (s) {
      var strip = new THREE.Mesh(new THREE.PlaneGeometry(STREET_HALF * 2, stripLen), roadMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.011, s * (PLAZA_Z + stripLen / 2));
      scene.add(strip);
    });
    // east side street
    var side = new THREE.Mesh(new THREE.PlaneGeometry(120, 13), roadMat);
    side.rotation.x = -Math.PI / 2; side.position.set(11 + 60, 0.012, 42); scene.add(side);

    // sidewalks (flat paving)
    var paveMat = new THREE.MeshLambertMaterial({ map: paveTex });
    function sidewalk(x1, x2, z1, z2) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), paveMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set((x1 + x2) / 2, 0.02, (z1 + z2) / 2);
      scene.add(m);
    }
    sidewalk(11, 15, -WORLD_Z, -PLAZA_Z); sidewalk(-15, -11, -WORLD_Z, -PLAZA_Z);
    sidewalk(11, 15, PLAZA_Z, WORLD_Z); sidewalk(-15, -11, PLAZA_Z, WORLD_Z);
    sidewalk(11, 72, -PLAZA_Z, -PLAZA_Z + 4); sidewalk(11, 72, PLAZA_Z - 4, PLAZA_Z);
    sidewalk(-72, -11, -PLAZA_Z, -PLAZA_Z + 4); sidewalk(-72, -11, PLAZA_Z - 4, PLAZA_Z);

    // lane markings (instanced dashes)
    (function () {
      var dashGeo = new THREE.PlaneGeometry(0.35, 3.2);
      var dashMat = new THREE.MeshBasicMaterial({ color: 0xe8e3d4 });
      var list = [];
      for (var z = -WORLD_Z + 4; z < WORLD_Z; z += 9) {
        if (Math.abs(z) < PLAZA_Z + 6) continue;
        list.push(z);
      }
      var inst = new THREE.InstancedMesh(dashGeo, dashMat, list.length * 2);
      var m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), sc = new THREE.Vector3(1, 1, 1);
      list.forEach(function (z, i) {
        m.compose(new THREE.Vector3(-5.6, 0.03, z), q, sc); inst.setMatrixAt(i * 2, m);
        m.compose(new THREE.Vector3(5.6, 0.03, z), q, sc); inst.setMatrixAt(i * 2 + 1, m);
      });
      scene.add(inst);
    })();

    // crosswalks near the square
    (function () {
      var geo = new THREE.PlaneGeometry(1.1, 5.2);
      var mat = new THREE.MeshBasicMaterial({ color: 0xefeade });
      var spots = [];
      [-1, 1].forEach(function (s) {
        for (var i = 0; i < 7; i++) spots.push([-9 + i * 3, s * (PLAZA_Z - 3)]);
      });
      var inst = new THREE.InstancedMesh(geo, mat, spots.length);
      var m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), sc = new THREE.Vector3(1, 1, 1);
      spots.forEach(function (p, i) { m.compose(new THREE.Vector3(p[0], 0.03, p[1]), q, sc); inst.setMatrixAt(i, m); });
      scene.add(inst);
    })();

    // planted median down the boulevard
    (function () {
      var kerbMat = new THREE.MeshLambertMaterial({ color: 0xc9c3b4 });
      var midGrass = new THREE.MeshLambertMaterial({ map: grassTex });
      [-1, 1].forEach(function (sgn) {
        var z1 = sgn > 0 ? PLAZA_Z + 6 : -WORLD_Z + 6;
        var z2 = sgn > 0 ? WORLD_Z - 6 : -PLAZA_Z - 6;
        var len = z2 - z1;
        var kerb = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.22, len), kerbMat);
        kerb.position.set(0, 0.11, (z1 + z2) / 2); scene.add(kerb);
        var g = new THREE.Mesh(new THREE.PlaneGeometry(3.4, len - 0.6), midGrass);
        g.rotation.x = -Math.PI / 2; g.position.set(0, 0.23, (z1 + z2) / 2); scene.add(g);
      });
    })();

    // roundabout island
    var ISLAND_R = 10.5;
    (function () {
      var curb = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_R + 0.7, ISLAND_R + 0.7, 0.34, 40), new THREE.MeshLambertMaterial({ color: 0xc9c3b4 }));
      curb.position.set(0, 0.17, 0); scene.add(curb);
      var island = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R, 0.42, 40), new THREE.MeshLambertMaterial({ map: grassTex }));
      island.position.set(0, 0.21, 0); scene.add(island);
      obstacles.push({ x: 0, z: 0, r: ISLAND_R + 0.7 });
    })();

    // ---------------- city blocks ----------------
    var FACADES = ['facadeCorner', 'facadeModern', 'facadeYellow', 'facadeTan', 'facadeBeige', 'facadeModern2', 'facadeCorner', 'facadeYellow'];
    // how much real building each photo crop covers, in metres
    var FACADE_UNIT = { facadeCorner: [26, 14], facadeModern: [26, 15], facadeModern2: [22, 16], facadeYellow: [26, 14], facadeTan: [24, 15], facadeBeige: [24, 16], glass: [10, 16] };
    var buildMatCache = {};
    function facadeMat(name, w, h, tint) {
      var u = FACADE_UNIT[name] || [34, 24];
      var rx = clamp(w / u[0], 1, 3), ry = clamp(h / u[1], 1, 3);
      rx = Math.round(rx * 4) / 4; ry = Math.round(ry * 4) / 4;
      var key = name + '_' + rx + '_' + ry + '_' + tint;
      if (buildMatCache[key]) return buildMatCache[key];
      var t = tex(name, rx, ry);
      var mat = new THREE.MeshLambertMaterial({ map: t, color: tint });
      buildMatCache[key] = mat;
      return mat;
    }
    var roofMat = new THREE.MeshLambertMaterial({ color: 0xb0a48f });
    var TINTS = [0xffffff, 0xf3ece0, 0xece4d6, 0xf7efe0, 0xe6ddcd];

    function addBuilding(cx, cz, w, d, h, facade, opts) {
      opts = opts || {};
      var tint = opts.tint || TINTS[Math.floor(Math.random() * 0)];
      var front = facadeMat(facade, d, h, tint);   // street-facing face spans the z length
      var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), front);
      mesh.position.set(cx, h / 2, cz);
      scene.add(mesh);
      addBox(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2);
      mapRects.push({ x1: cx - w / 2, x2: cx + w / 2, z1: cz - d / 2, z2: cz + d / 2, kind: 'b' });

      // ground-floor shopfront band on the street-facing side
      if (!opts.noShops) {
        var bandW = Math.min(w, d) - 0.4;
        var faceIsX = opts.faceAxis === 'x';
        var shopTex = tex('shops', clamp(bandW / 45, 0.5, 2), 0.75);
        var band = new THREE.Mesh(new THREE.PlaneGeometry(bandW, 4.2), new THREE.MeshLambertMaterial({ map: shopTex }));
        if (faceIsX) {
          band.position.set(cx + (opts.faceDir || 1) * (w / 2 + 0.06), 2.15, cz);
          band.rotation.y = (opts.faceDir || 1) > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          band.position.set(cx, 2.15, cz + (opts.faceDir || 1) * (d / 2 + 0.06));
          if ((opts.faceDir || 1) < 0) band.rotation.y = Math.PI;
        }
        scene.add(band);
        // sign board
        if (Math.random() < 0.55) {
          var signW = bandW * 0.9;
          var st = tex('signs', clamp(signW / 30, 0.5, 2), 0.85);
          var sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, 1.5), new THREE.MeshLambertMaterial({ map: st }));
          sign.position.copy(band.position); sign.position.y = 5.1;
          sign.rotation.copy(band.rotation);
          scene.add(sign);
        }
      }
      return mesh;
    }

    var rnd = mulberry32(20261227);
    function rowOfBuildings(sideSign, zFrom, zTo, innerX) {
      var z = zFrom;
      while (z < zTo - 14) {
        var w = 18 + rnd() * 16;
        if (z + w > zTo) break;
        var d = 16 + rnd() * 12;
        var h = 11 + rnd() * 18;
        var facade = FACADES[Math.floor(rnd() * FACADES.length)];
        var cx = sideSign * (innerX + d / 2);
        addBuilding(cx, z + w / 2, d, w, h, facade, { faceAxis: 'x', faceDir: -sideSign, tint: TINTS[Math.floor(rnd() * TINTS.length)] });
        z += w + 4 + rnd() * 5;
      }
    }
    // east side (right of street) - leave the mosque plot clear
    rowOfBuildings(1, -WORLD_Z + 6, -PLAZA_Z - 6, 15);
    rowOfBuildings(1, PLAZA_Z + 58, WORLD_Z - 6, 15);
    rowOfBuildings(-1, -WORLD_Z + 6, WORLD_Z - 6, 15);

    // buildings behind the mosque, facing the side street
    (function () {
      var z = -PLAZA_Z - 2;
      while (z < PLAZA_Z + 2) { z += 1; }
      addBuilding(58, PLAZA_Z + 26, 60, 26, 16, 'facadeModern', { faceAxis: 'z', faceDir: -1, tint: 0xf3ece0 });
      addBuilding(112, 0, 30, 70, 18, 'facadeYellow', { faceAxis: 'x', faceDir: -1, tint: 0xffffff });
      addBuilding(112, -80, 30, 60, 14, 'blocks', { faceAxis: 'x', faceDir: -1 });
    })();

    // distant skyline blocks
    (function () {
      for (var i = 0; i < 26; i++) {
        var ang = rnd() * Math.PI * 2, dist = 210 + rnd() * 190;
        var x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
        if (Math.abs(x) < 60 && Math.abs(z) < 240) continue;
        var w = 20 + rnd() * 26, d = 20 + rnd() * 26, h = 14 + rnd() * 26;
        var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ map: tex('facadeTan', 2, 2), color: 0xdfd8ca }));
        mesh.position.set(x, h / 2, z); scene.add(mesh);
      }
    })();

    // ---------------- the Hossary mosque (single landmark) ----------------
    (function () {
      var g = new THREE.Group();
      var MX = 52, MZ = 0;
      var cream = new THREE.MeshLambertMaterial({ color: 0xefe2c4 });
      var trim = new THREE.MeshLambertMaterial({ color: 0xd8c69c });

      var wallFront = new THREE.MeshLambertMaterial({ map: tex('mosqueFront', 1, 1) });
      var wallSide = new THREE.MeshLambertMaterial({ map: tex('mosqueSide', 1, 1) });

      var base = new THREE.Mesh(new THREE.BoxGeometry(26, 13, 36), [wallFront, wallFront, cream, cream, wallSide, wallSide]);
      base.position.set(MX, 6.5, MZ);
      g.add(base);

      // drum + main dome
      var drum = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 9.6, 3.2, 32), cream);
      drum.position.set(MX, 15.4, MZ); g.add(drum);
      var domeGeo = new THREE.SphereGeometry(9.4, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2);
      var dome = new THREE.Mesh(domeGeo, new THREE.MeshLambertMaterial({ map: domeTex }));
      dome.scale.y = 1.18; dome.position.set(MX, 17.0, MZ); g.add(dome);
      // dome finial
      var finial = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 3.4, 8), trim);
      finial.position.set(MX, 28.6, MZ); g.add(finial);
      var cres = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.17, 8, 14, Math.PI * 1.35), trim);
      cres.position.set(MX, 30.8, MZ); cres.rotation.y = Math.PI / 2; g.add(cres);

      // corner half domes
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (c) {
        var cd = new THREE.Mesh(new THREE.SphereGeometry(4.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ map: domeTex }));
        cd.scale.y = 0.95;
        cd.position.set(MX + c[0] * 9.2, 13.2, MZ + c[1] * 13.4);
        g.add(cd);
      });

      // entrance porch facing the square (west)
      var porch = new THREE.Mesh(new THREE.BoxGeometry(4, 10, 14), [wallFront, wallFront, cream, cream, cream, cream]);
      porch.position.set(MX - 14.5, 5, MZ + 2); g.add(porch);
      var porchTop = new THREE.Mesh(new THREE.SphereGeometry(5.4, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ map: domeTex }));
      porchTop.scale.y = 0.8; porchTop.position.set(MX - 14.5, 10, MZ + 2); g.add(porchTop);

      // crenellations along the roof
      (function () {
        var geo = new THREE.BoxGeometry(1.1, 1.5, 1.1);
        var list = [];
        for (var z = -17; z <= 17; z += 3) { list.push([MX - 12.8, z]); list.push([MX + 12.8, z]); }
        for (var x = -12; x <= 12; x += 3) { list.push([MX + x, MZ - 17.8]); list.push([MX + x, MZ + 17.8]); }
        var inst = new THREE.InstancedMesh(geo, cream, list.length);
        var m = new THREE.Matrix4();
        list.forEach(function (p, i) { m.makeTranslation(p[0], 13.7, p[1]); inst.setMatrixAt(i, m); });
        g.add(inst);
      })();

      // minaret (one, on the north-west corner as in the photos)
      var mInX = MX - 12, mInZ = MZ - 15;
      var mBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 11, 4.4), trim);
      mBase.position.set(mInX, 5.5, mInZ); g.add(mBase);
      var shaftMat = new THREE.MeshLambertMaterial({ color: 0xf0e4c8 });
      var shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.75, 21, 8), shaftMat);
      shaft.position.set(mInX, 21.5, mInZ); g.add(shaft);
      [12.5, 21, 29].forEach(function (y, i) {
        var r = 3.1 - i * 0.35;
        var balc = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, 0.55, 12), trim);
        balc.position.set(mInX, y, mInZ); g.add(balc);
        var rail = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.05, r + 0.05, 0.7, 12, 1, true), new THREE.MeshLambertMaterial({ color: 0xd9c8a2, side: THREE.DoubleSide }));
        rail.position.set(mInX, y + 0.62, mInZ); g.add(rail);
      });
      var mTop = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.3, 5, 8), shaftMat);
      mTop.position.set(mInX, 33.5, mInZ); g.add(mTop);
      var mDome = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6f8f7a }));
      mDome.scale.y = 1.25; mDome.position.set(mInX, 36, mInZ); g.add(mDome);
      var mFin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 2.2, 6), trim);
      mFin.position.set(mInX, 39.4, mInZ); g.add(mFin);
      var mCres = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.1, 6, 12, Math.PI * 1.3), trim);
      mCres.position.set(mInX, 40.6, mInZ); mCres.rotation.y = Math.PI / 2; g.add(mCres);

      // name board by the entrance
      var board = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.4), new THREE.MeshLambertMaterial({ map: textTex('مسجد الحصري', '#f7f3e8', '#1f5c3a', 512, 128, 74) }));
      board.position.set(MX - 17.2, 4.2, MZ + 2); board.rotation.y = -Math.PI / 2;
      g.add(board);

      scene.add(g);
      addBox(MX - 26 / 2 - 0.5, MX + 26 / 2, MZ - 36 / 2, MZ + 36 / 2);
      addBox(MX - 16.5, MX - 12.5, MZ - 5, MZ + 9);
      mapRects.push({ x1: MX - 13, x2: MX + 13, z1: MZ - 18, z2: MZ + 18, kind: 'mosque' });
    })();

    // ---------------- street furniture ----------------
    // palms: instanced trunks + fronds
    var palmSpots = [];
    (function () {
      for (var z = -WORLD_Z + 12; z < WORLD_Z; z += 22) {
        if (Math.abs(z) < PLAZA_Z + 10) continue;
        if (z > 100 && z < 150) continue;
        palmSpots.push([-1.9, z]); palmSpots.push([1.9, z + 11]);
      }
      for (var a = 0; a < 10; a++) {
        var ang = a / 10 * Math.PI * 2;
        palmSpots.push([Math.cos(ang) * 7.4, Math.sin(ang) * 7.4]);
      }
      // along the mosque frontage and square edge
      for (var i = 0; i < 6; i++) palmSpots.push([24 + i * 0.1, -34 + i * 13]);
      for (var j = 0; j < 5; j++) palmSpots.push([-30 - j * 8, -PLAZA_Z + 6]);
      for (var k = 0; k < 5; k++) palmSpots.push([-30 - k * 8, PLAZA_Z - 6]);
    })();

    (function () {
      var trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 7.5, 6);
      var trunkMat = new THREE.MeshLambertMaterial({ color: 0x8b6b47 });
      var trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmSpots.length);
      var frondGeo = new THREE.PlaneGeometry(0.95, 3.6, 1, 2);
      frondGeo.translate(0, 2.1, 0);
      var frondMat = new THREE.MeshLambertMaterial({ color: 0x3d7a35, side: THREE.DoubleSide });
      var fronds = new THREE.InstancedMesh(frondGeo, frondMat, palmSpots.length * 9);
      var m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1);
      var idx = 0;
      palmSpots.forEach(function (p, i) {
        m.makeTranslation(p[0], 3.75, p[1]); trunks.setMatrixAt(i, m);
        for (var f = 0; f < 9; f++) {
          var ang = f / 9 * Math.PI * 2 + i;
          e.set(-0.72 - (f % 3) * 0.16, ang, 0, 'YXZ');
          q.setFromEuler(e);
          m.compose(new THREE.Vector3(p[0], 7.3, p[1]), q, sc);
          fronds.setMatrixAt(idx++, m);
        }
        obstacles.push({ x: p[0], z: p[1], r: 0.6 });
      });
      scene.add(trunks); scene.add(fronds);
    })();

    // street lamps
    (function () {
      var spots = [];
      for (var z = -WORLD_Z + 20; z < WORLD_Z; z += 34) {
        if (Math.abs(z) < PLAZA_Z) continue;
        spots.push([-12.4, z, 1]); spots.push([12.4, z + 17, -1]);
      }
      var poleGeo = new THREE.CylinderGeometry(0.13, 0.17, 9, 6);
      var mat = new THREE.MeshLambertMaterial({ color: 0x9aa0a4 });
      var poles = new THREE.InstancedMesh(poleGeo, mat, spots.length);
      var armGeo = new THREE.BoxGeometry(2.2, 0.16, 0.16);
      var arms = new THREE.InstancedMesh(armGeo, mat, spots.length);
      var headGeo = new THREE.BoxGeometry(0.9, 0.22, 0.5);
      var headMat = new THREE.MeshLambertMaterial({ color: 0xf5eecb });
      var heads = new THREE.InstancedMesh(headGeo, headMat, spots.length);
      var m = new THREE.Matrix4();
      spots.forEach(function (p, i) {
        m.makeTranslation(p[0], 4.5, p[1]); poles.setMatrixAt(i, m);
        m.makeTranslation(p[0] + p[2] * 1.0, 8.9, p[1]); arms.setMatrixAt(i, m);
        m.makeTranslation(p[0] + p[2] * 2.0, 8.75, p[1]); heads.setMatrixAt(i, m);
      });
      scene.add(poles); scene.add(arms); scene.add(heads);
    })();

    // road signs with Arabic place names
    function placeSign(text, x, z, ry) {
      var g = new THREE.Group();
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.6, 6), new THREE.MeshLambertMaterial({ color: 0x9aa0a4 }));
      post.position.y = 2.3; g.add(post);
      var board = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.7), new THREE.MeshLambertMaterial({ map: textTex(text, '#1b4f8f', '#ffffff', 512, 168, 92), side: THREE.DoubleSide }));
      board.position.y = 4.1; g.add(board);
      g.position.set(x, 0, z); g.rotation.y = ry;
      scene.add(g);
    }
    placeSign('ميدان الحصري', -13.5, 26, 0.15);
    placeSign('مسجد الحصري', 12.6, -16, -1.35);
    placeSign('شارع الحصري', -13.5, -70, 0.1);
    placeSign('سوق الحصري', 12.6, 72, -1.5);

    // parked cars along the kerb
    var parkedColors = [0xd8d8d8, 0x2b2f38, 0xb9bec4, 0x7d2b2b, 0xe0e0e0, 0x3a4a63];
    var wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    var wheelMat = new THREE.MeshLambertMaterial({ color: 0x1b1b1e });
    var allWheels = [];
    var parkWheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 10);
    parkWheelGeo.rotateZ(Math.PI / 2);
    var parkWheels = [];
    function simpleCar(x, z, ry, color) {
      var g = new THREE.Group();
      var bodyMat = new THREE.MeshLambertMaterial({ color: color });
      var body = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.72, 4.2), bodyMat);
      body.position.y = 0.72; g.add(body);
      var cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.6, 2.1), new THREE.MeshLambertMaterial({ color: 0x20262e }));
      cabin.position.set(0, 1.34, -0.15); g.add(cabin);
      g.position.set(x, 0, z); g.rotation.y = ry;
      scene.add(g);
      [[-0.95, 1.35], [0.95, 1.35], [-0.95, -1.35], [0.95, -1.35]].forEach(function (w) {
        parkWheels.push([x + Math.cos(ry) * w[0] - Math.sin(ry) * w[1], 0.34, z - Math.sin(ry) * w[0] - Math.cos(ry) * w[1], ry]);
      });
      addBox(x - 1.1, x + 1.1, z - 2.2, z + 2.2);
    }
    for (var pc = 0; pc < 10; pc++) {
      var zz = -180 + pc * 40 + (pc % 3) * 6;
      if (Math.abs(zz) < PLAZA_Z + 6) continue;
      simpleCar(pc % 2 ? -9.2 : 9.2, zz, 0, parkedColors[pc % parkedColors.length]);
    }
    (function () {
      if (!parkWheels.length) return;
      var inst = new THREE.InstancedMesh(parkWheelGeo, wheelMat, parkWheels.length);
      var m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), e = new THREE.Euler();
      parkWheels.forEach(function (w, i) {
        e.set(0, w[3], 0); q.setFromEuler(e);
        m.compose(new THREE.Vector3(w[0], w[1], w[2]), q, sc);
        inst.setMatrixAt(i, m);
      });
      scene.add(inst);
    })();

    // ---------------- square furniture ----------------
    // broadleaf trees around the square
    (function () {
      var spots = [];
      var rr = mulberry32(99);
      for (var i = 0; i < 14; i++) {
        var a = (i / 14) * Math.PI * 2 + 0.3;
        var rad = 30 + rr() * 18;
        var x = Math.cos(a) * rad, z = Math.sin(a) * rad * 0.8;
        if (Math.abs(x) < 13 && Math.abs(z) < 30) continue;
        if (x > 28 && Math.abs(z) < 26) continue;         // mosque plot
        spots.push([x, z]);
      }
      var trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.2, 6);
      var trunkMat = new THREE.MeshLambertMaterial({ color: 0x7a5c3e });
      var trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
      var leafGeo = new THREE.IcosahedronGeometry(1.75, 0);
      var leafMat = new THREE.MeshLambertMaterial({ color: 0x4f8a3c, flatShading: true });
      var leaves = new THREE.InstancedMesh(leafGeo, leafMat, spots.length * 3);
      var m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
      var li = 0;
      spots.forEach(function (p, i) {
        m.makeTranslation(p[0], 1.6, p[1]); trunks.setMatrixAt(i, m);
        for (var k = 0; k < 3; k++) {
          var s2 = 0.8 + (k % 2) * 0.35;
          sc.set(s2, s2 * 0.9, s2);
          m.compose(new THREE.Vector3(p[0] + (k - 1) * 0.7, 3.5 + k * 0.35, p[1] + (k === 1 ? 0.5 : -0.3)), q, sc);
          leaves.setMatrixAt(li++, m);
        }
        obstacles.push({ x: p[0], z: p[1], r: 0.7 });
      });
      sc.set(1, 1, 1);
      scene.add(trunks); scene.add(leaves);
    })();

    // planters and bollards along the square edges
    (function () {
      var planterMat = new THREE.MeshLambertMaterial({ color: 0xcac2b0 });
      var soilMat = new THREE.MeshLambertMaterial({ color: 0x4d7a3d });
      var geoP = new THREE.BoxGeometry(2.6, 0.7, 2.6);
      var geoS = new THREE.BoxGeometry(2.2, 0.1, 2.2);
      var spots = [];
      for (var i = 0; i < 6; i++) {
        spots.push([-40 + i * 16, -PLAZA_Z + 9]);
        spots.push([-40 + i * 16, PLAZA_Z - 9]);
      }
      var pl = new THREE.InstancedMesh(geoP, planterMat, spots.length);
      var so = new THREE.InstancedMesh(geoS, soilMat, spots.length);
      var m = new THREE.Matrix4();
      spots.forEach(function (p, i) {
        m.makeTranslation(p[0], 0.35, p[1]); pl.setMatrixAt(i, m);
        m.makeTranslation(p[0], 0.72, p[1]); so.setMatrixAt(i, m);
        obstacles.push({ x: p[0], z: p[1], r: 1.5 });
      });
      scene.add(pl); scene.add(so);

      // bollards ring the roundabout approach
      var bGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.95, 6);
      var bMat = new THREE.MeshLambertMaterial({ color: 0xe4ddcd });
      var bSpots = [];
      for (var a = 0; a < 26; a++) {
        var ang = a / 26 * Math.PI * 2;
        bSpots.push([Math.cos(ang) * (ISLAND_R + 0.95), Math.sin(ang) * (ISLAND_R + 0.95)]);
      }
      var bl = new THREE.InstancedMesh(bGeo, bMat, bSpots.length);
      bSpots.forEach(function (p, i) { m.makeTranslation(p[0], 0.47, p[1]); bl.setMatrixAt(i, m); });
      scene.add(bl);
    })();

    // kiosk by the mosque, like the little shops in the photos
    (function () {
      var g = new THREE.Group();
      var body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.6, 3.2), new THREE.MeshLambertMaterial({ color: 0xdfd3b4 }));
      body.position.y = 1.3; g.add(body);
      var awn = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.16, 3.8), new THREE.MeshLambertMaterial({ color: 0x2f6f8f }));
      awn.position.y = 2.75; g.add(awn);
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshLambertMaterial({ map: textTex('كشك الحصري', '#ffffff', '#1d4b8f', 512, 128, 76) }));
      sign.position.set(0, 2.2, 1.62); g.add(sign);
      g.position.set(26, 0, 30); g.rotation.y = -0.35;
      scene.add(g);
      addBox(24, 28, 28, 32);
    })();

    // monument in the middle of the roundabout
    (function () {
      var base = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.4, 0.6, 16), new THREE.MeshLambertMaterial({ color: 0xcfc7b6 }));
      base.position.set(0, 0.55, 0); scene.add(base);
      var col = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.0, 7.0, 10), new THREE.MeshLambertMaterial({ color: 0xe6dcc6 }));
      col.position.set(0, 4.2, 0); scene.add(col);
      var cap = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 10), new THREE.MeshLambertMaterial({ color: 0xd9a93f }));
      cap.position.set(0, 8.0, 0); scene.add(cap);
    })();

    // ---------------- player car ----------------
    var car = new THREE.Group();
    var bodyMatP = new THREE.MeshPhongMaterial({ color: 0xc0392b, shininess: 55, specular: 0x555555 });
    var glassMat = new THREE.MeshPhongMaterial({ color: 0x2b3a46, shininess: 110, specular: 0x9fb6c6 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x26282c });
    var chromeMat = new THREE.MeshPhongMaterial({ color: 0xb9bfc4, shininess: 90 });

    // lower body silhouette (profile in x = length, y = height), extruded across the width
    var lowerShape = new THREE.Shape();
    lowerShape.moveTo(-2.10, 0.28);
    lowerShape.lineTo(-2.14, 0.64);
    lowerShape.lineTo(-2.00, 0.87);
    lowerShape.lineTo(1.96, 0.89);
    lowerShape.lineTo(2.14, 0.68);
    lowerShape.lineTo(2.10, 0.28);
    lowerShape.lineTo(1.62, 0.24);
    lowerShape.lineTo(-1.62, 0.24);
    lowerShape.closePath();
    var lowerGeo = new THREE.ExtrudeGeometry(lowerShape, { depth: 1.72, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 1 });
    lowerGeo.translate(0, 0, -0.86);
    lowerGeo.rotateY(-Math.PI / 2);
    car.add(new THREE.Mesh(lowerGeo, bodyMatP));

    // glasshouse
    var glassShape = new THREE.Shape();
    glassShape.moveTo(-1.28, 0.84);
    glassShape.lineTo(-0.96, 1.36);
    glassShape.lineTo(0.60, 1.38);
    glassShape.lineTo(1.14, 0.84);
    glassShape.closePath();
    var glassGeo = new THREE.ExtrudeGeometry(glassShape, { depth: 1.58, bevelEnabled: false });
    glassGeo.translate(0, 0, -0.79);
    glassGeo.rotateY(-Math.PI / 2);
    car.add(new THREE.Mesh(glassGeo, glassMat));

    var roof = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.06, 1.58), bodyMatP);
    roof.position.set(0, 1.40, -0.18); car.add(roof);

    var bumpF = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.26, 0.2), darkMat);
    bumpF.position.set(0, 0.46, 2.10); car.add(bumpF);
    var bumpR = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.26, 0.2), darkMat);
    bumpR.position.set(0, 0.46, -2.10); car.add(bumpR);
    var grille = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.14, 0.06), chromeMat);
    grille.position.set(0, 0.70, 2.14); car.add(grille);
    var lightMat = new THREE.MeshBasicMaterial({ color: 0xfff6d8 });
    [-0.58, 0.58].forEach(function (px) {
      var hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.08), lightMat);
      hl.position.set(px, 0.78, 2.13); car.add(hl);
      var tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.13, 0.08), new THREE.MeshBasicMaterial({ color: 0xb01a1a }));
      tl.position.set(px, 0.80, -2.13); car.add(tl);
    });
    var plate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.13), new THREE.MeshBasicMaterial({ color: 0xf2f2ee }));
    plate.position.set(0, 0.52, -2.21); plate.rotation.y = Math.PI; car.add(plate);

    var carWheels = [];
    [[-0.86, 1.34, true], [0.86, 1.34, true], [-0.86, -1.36, false], [0.86, -1.36, false]].forEach(function (w) {
      var pivot = new THREE.Group();
      pivot.position.set(w[0], 0.33, w[1]);
      var tyre = new THREE.Mesh(wheelGeo, wheelMat);
      pivot.add(tyre);
      var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.24, 10), new THREE.MeshLambertMaterial({ color: 0xc8c8c8 }));
      hub.rotation.z = Math.PI / 2; pivot.add(hub);
      car.add(pivot);
      carWheels.push({ pivot: pivot, front: w[2], tyre: tyre });
    });
    scene.add(car);

    // fake contact shadow
    var shadowTex = canvasTex(128, 128, function (ctx, w, h) {
      var g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.55, 'rgba(0,0,0,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    });
    var blob = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.04; scene.add(blob);

    // ---------------- state ----------------
    var state = {
      x: 5.6, z: 132, yaw: Math.PI, speed: 0, steer: 0,
      camMode: 0, time: 0, distance: 0, hit: 0
    };
    var input = { throttle: 0, brake: 0, steer: 0, hand: false };
    var keys = {};
    var SPAWN = { x: 5.6, z: 132, yaw: Math.PI };

    var MAX_SPEED = 32, MAX_REVERSE = 9, ACCEL = 12.5, BRAKE = 30, COAST = 4.2, WHEELBASE = 2.7, MAX_STEER = 0.62, LAT_ACC = 9.5;

    function resetCar() {
      state.x = SPAWN.x; state.z = SPAWN.z; state.yaw = SPAWN.yaw; state.speed = 0; state.steer = 0;
      state.distance = 0;
      snapCam = true;
    }

    function collide() {
      var fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
      var pts = [[-1.35], [0], [1.35]];
      var r = 1.02;
      var stopped = false;
      for (var i = 0; i < pts.length; i++) {
        var px = state.x + fx * pts[i][0], pz = state.z + fz * pts[i][0];
        // box colliders
        for (var b = 0; b < colliders.length; b++) {
          var c = colliders[b];
          if (px + r < c.x1 || px - r > c.x2 || pz + r < c.z1 || pz - r > c.z2) continue;
          var cx = clamp(px, c.x1, c.x2), cz = clamp(pz, c.z1, c.z2);
          var dx = px - cx, dz = pz - cz;
          var d2 = dx * dx + dz * dz;
          if (d2 > 1e-6) {
            var d = Math.sqrt(d2);
            if (d < r) {
              var push = (r - d);
              state.x += dx / d * push; state.z += dz / d * push;
              stopped = true;
            }
          } else {
            // centre inside box: push out along the shallowest axis
            var l = px - c.x1, rr = c.x2 - px, u = pz - c.z1, dn = c.z2 - pz;
            var m = Math.min(l, rr, u, dn);
            if (m === l) state.x -= (l + r); else if (m === rr) state.x += (rr + r);
            else if (m === u) state.z -= (u + r); else state.z += (dn + r);
            stopped = true;
          }
          px = state.x + fx * pts[i][0]; pz = state.z + fz * pts[i][0];
        }
        // round obstacles
        for (var o = 0; o < obstacles.length; o++) {
          var ob = obstacles[o];
          var ddx = px - ob.x, ddz = pz - ob.z;
          var dd = Math.sqrt(ddx * ddx + ddz * ddz);
          var minD = ob.r + r * 0.75;
          if (dd < minD && dd > 1e-4) {
            state.x += ddx / dd * (minD - dd); state.z += ddz / dd * (minD - dd);
            px = state.x + fx * pts[i][0]; pz = state.z + fz * pts[i][0];
            stopped = true;
          }
        }
      }
      // world bounds
      if (state.x < -PLAZA_X - 40) { state.x = -PLAZA_X - 40; stopped = true; }
      if (state.x > 150) { state.x = 150; stopped = true; }
      if (state.z < -WORLD_Z + 4) { state.z = -WORLD_Z + 4; stopped = true; }
      if (state.z > WORLD_Z - 4) { state.z = WORLD_Z - 4; stopped = true; }
      if (stopped) {
        if (Math.abs(state.speed) > 3) state.hit = 1;
        state.speed *= -0.12;
        if (Math.abs(state.speed) < 0.6) state.speed = 0;
      }
    }

    function step(dt) {
      var throttle = input.throttle, brake = input.brake;
      if (keys.up) throttle = 1;
      if (keys.down) brake = 1;
      var steerInput = 0;
      if (keys.left) steerInput = -1;
      else if (keys.right) steerInput = 1;
      else steerInput = clamp(input.steer, -1, 1);

      var speed = state.speed;
      if (throttle > 0) {
        speed += ACCEL * dt * throttle * (1 - Math.abs(speed) / MAX_SPEED * 0.75);
      }
      if (brake > 0) {
        if (speed > 0.4) speed -= BRAKE * dt * brake;
        else speed -= ACCEL * 0.55 * dt * brake;   // reverse
      }
      if (throttle === 0 && brake === 0) {
        var drag = COAST * dt + Math.abs(speed) * 0.02;
        if (speed > 0) speed = Math.max(0, speed - drag);
        else if (speed < 0) speed = Math.min(0, speed + drag);
      }
      if (keys.hand) speed *= Math.max(0, 1 - 6 * dt);
      speed = clamp(speed, -MAX_REVERSE, MAX_SPEED);
      state.speed = speed;

      var steerLimit = MAX_STEER / (1 + Math.abs(speed) * 0.055);
      var target = steerInput * steerLimit;
      state.steer = damp(state.steer, target, 9, dt);

      var yawRate = (speed / WHEELBASE) * Math.tan(state.steer);
      var maxYaw = LAT_ACC / Math.max(Math.abs(speed), 2.5);
      yawRate = clamp(yawRate, -maxYaw, maxYaw);
      state.yaw += yawRate * dt;

      var fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
      state.x += fx * speed * dt;
      state.z += fz * speed * dt;
      state.distance += Math.abs(speed * dt);

      collide();

      car.position.set(state.x, 0, state.z);
      car.rotation.y = state.yaw;
      var spin = speed * dt / 0.34;
      carWheels.forEach(function (w) {
        w.tyre.rotation.x += spin;
        if (w.front) w.pivot.rotation.y = state.steer;
      });
      car.rotation.z = clamp(-yawRate * speed * 0.02, -0.05, 0.05);
      blob.position.set(state.x, 0.04, state.z);
      blob.rotation.z = -state.yaw;
      state.hit = Math.max(0, state.hit - dt * 2);
    }

    // ---------------- camera ----------------
    var camPos = new THREE.Vector3(0, 6, 100);
    var snapCam = true;
    function updateCamera(dt) {
      var fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
      var dist = state.camMode === 0 ? 9.6 : state.camMode === 1 ? 15 : 0.1;
      var height = state.camMode === 0 ? 3.15 : state.camMode === 1 ? 8.5 : 1.65;
      var tx = state.x - fx * dist, tz = state.z - fz * dist;
      var ty = height;
      var rate = state.camMode === 2 ? 26 : 5.5;
      if (snapCam) { camPos.set(tx, ty, tz); snapCam = false; }
      camPos.x = damp(camPos.x, tx, rate, dt);
      camPos.y = damp(camPos.y, ty, rate, dt);
      camPos.z = damp(camPos.z, tz, rate, dt);
      camera.position.copy(camPos);
      var look = new THREE.Vector3(state.x + fx * (state.camMode === 2 ? 20 : 7), 1.15, state.z + fz * (state.camMode === 2 ? 20 : 7));
      camera.lookAt(look);
      var targetFov = 64 + Math.min(Math.abs(state.speed) / MAX_SPEED, 1) * 10;
      camera.fov = damp(camera.fov, targetFov, 3, dt);
      camera.updateProjectionMatrix();
      sky.position.set(camPos.x, 0, camPos.z);
    }

    // ---------------- HUD ----------------
    var elSpeed = document.getElementById('speedValue');
    var elZone = document.getElementById('zoneName');
    var elDist = document.getElementById('distance');
    var elTrackDot = document.getElementById('trackDot');
    var elMap = document.getElementById('minimap');
    var mapCtx = elMap ? elMap.getContext('2d') : null;
    var elFps = document.getElementById('fps');
    var elTouch = document.getElementById('touchControls');

    var PLACES = [
      { name: 'ميدان الحصري', z: 120 },
      { name: 'شارع الحصري', z: 40 },
      { name: 'مسجد الحصري', z: -10 },
      { name: 'سوق الحصري', z: -90 }
    ];

    function updateHud() {
      if (elSpeed) elSpeed.textContent = Math.round(Math.abs(state.speed) * 3.6);
      if (elDist) elDist.textContent = Math.round(state.distance) + ' م';
      // place marker position along the track: -1 (south end) to 1
      var t = clamp(state.z / WORLD_Z, -1, 1);
      if (elTrackDot) elTrackDot.style.right = ((1 - (t + 1) / 2) * 100) + '%';
      var zone = 'ميدان الحصري';
      var best = 1e9;
      PLACES.forEach(function (p) {
        var d = Math.abs(state.z - p.z) + Math.abs(state.x) * 0.2;
        if (d < best) { best = d; zone = p.name; }
      });
      if (elZone) elZone.textContent = zone;
      var active = document.querySelectorAll('.track-label');
      for (var i = 0; i < active.length; i++) {
        active[i].classList.toggle('is-active', active[i].textContent === zone);
      }
    }

    function drawMap() {
      if (!mapCtx) return;
      var W = elMap.width, H = elMap.height;
      var sx = W / 118, sz = H / 166;   // about 1.27 px per metre, north up, centred on the car
      mapCtx.clearRect(0, 0, W, H);
      mapCtx.fillStyle = '#101c24'; mapCtx.fillRect(0, 0, W, H);
      function X(x) { return W / 2 + (x - state.x) * sx; }
      function Z(z) { return H / 2 - (z - state.z) * sz; }
      function rect(x1, x2, z1, z2, fill) {
        mapCtx.fillStyle = fill;
        mapCtx.fillRect(X(x1), Z(z2), (x2 - x1) * sx, (z2 - z1) * sz);
      }
      rect(-STREET_HALF, STREET_HALF, -WORLD_Z, WORLD_Z, '#48585f');
      rect(-PLAZA_X, PLAZA_X, -PLAZA_Z, PLAZA_Z, '#48585f');
      rect(11, 131, 35.5, 48.5, '#48585f');
      for (var i = 0; i < mapRects.length; i++) {
        var r = mapRects[i];
        rect(r.x1, r.x2, r.z1, r.z2, r.kind === 'mosque' ? '#d9a93f' : '#2c3a43');
      }
      mapCtx.beginPath();
      mapCtx.arc(X(0), Z(0), ISLAND_R * sx, 0, Math.PI * 2);
      mapCtx.fillStyle = '#3f6b34'; mapCtx.fill();
      mapCtx.save();
      mapCtx.translate(W / 2, H / 2);
      mapCtx.rotate(state.yaw);
      mapCtx.beginPath();
      mapCtx.moveTo(0, -7); mapCtx.lineTo(5.5, 6); mapCtx.lineTo(0, 3); mapCtx.lineTo(-5.5, 6);
      mapCtx.closePath();
      mapCtx.fillStyle = '#ff5a3c'; mapCtx.fill();
      mapCtx.strokeStyle = 'rgba(255,255,255,0.85)'; mapCtx.lineWidth = 1; mapCtx.stroke();
      mapCtx.restore();
      mapCtx.fillStyle = 'rgba(255,255,255,0.7)';
      mapCtx.font = '700 11px "Segoe UI",Tahoma,Arial,sans-serif';
      mapCtx.textAlign = 'center';
      mapCtx.fillText('ش', W / 2, 13);
      mapCtx.strokeStyle = 'rgba(255,255,255,0.12)'; mapCtx.lineWidth = 1;
      mapCtx.strokeRect(0.5, 0.5, W - 1, H - 1);
    }

    // ---------------- input ----------------
    var touchSteer = { active: false, dir: 0 };
    function onKey(e, down) {
      var k = e.key;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') keys.up = down;
      else if (k === 'ArrowDown' || k === 's' || k === 'S') keys.down = down;
      else if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = down;
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = down;
      else if (k === ' ') { keys.hand = down; e.preventDefault(); }
      else if (down && (k === 'r' || k === 'R')) resetCar();
      else if (down && (k === 'c' || k === 'C')) cycleCamera();
      else return;
      if (k.indexOf('Arrow') === 0 || k === ' ') e.preventDefault();
    }
    window.addEventListener('keydown', function (e) { onKey(e, true); }, { passive: false });
    window.addEventListener('keyup', function (e) { onKey(e, false); });

    function cycleCamera() { state.camMode = (state.camMode + 1) % 3; }

    function bindHold(el, on, off) {
      if (!el) return;
      var start = function (e) { e.preventDefault(); on(); };
      var end = function (e) { e.preventDefault(); off(); };
      el.addEventListener('pointerdown', start);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('pointerleave', end);
    }
    if (isTouch && elTouch) {
      elTouch.style.display = 'block';
      bindHold(document.getElementById('btnLeft'), function () { touchSteer.active = true; touchSteer.dir = -1; input.steer = -1; }, function () { touchSteer.active = false; input.steer = 0; });
      bindHold(document.getElementById('btnRight'), function () { touchSteer.active = true; touchSteer.dir = 1; input.steer = 1; }, function () { touchSteer.active = false; input.steer = 0; });
      bindHold(document.getElementById('btnGas'), function () { input.throttle = 1; }, function () { input.throttle = 0; });
      bindHold(document.getElementById('btnBrake'), function () { input.brake = 1; }, function () { input.brake = 0; });
    }

    var btnReset = document.getElementById('btnReset');
    if (btnReset) btnReset.addEventListener('click', resetCar);
    var btnCam = document.getElementById('btnCamera');
    if (btnCam) btnCam.addEventListener('click', cycleCamera);
    var btnHelp = document.getElementById('btnHelp');
    if (btnHelp) btnHelp.addEventListener('click', function () {
      var h = document.getElementById('helpPanel');
      if (h) h.classList.toggle('is-open');
    });

    // ---------------- resize ----------------
    function resize() {
      var w = canvas.clientWidth || canvas.parentElement.clientWidth || window.innerWidth;
      var h = canvas.clientHeight || canvas.parentElement.clientHeight || window.innerHeight;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement || canvas);

    // ---------------- loop ----------------
    var last = performance.now(), acc = 0, frames = 0, fpsTime = 0, running = true;
    function frame(now) {
      if (!running) return;
      var dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
      last = now;
      state.time += dt;
      step(dt);
      updateCamera(dt);
      updateHud();
      drawMap();
      renderer.render(scene, camera);
      frames++; fpsTime += dt;
      if (fpsTime > 1) {
        if (elFps) elFps.textContent = Math.round(frames / fpsTime) + ' إطار/ث';
        if (window.__hossary) { window.__hossary.fps = Math.round(frames / fpsTime); }
        frames = 0; fpsTime = 0;
      }
      requestAnimationFrame(frame);
    }

    resize();
    resetCar();
    updateCamera(1);
    requestAnimationFrame(frame);

    window.__hossary = {
      state: state, input: input, keys: keys, reset: resetCar, camera: camera, renderer: renderer, scene: scene,
      cycleCamera: cycleCamera,
      snap: function () { snapCam = true; },
      tick: function (dt, n) { for (var i = 0; i < n; i++) step(dt); },
      setPose: function (x, z, yaw, speed) { state.x = x; state.z = z; state.yaw = yaw; state.speed = speed || 0; },
      colliders: colliders, obstacles: obstacles, stop: function () { running = false; }
    };
  }

  window.HossaryGame = { start: start };
})();
