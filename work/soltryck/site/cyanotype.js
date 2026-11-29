/* Soltryck: a cyanotype in one fragment shader.
   Inputs are two textures: the light mask (white where a plant lies) and the exposure (how much sun each
   point has had). Before the wash the emulsion is a yellow-green that turns bronze-grey where the sun hits.
   The wash is a water front running down the sheet: behind it, unexposed emulsion rinses away to paper
   and exposed emulsion turns Prussian blue. Paper fibres, brush streaks and ragged coating edges are noise. */
(() => {
  const VERT = 'attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }';
  const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uWash, uSeed, uDpr, uBorder, uTime;
uniform sampler2D uMask, uExp;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.02 + 3.1; a *= 0.5; } return v; }

void main(){
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  vec2 q = px / uDpr;                                   // css pixels, so the texture has the same grain everywhere
  float sd = uSeed * 17.0;

  // paper: fibres and tooth
  float fib = fbm(q * vec2(0.9, 0.12) + sd) * 0.6 + fbm(q * 0.35 + sd) * 0.4;
  vec3 paper = vec3(0.953, 0.937, 0.894) * (0.965 + 0.05 * fib);

  // where the emulsion was brushed on: a rectangle with ragged, streaky edges
  float coat = 1.0;
  if (uBorder > 0.0) {
    vec2 d2 = min(q, uRes / uDpr - q) - uBorder;
    float d = min(d2.x, d2.y);
    float rag = (fbm(q * 0.018 + sd) - 0.5) * 70.0 + (fbm(vec2(q.x * 0.005, q.y * 0.07) + sd) - 0.5) * 36.0 + (noise(q * 0.4) - 0.5) * 4.0;
    coat = smoothstep(-4.0, 4.0, d + rag);
  }
  float streak = 0.93 + 0.07 * fbm(vec2(q.x * 0.004, q.y * 0.06) + sd);   // horizontal brush strokes
  float mottle = 0.9 + 0.1 * fbm(q * 0.012 + sd * 2.0);

  float m = texture2D(uMask, uv).r;
  float e = texture2D(uExp, uv).r;
  float eff = e * (1.0 - m * 0.97);

  // before the wash: yellow-green emulsion, bronze-grey where exposed
  vec3 emul = mix(vec3(0.84, 0.82, 0.52), vec3(0.78, 0.8, 0.46), fbm(q * 0.01 + sd)) * (0.95 + 0.05 * fib);
  vec3 bronze = vec3(0.42, 0.46, 0.5) * (0.92 + 0.08 * fib);
  vec3 pre = mix(emul, bronze, smoothstep(0.0, 0.85, eff) * streak);

  // after the wash: paper and Prussian blue
  float b = smoothstep(0.03, 0.6, eff * streak) * mottle;
  vec3 prussian = mix(vec3(0.16, 0.36, 0.68), vec3(0.04, 0.15, 0.42), smoothstep(0.35, 1.0, b));
  vec3 post = mix(paper, prussian * (0.96 + 0.06 * fib), clamp(b, 0.0, 1.0));

  // the water front runs from the top, a little uneven
  float front = uWash * 1.5 - (1.0 - uv.y) - (fbm(vec2(uv.x * 3.0, uTime * 0.2) + sd) - 0.5) * 0.25;
  float w = smoothstep(0.0, 0.18, front);
  vec3 col = mix(pre, post, w);
  col += 0.08 * exp(-pow((front - 0.04) * 28.0, 2.0)) * step(0.001, uWash) * (1.0 - step(0.999, uWash));   // wet edge
  col = mix(paper, col, coat);

  col += (hash(px + uTime) - 0.5) * 0.025;
  gl_FragColor = vec4(col, 1.0);
}`;

  function create(canvas, opts = {}) {
    const gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: !!opts.preserve });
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
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {};
    ['uRes', 'uWash', 'uSeed', 'uDpr', 'uBorder', 'uTime', 'uMask', 'uExp'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });

    const tex = (unit) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
      return t;
    };
    const tMask = tex(0), tExp = tex(1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.uniform1i(U.uMask, 0);
    gl.uniform1i(U.uExp, 1);
    let dpr = 1;
    const up = (unit, t, src) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); };

    return {
      canvas,
      size(w, h, d = 1) {
        dpr = d;
        canvas.width = Math.max(1, Math.round(w * d));
        canvas.height = Math.max(1, Math.round(h * d));
        gl.viewport(0, 0, canvas.width, canvas.height);
      },
      mask(src) { up(0, tMask, src); },
      exposure(src) { up(1, tExp, src); },
      draw(u = {}) {
        gl.uniform2f(U.uRes, canvas.width, canvas.height);
        gl.uniform1f(U.uWash, u.wash || 0);
        gl.uniform1f(U.uSeed, u.seed || 0);
        gl.uniform1f(U.uDpr, dpr);
        gl.uniform1f(U.uBorder, u.border || 0);
        gl.uniform1f(U.uTime, u.time || 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }
  window.Cyanotype = { create };
})();
