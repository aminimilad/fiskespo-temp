/* Resonans: a two-colour riso halftone drawn by sound waves, in one WebGL fragment shader.
   Two inks (A at 45°, B at 15°) are printed on paper with multiply, a little out of register.
   The field under the dots is a sound pattern: two-source interference, standing waves, a spiral,
   static, a low tide or echoes. Clicks add rings that travel outwards. A text texture can be printed
   into the dots: ink A fills the letters, ink B is knocked out of them. */
(() => {
  const VERT = `
attribute vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

  const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime, uPitch, uMode, uSeed, uK, uTextAmt, uGain, uDpr, uZoom, uHasText;
uniform vec2 uMouse, uMis;
uniform vec4 uRings[8];
uniform vec3 uInkA, uInkB, uPaper;
uniform sampler2D uText;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

float field(vec2 px, float layer){
  float asp = uRes.x / uRes.y;
  vec2 q = px / uRes.y;
  float t = uTime, sd = uSeed, k = uK, ph = layer * 1.7;
  vec2 s1 = vec2(asp * (0.5 + 0.32 * cos(t * 0.07 + sd)), 0.5 + 0.28 * sin(t * 0.09 + sd * 1.7));
  vec2 s2 = uMouse;
  float w;
  if (uMode < 0.5) {            // interference of two point sources (one is you)
    w = 0.5 * (sin(length(q - s1) * k - t * 1.4 + ph) + sin(length(q - s2) * k - t * 1.4));
  } else if (uMode < 1.5) {     // standing waves
    w = sin(q.x * k * 0.5 + ph + sd) * sin(q.y * k * 0.5 + t * 0.6) * 1.2;
  } else if (uMode < 2.5) {     // spiral of silence
    vec2 d = q - s1; float a = atan(d.y, d.x);
    w = sin(length(d) * k + a * 3.0 - t * 1.2 + ph);
  } else if (uMode < 3.5) {     // static
    w = fbm(q * k * 0.12 + vec2(t * 0.05 + sd, ph)) * 2.8 - 1.4;
  } else if (uMode < 4.5) {     // low tide
    w = sin(q.y * k * 0.35 + sin(q.x * 2.4 + t * 0.4 + ph + sd) * 2.2 - t * 0.5);
  } else {                      // echoes
    float r = length(q - s1);
    w = sin(r * k - t * 1.6 + ph) * exp(-r * 1.2) * 1.7;
  }
  float v = pow(clamp(0.5 + 0.5 * w, 0.0, 1.0), 1.6) * (1.0 - layer * 0.12);
  for (int i = 0; i < 8; i++){
    vec4 R = uRings[i];
    float age = t - R.z;
    if (R.w > 0.0 && age > 0.0 && age < 5.0) {
      float d = length(q - R.xy) - age * 0.38;
      v += R.w * exp(-d * d * 900.0) * (1.0 - age / 5.0) * (1.0 - layer * 0.25);
    }
  }
  return v * uGain;
}

float dotInk(vec2 px, float ang, float pitch, float layer){
  vec2 rp = rot(px, ang);
  vec2 cell = (floor(rp / pitch) + 0.5) * pitch;
  vec2 c = rot(cell, -ang);
  vec2 ctr = uRes * 0.5;
  vec2 cz = ctr + (c - ctr) / uZoom;            // zoom into the print around the middle
  float v = field(cz, layer);
  if (uHasText > 0.5) {
    float tx = texture2D(uText, clamp(cz / uRes, 0.0, 1.0)).r * uTextAmt;
    if (layer < 0.5) v = max(v * (1.0 - 0.5 * uTextAmt), tx * 1.15);
    else v *= 1.0 - tx * 0.92;
  }
  v = clamp(v, 0.0, 1.0);
  float r = pitch * 0.62 * sqrt(v);
  float d = length(rp - cell);
  return 1.0 - smoothstep(r - 0.8 * uDpr, r + 0.8 * uDpr, d);
}

void main(){
  vec2 px = gl_FragCoord.xy;
  float a = dotInk(px, 0.7854, uPitch, 0.0);
  float b = dotInk(px + uMis, 0.2618, uPitch, 1.0);
  a *= 0.84 + 0.16 * noise(px * 0.35 / uDpr);
  b *= 0.84 + 0.16 * noise(px * 0.3 / uDpr + 7.0);
  vec3 col = uPaper;
  col *= mix(vec3(1.0), uInkA, a);
  col *= mix(vec3(1.0), uInkB, b);
  col += (hash(px) - 0.5) * 0.05;
  gl_FragColor = vec4(col, 1.0);
}`;

  const hex = (h) => {
    const n = parseInt(h.replace('#', ''), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };

  function create(canvas, opts = {}) {
    const gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: !!opts.preserve, premultipliedAlpha: false });
    if (!gl) return null;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const U = {};
    ['uRes', 'uTime', 'uPitch', 'uMode', 'uSeed', 'uK', 'uTextAmt', 'uGain', 'uDpr', 'uZoom', 'uHasText',
      'uMouse', 'uMis', 'uRings', 'uInkA', 'uInkB', 'uPaper', 'uText'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.uniform1i(U.uText, 0);

    const tc = document.createElement('canvas');
    let hasText = false, dpr = 1;
    const rings = new Float32Array(32);

    return {
      gl, canvas, tc,
      size(w, h, d = 1) {
        dpr = d;
        canvas.width = Math.max(1, Math.round(w * d));
        canvas.height = Math.max(1, Math.round(h * d));
        gl.viewport(0, 0, canvas.width, canvas.height);
      },
      // draw(ctx, w, h): white on black, at the canvas' pixel size (a half-size texture is plenty)
      text(draw) {
        if (!draw) { hasText = false; return; }
        tc.width = Math.ceil(canvas.width / 2);
        tc.height = Math.ceil(canvas.height / 2);
        const c = tc.getContext('2d');
        c.fillStyle = '#000';
        c.fillRect(0, 0, tc.width, tc.height);
        c.save();
        c.scale(0.5, 0.5);
        draw(c, canvas.width, canvas.height);
        c.restore();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tc);
        hasText = true;
      },
      draw(u) {
        const W = canvas.width, H = canvas.height, asp = W / H;
        gl.uniform2f(U.uRes, W, H);
        gl.uniform1f(U.uTime, u.time || 0);
        gl.uniform1f(U.uPitch, (u.pitch || 9) * dpr * (u.zoom || 1));
        gl.uniform1f(U.uZoom, u.zoom || 1);
        gl.uniform1f(U.uMode, u.mode || 0);
        gl.uniform1f(U.uSeed, u.seed || 0);
        gl.uniform1f(U.uK, u.k || 40);
        gl.uniform1f(U.uTextAmt, u.textAmt == null ? 1 : u.textAmt);
        gl.uniform1f(U.uGain, u.gain == null ? 1 : u.gain);
        gl.uniform1f(U.uDpr, dpr);
        gl.uniform1f(U.uHasText, hasText ? 1 : 0);
        const m = u.mouse || [0.5, 0.5];
        gl.uniform2f(U.uMouse, m[0] * asp, 1 - m[1]);
        const mis = u.mis || [2, -1];
        gl.uniform2f(U.uMis, mis[0] * dpr, mis[1] * dpr);
        rings.fill(0);
        (u.rings || []).slice(-8).forEach((r, i) => {
          rings[i * 4] = r[0] * asp; rings[i * 4 + 1] = 1 - r[1]; rings[i * 4 + 2] = r[2]; rings[i * 4 + 3] = r[3];
        });
        gl.uniform4fv(U.uRings, rings);
        gl.uniform3fv(U.uInkA, hex(u.inkA || '#1f3fff'));
        gl.uniform3fv(U.uInkB, hex(u.inkB || '#ff3ea5'));
        gl.uniform3fv(U.uPaper, hex(u.paper || '#f2eee4'));
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }

  window.Halftone = { create, hex };
})();
