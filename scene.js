/* OS Labs — dependency-free WebGL background: floating crystals + particle dust */
(function () {
  var canvas = document.getElementById('scene');
  if (!canvas) return;
  var gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) { canvas.style.display = 'none'; return; }
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- tiny mat4 (column-major) ---------- */
  var M = {
    ident: function () { return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; },
    persp: function (fov, a, n, f) {
      var t = 1 / Math.tan(fov / 2), nf = 1 / (n - f);
      return [t / a,0,0,0, 0,t,0,0, 0,0,(f + n) * nf,-1, 0,0,2 * f * n * nf,0];
    },
    mul: function (a, b) {
      var o = new Array(16);
      for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
      return o;
    },
    trans: function (x, y, z) { var m = M.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
    scale: function (s) { var m = M.ident(); m[0] = m[5] = m[10] = s; return m; },
    rx: function (a) { var c = Math.cos(a), s = Math.sin(a), m = M.ident(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
    ry: function (a) { var c = Math.cos(a), s = Math.sin(a), m = M.ident(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
    rz: function (a) { var c = Math.cos(a), s = Math.sin(a), m = M.ident(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
  };

  /* ---------- geometry ---------- */
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function flat(tris) { // non-indexed, flat normals
    var p = [], n = [];
    tris.forEach(function (t) {
      var a = t[0], b = t[1], c = t[2];
      var u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
      var nn = norm([u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]);
      var cx = a[0]+b[0]+c[0], cy = a[1]+b[1]+c[1], cz = a[2]+b[2]+c[2];
      if (nn[0]*cx + nn[1]*cy + nn[2]*cz < 0) nn = [-nn[0], -nn[1], -nn[2]];
      [a, b, c].forEach(function (q) { p.push(q[0], q[1], q[2]); n.push(nn[0], nn[1], nn[2]); });
    });
    return { p: new Float32Array(p), n: new Float32Array(n), count: p.length / 3 };
  }
  function mid(a, b) { return norm([(a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2]); }
  function crystal(sub) {
    var t = (1 + Math.sqrt(5)) / 2;
    var v = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(norm);
    var f = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
    var tris = f.map(function (i) { return [v[i[0]], v[i[1]], v[i[2]]]; });
    for (var s = 0; s < sub; s++) {
      var nt = [];
      tris.forEach(function (T) {
        var a = T[0], b = T[1], c = T[2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
        nt.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      });
      tris = nt;
    }
    // jitter radius per vertex for a faceted, gem-like surface (deterministic)
    var seen = {};
    function rad(q) {
      var k = q.map(function (x) { return x.toFixed(3); }).join();
      if (!(k in seen)) seen[k] = 0.86 + 0.14 * Math.abs(Math.sin(q[0] * 12.9898 + q[1] * 78.233 + q[2] * 37.719) * 43758.5453 % 1);
      return seen[k];
    }
    tris = tris.map(function (T) { return T.map(function (q) { var r = rad(q); return [q[0]*r, q[1]*r, q[2]*r]; }); });
    return flat(tris);
  }
  function octa() {
    var v = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    var f = [[0,2,4],[2,1,4],[1,3,4],[3,0,4],[2,0,5],[1,2,5],[3,1,5],[0,3,5]];
    return flat(f.map(function (i) { return [v[i[0]], v[i[1]], v[i[2]]]; }));
  }
  function cube() {
    var v = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(function (q) { return [q[0]*.72, q[1]*.72, q[2]*.72]; });
    var q = [[0,1,2,3],[4,5,6,7],[0,1,5,4],[2,3,7,6],[1,2,6,5],[0,3,7,4]], t = [];
    q.forEach(function (i) { t.push([v[i[0]], v[i[1]], v[i[2]]], [v[i[0]], v[i[2]], v[i[3]]]); });
    return flat(t);
  }
  function torus(R, r, seg, side) { // smooth normals
    var p = [], n = [];
    function pt(i, j) {
      var u = i / seg * Math.PI * 2, w = j / side * Math.PI * 2;
      var cx = Math.cos(u), cz = Math.sin(u);
      return { p: [(R + r * Math.cos(w)) * cx, r * Math.sin(w), (R + r * Math.cos(w)) * cz], n: [Math.cos(w) * cx, Math.sin(w), Math.cos(w) * cz] };
    }
    for (var i = 0; i < seg; i++) for (var j = 0; j < side; j++) {
      var a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
      [a, b, c, a, c, d].forEach(function (q) { p.push.apply(p, q.p); n.push.apply(n, q.n); });
    }
    return { p: new Float32Array(p), n: new Float32Array(n), count: p.length / 3 };
  }

  /* ---------- shaders ---------- */
  function compile(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  function program(vs, fs) {
    var a = compile(gl.VERTEX_SHADER, vs), b = compile(gl.FRAGMENT_SHADER, fs);
    if (!a || !b) return null;
    var p = gl.createProgram(); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  }
  var shape = program(
    'attribute vec3 aP;attribute vec3 aN;uniform mat4 uM;uniform mat4 uVP;varying vec3 vN;varying vec3 vV;' +
    'void main(){vec4 w=uM*vec4(aP,1.0);vN=mat3(uM)*aN;vV=vec3(0.0,0.0,7.0)-w.xyz;gl_Position=uVP*w;}',
    'precision mediump float;varying vec3 vN;varying vec3 vV;uniform vec3 uA;uniform vec3 uB;uniform float uG;' +
    'void main(){vec3 n=normalize(vN);vec3 v=normalize(vV);' +
    'float f=pow(1.0-abs(dot(n,v)),2.4);vec3 l=normalize(vec3(.5,.8,.7));float d=max(dot(n,l),0.0);' +
    'float sp=pow(max(dot(reflect(-l,n),v),0.0),30.0);' +
    'vec3 c=mix(uA,uB,d*.85+.15);c+=f*vec3(.55,.38,1.0)*1.15;c+=vec3(.2,.9,1.0)*pow(f,3.5)*.55*uG;c+=sp*.9;' +
    'gl_FragColor=vec4(c,1.0);}'
  );
  var dust = program(
    'attribute vec4 aS;uniform mat4 uVP;uniform float uT;uniform float uS;uniform float uD;varying float vA;' +
    'void main(){vec3 p=aS.xyz;p.y+=sin(uT*.25+aS.w*6.283)*.35-uS*(.4+aS.w*.8);p.x+=cos(uT*.2+aS.w*9.0)*.25;' +
    'p.y=mod(p.y+6.0,12.0)-6.0;vA=.25+.75*fract(aS.w*7.31);gl_Position=uVP*vec4(p,1.0);gl_PointSize=(1.0+aS.w*2.6)*uD;}',
    'precision mediump float;varying float vA;void main(){vec2 c=gl_PointCoord-.5;float r=length(c);if(r>.5)discard;' +
    'gl_FragColor=vec4(vec3(.72,.62,1.0)*vA,vA)*smoothstep(.5,.1,r);}'
  );
  if (!shape || !dust) { canvas.style.display = 'none'; return; }

  function buf(data) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
  function mesh(g) { return { p: buf(g.p), n: buf(g.n), count: g.count }; }
  var geo = { crystal: mesh(crystal(1)), octa: mesh(octa()), cube: mesh(cube()), torus: mesh(torus(1, .34, 56, 20)), small: mesh(crystal(0)) };

  var pts = 220, dArr = new Float32Array(pts * 4);
  for (var i = 0; i < pts; i++) { dArr[i*4] = (Math.random() - .5) * 14; dArr[i*4+1] = (Math.random() - .5) * 12; dArr[i*4+2] = (Math.random() - .5) * 8 - 1; dArr[i*4+3] = Math.random(); }
  var dBuf = buf(dArr);

  /* shapes: anchor in fractions of half-width/half-height at depth 0, scroll parallax, colors */
  var S = [
    { g: 'crystal', x:  .66, y:  .10, z:  0.0, s: 1.45, sp: .20, par: .35, a: [.16,.07,.46], b: [.52,.30,1.0], spin: [.25,.32] },
    { g: 'torus',   x:  .93, y: -.62, z: -1.0, s: .72,  sp: .15, par: .55, a: [.10,.05,.34], b: [.44,.24,.92], spin: [.35,.12] },
    { g: 'octa',    x: -.95, y:  .55, z: -.8,  s: .50,  sp: .30, par: .25, a: [.07,.20,.36], b: [.28,.70,1.0], spin: [.30,.45] },
    { g: 'cube',    x:  .52, y: -.86, z: -1.6, s: .66,  sp: .25, par: .75, a: [.30,.07,.38], b: [.85,.36,.95], spin: [.22,.28] },
    { g: 'small',   x: -.92, y: -.80, z: -.4,  s: .30,  sp: .40, par: 1.1, a: [.12,.08,.40], b: [.55,.40,1.0], spin: [.5,.6] },
    { g: 'octa',    x:  .30, y:  .86, z: -2.2, s: .38,  sp: .35, par: .9,  a: [.10,.08,.38], b: [.48,.34,.98], spin: [.4,.3] }
  ];

  var w = 1, h = 1, dpr = 1, aspect = 1, mx = 0, my = 0, smx = 0, smy = 0, scrollY = 0, sY = 0, vel = 0, last = 0, t0 = performance.now(), running = true;
  var FOV = 45 * Math.PI / 180, CAM = 7, HALF_H = Math.tan(FOV / 2) * CAM;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    w = window.innerWidth; h = window.innerHeight; aspect = w / h;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  window.addEventListener('resize', resize); resize();
  window.addEventListener('pointermove', function (e) { mx = e.clientX / w * 2 - 1; my = e.clientY / h * 2 - 1; }, { passive: true });
  window.addEventListener('scroll', function () { scrollY = window.scrollY; }, { passive: true });
  scrollY = window.scrollY; sY = scrollY;
  document.addEventListener('visibilitychange', function () { running = !document.hidden; if (running) { last = 0; requestAnimationFrame(frame); } });

  function bindAttr(p, name, b, size) {
    var loc = gl.getAttribLocation(p, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    return loc;
  }

  function frame(now) {
    if (!running) return;
    var t = (now - t0) / 1000;
    var dt = last ? Math.min((now - last) / 1000, .05) : .016; last = now;
    smx += (mx - smx) * Math.min(1, dt * 4); smy += (my - smy) * Math.min(1, dt * 4);
    var prev = sY; sY += (scrollY - sY) * Math.min(1, dt * 6);
    vel += ((sY - prev) / Math.max(dt, .001) / 1200 - vel) * Math.min(1, dt * 6);
    var sp = sY / h; // scroll in viewports

    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    var proj = M.persp(FOV, aspect, .1, 40), view = M.trans(0, 0, -CAM), vp = M.mul(proj, view);
    var HW = HALF_H * aspect, narrow = aspect < .85, k = narrow ? Math.max(.55, aspect * 1.1) : 1;

    /* dust */
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(dust);
    gl.uniformMatrix4fv(gl.getUniformLocation(dust, 'uVP'), false, new Float32Array(vp));
    gl.uniform1f(gl.getUniformLocation(dust, 'uT'), t);
    gl.uniform1f(gl.getUniformLocation(dust, 'uS'), sp * 2.0);
    gl.uniform1f(gl.getUniformLocation(dust, 'uD'), dpr * (narrow ? .8 : 1.2));
    var dl = bindAttr(dust, 'aS', dBuf, 4);
    gl.drawArrays(gl.POINTS, 0, pts);
    gl.disableVertexAttribArray(dl);

    /* shapes */
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(shape);
    var uM = gl.getUniformLocation(shape, 'uM'), uVP = gl.getUniformLocation(shape, 'uVP'), uA = gl.getUniformLocation(shape, 'uA'), uB = gl.getUniformLocation(shape, 'uB'), uG = gl.getUniformLocation(shape, 'uG');
    gl.uniformMatrix4fv(uVP, false, new Float32Array(vp));
    S.forEach(function (o, idx) {
      var g = geo[o.g];
      var depthK = 1 + o.z * .08;
      var px = o.x * HW * (narrow ? .78 : 1) + smx * .55 * (1 + o.par * .5) * depthK;
      var py = o.y * HALF_H - smy * .4 * (1 + o.par * .5) + sp * o.par * 2.4 + Math.sin(t * o.sp * 2 + idx) * .18;
      /* keep shapes cycling gracefully down the page */
      var span = HALF_H * 2.6; py = ((py + HALF_H * 1.3) % span + span) % span - HALF_H * 1.3;
      var rot = M.mul(M.ry(t * o.spin[0] * (reduce ? 0 : 1) + smx * .6 + vel * 1.4 + idx), M.mul(M.rx(t * o.spin[1] * (reduce ? 0 : 1) + smy * .5 + .4), M.rz(idx * .7)));
      var m = M.mul(M.trans(px, py, o.z), M.mul(rot, M.scale(o.s * k * (1 + Math.min(Math.abs(vel), 1) * .08))));
      gl.uniformMatrix4fv(uM, false, new Float32Array(m));
      gl.uniform3fv(uA, o.a); gl.uniform3fv(uB, o.b); gl.uniform1f(uG, idx % 2 ? 1 : .6);
      var pl = bindAttr(shape, 'aP', g.p, 3), nl = bindAttr(shape, 'aN', g.n, 3);
      gl.drawArrays(gl.TRIANGLES, 0, g.count);
      gl.disableVertexAttribArray(pl); gl.disableVertexAttribArray(nl);
    });
    if (!reduce) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (reduce) window.addEventListener('resize', function () { requestAnimationFrame(frame); });
})();
