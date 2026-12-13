/*
 * Gambcord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";

import { LYS_IMAGE } from "./image";

const logger = new Logger("LysTheme");

const IMG_ASPECT = 2560 / 1440;

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
uniform sampler2D uImg;
uniform vec2 uRes;
uniform float uImgAspect, uTime, uBright, uZoom;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}

vec2 rotateAround(vec2 uv, vec2 pivot, float ang) {
  vec2 q = (uv - pivot) * vec2(uImgAspect, 1.0);
  q = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * q;
  return pivot + q / vec2(uImgAspect, 1.0);
}

void main() {
  float t = uTime;

  // "cover": the photo fills the window and is cropped. The original wallpaper
  // used "contain", which would draw black bars through the middle of the UI.
  float sa = uRes.x / uRes.y;
  vec2 c = (vUv - 0.5) / uZoom;
  vec2 uv = sa >= uImgAspect
    ? vec2(0.5 + c.x, 0.5 - c.y * (uImgAspect / sa))
    : vec2(0.5 + c.x * (sa / uImgAspect), 0.5 - c.y);

  // the cluster hangs from an off-screen stem and swings like a pendulum
  vec2 suv = rotateAround(uv, vec2(0.5, 0.05), sin(t * 0.45) * 0.006);

  // each flower also pivots around its own attachment, at its own rhythm
  float wl = smoothstep(0.47, 0.40, uv.x);
  suv = rotateAround(suv, vec2(0.40, 0.33), sin(t * 0.7) * 0.012 * wl);
  suv = rotateAround(suv, vec2(0.575, 0.29), sin(t * 0.62 + 2.1) * 0.010 * (1.0 - wl));

  // faint tremor of the petals
  suv += (vec2(noise(uv * 6.0 + t * 0.3), noise(uv * 6.0 + 7.3 - t * 0.3)) - 0.5) * 0.0025;

  // The photo's own border is black, so clamping keeps the edges black. The
  // original discarded out-of-range samples instead, which cut slivers at the
  // window edge once the rotation pushed samples outside.
  vec3 col = texture2D(uImg, clamp(suv, 0.0, 1.0)).rgb;

  // soft light sliding across the petals roughly every 15 s
  float petal = smoothstep(0.35, 0.8, dot(col, vec3(0.333)));
  float k = suv.x * 0.8 - suv.y * 0.6;
  float pos = mod(t * 0.1, 1.6) - 0.6;
  float band = exp(-pow((k - pos) / 0.08, 2.0));
  col += (1.0 - col) * band * petal * 0.35;

  gl_FragColor = vec4(col * uBright, 1.0);
}`;

export interface BackgroundOptions {
    brightness: number;
    zoom: number;
    fps: number;
    dprCap: number;
}

function compile(gl: WebGLRenderingContext, type: number, src: string) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader compile failed");
    return sh;
}

export class LysBackground {
    private canvas?: HTMLCanvasElement;
    private gl?: WebGLRenderingContext;
    private program?: WebGLProgram;
    private buffer?: WebGLBuffer;
    private texture?: WebGLTexture;
    private raf = 0;
    private lastFrame = -Infinity;
    private width = 0;
    private height = 0;
    private stopped = false;

    private uRes?: WebGLUniformLocation | null;
    private uTime?: WebGLUniformLocation | null;
    private uBright?: WebGLUniformLocation | null;
    private uZoom?: WebGLUniformLocation | null;

    constructor(private opts: BackgroundOptions) { }

    async start() {
        const canvas = document.createElement("canvas");
        canvas.className = "vc-lys-canvas";
        document.body.prepend(canvas);
        this.canvas = canvas;

        const gl = (canvas.getContext("webgl2", { antialias: false, alpha: false })
            ?? canvas.getContext("webgl", { antialias: false, alpha: false })) as WebGLRenderingContext | null;
        if (!gl) {
            logger.error("No WebGL context; wallpaper disabled");
            return;
        }
        this.gl = gl;

        const program = gl.createProgram()!;
        const vs = compile(gl, gl.VERTEX_SHADER, VERT);
        const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "link failed");
        gl.useProgram(program);
        // The program keeps them alive; detaching lets them free with the shaders.
        gl.detachShader(program, vs);
        gl.detachShader(program, fs);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        this.program = program;

        this.buffer = gl.createBuffer()!;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const aPos = gl.getAttribLocation(program, "aPos");
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        const img = await new Promise<HTMLImageElement>((res, rej) => {
            const i = new Image();
            i.onload = () => res(i);
            i.onerror = () => rej(new Error("wallpaper failed to decode"));
            i.src = LYS_IMAGE;
        });
        // stop() may have run while the image decoded
        if (this.stopped) return;

        this.texture = gl.createTexture()!;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        const mips = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
        if (mips) gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        gl.uniform1i(gl.getUniformLocation(program, "uImg"), 0);
        gl.uniform1f(gl.getUniformLocation(program, "uImgAspect"), IMG_ASPECT);
        this.uRes = gl.getUniformLocation(program, "uRes");
        this.uTime = gl.getUniformLocation(program, "uTime");
        this.uBright = gl.getUniformLocation(program, "uBright");
        this.uZoom = gl.getUniformLocation(program, "uZoom");

        window.addEventListener("resize", this.resize);
        this.resize();
        this.raf = requestAnimationFrame(this.frame);
    }

    update(opts: BackgroundOptions) {
        const dprChanged = opts.dprCap !== this.opts.dprCap;
        this.opts = opts;
        if (dprChanged) this.resize();
    }

    stop() {
        this.stopped = true;
        cancelAnimationFrame(this.raf);
        window.removeEventListener("resize", this.resize);

        const { gl } = this;
        if (gl) {
            if (this.texture) gl.deleteTexture(this.texture);
            if (this.buffer) gl.deleteBuffer(this.buffer);
            if (this.program) gl.deleteProgram(this.program);
            // Browsers cap live WebGL contexts, so toggling the plugin must not leak one.
            gl.getExtension("WEBGL_lose_context")?.loseContext();
        }
        this.canvas?.remove();
        this.canvas = this.gl = this.program = this.buffer = this.texture = undefined;
    }

    private resize = () => {
        const { gl, canvas } = this;
        if (!gl || !canvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, this.opts.dprCap);
        this.width = canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
        this.height = canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
        gl.viewport(0, 0, this.width, this.height);
    };

    private frame = (now: number) => {
        this.raf = requestAnimationFrame(this.frame);
        if (document.hidden) return;

        // The motion has 9-15 s periods, so capping well under the display rate
        // is indistinguishable and costs proportionally less.
        const minDelta = 1000 / this.opts.fps;
        if (now - this.lastFrame < minDelta - 0.5) return;
        this.lastFrame = now;

        const { gl } = this;
        if (!gl) return;
        gl.uniform2f(this.uRes!, this.width, this.height);
        gl.uniform1f(this.uTime!, now / 1000);
        gl.uniform1f(this.uBright!, this.opts.brightness);
        gl.uniform1f(this.uZoom!, this.opts.zoom);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
}
