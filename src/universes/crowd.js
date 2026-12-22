import { cloth, line, spot } from "./paint.js";
// A tiny texture atlas holds all outfits and two steps. Both backends use the same drawings.
function outfits() {
  const sheet = document.createElement("canvas");
  sheet.width = 24 * cloth.length;
  sheet.height = 72;
  const c = sheet.getContext("2d");
  c.lineCap = "round";
  cloth.forEach((color, i) => {
    for (let frame = 0; frame < 2; frame++) {
      c.save();
      c.translate(i * 24 + 12, frame * 36 + 31);
      spot(c, 1, 0, 9, 3, "#33242377");
      for (const d of [-1, 1]) {
        line(
          c,
          [
            [d * 2, -12],
            [d * (frame ? 5 : 2), -2],
          ],
          "#363039",
          3,
        );
        line(
          c,
          [
            [d * 4, -18],
            [d * 7, -11],
          ],
          "#8c5236",
          3,
        );
      }
      line(
        c,
        [
          [0, -19],
          [0, -11],
        ],
        color,
        10,
      );
      spot(c, 0, -24, 5, 6, "#bf8159");
      spot(c, -1, -27, 5.6, 3.8, "#402b21");
      c.restore();
    }
  });
  return sheet;
}
function instances(gl, sheet) {
  const program = gl.createProgram();
  function attach(kind, source) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, "#version 300 es\n" + source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(
    gl.VERTEX_SHADER,
    `
 layout(location=0) in vec4 sprite;
 uniform vec2 resolution;
 out vec2 uv;
 void main(){
   vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);
   vec2 point=sprite.xy+(p-vec2(.5,.86))*vec2(.667,1.)*sprite.z;
   gl_Position=vec4((point/resolution*2.-1.)*vec2(1.,-1.),0.,1.);
   uv=(vec2(mod(sprite.w,6.),floor(sprite.w/6.))+p)/vec2(6.,2.);
 }`,
  );
  attach(
    gl.FRAGMENT_SHADER,
    `
 precision mediump float;
 uniform sampler2D atlas;
 in vec2 uv;
 out vec4 pixel;
 void main(){pixel=texture(atlas,uv);}
 `,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const resolution = gl.getUniformLocation(program, "resolution");
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.vertexAttribDivisor(0, 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return {
    draw(data, n, w, h) {
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(resolution, w, h);
      if (!n) return;
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW, 0, 4 * n);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    },
    dispose() {
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
      gl.deleteTexture(texture);
    },
  };
}
export function crowd(canvas) {
  const sheet = outfits(),
    data = new Float32Array(4 * 350);
  let batch,
    n = 0;
  try {
    const gl = canvas.getContext("webgl2", {
      depth: false,
      antialias: false,
      failIfMajorPerformanceCaveat: true,
    });
    if (gl) batch = instances(gl, sheet);
  } catch {
    /* Canvas 2D is also used on devices with acceleration disabled. */
  }
  canvas.onwebglcontextlost = () => {
    batch = null;
  };
  return {
    add(x, y, size, index) {
      if (n >= 350) return;
      data[n * 4] = x;
      data[n * 4 + 1] = y;
      data[n * 4 + 2] = size;
      data[n * 4 + 3] = index;
      n++;
    },
    flush(ctx, w, h) {
      if (batch) batch.draw(data, n, w, h);
      else
        for (let i = 0; i < n * 4; i += 4) {
          const h = data[i + 2],
            k = data[i + 3];
          ctx.drawImage(
            sheet,
            (k % 6) * 24,
            Math.floor(k / 6) * 36,
            24,
            36,
            data[i] - h / 3,
            data[i + 1] - h * 0.86,
            (h * 2) / 3,
            h,
          );
        }
      n = 0;
    },
    dispose() {
      batch?.dispose();
      canvas.onwebglcontextlost = null;
    },
  };
}
