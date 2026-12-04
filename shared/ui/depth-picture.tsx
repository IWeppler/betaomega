"use client";

import { useEffect, useRef, useState } from "react";

// How far the nearest point travels from the farthest one, as a share of the picture. The picture is zoomed in by the same share so its
// edges never come into view.
const reach = 0.035;
// One slow sway, in milliseconds per turn on each axis: different periods so the path never quite repeats.
const swayX = 9000;
const swayY = 13000;
// Degrees of tilt that take the picture to its full reach.
const tiltRange = 25;

const vertex = `
attribute vec2 corner;
varying vec2 uv;
void main() {
  uv = vec2(corner.x * 0.5 + 0.5, 0.5 - corner.y * 0.5);
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

// Each point is shifted by the offset times its depth around the middle depth, so near things move one way and far things the other.
// A second lookup at the shifted point keeps the edges of near shapes from tearing.
const fragment = `
precision mediump float;
uniform sampler2D picture;
uniform sampler2D depth;
uniform vec2 scale;
uniform vec2 shift;
uniform vec2 offset;
uniform float zoom;
varying vec2 uv;
void main() {
  vec2 at = ((uv - 0.5) * zoom + 0.5) * scale + shift;
  vec2 moved = at + offset * (texture2D(depth, at).r - 0.5);
  moved = at + offset * (texture2D(depth, moved).r - 0.5);
  gl_FragColor = texture2D(picture, moved);
}`;

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.decoding = "async";
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = src;
});

type Orientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };

/**
 * The picture redrawn with WebGL so it sways in depth, after a depth map made once (scripts/make-depth-map.mjs): slowly on its own, or
 * following the phone as it tilts. It covers its box like `object-cover`, anchored at `focus` (0–1 on each axis), and fades in over the
 * plain picture underneath once both files have loaded. Nothing is drawn for people who ask for reduced motion or without WebGL: the
 * plain picture stays.
 */
export function DepthPicture({ src, depth, focus }: { src: string; depth: string; focus: { x: number; y: number } }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const { x: focusX, y: focusY } = focus;

  useEffect(() => {
    const element = canvas.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const gl = element.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
    if (!gl) return;
    let frame = 0;
    let stopped = false;
    const cleanups: (() => void)[] = [];

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const [scale, shift, offset, zoom] = ["scale", "shift", "offset", "zoom"].map(uniform);
    gl.uniform1f(zoom, 1 - reach);

    const texture = (unit: number, image: HTMLImageElement, name: string) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      // Pictures of any size: no mipmaps, clamped at the edges (WebGL 1 allows nothing else for sizes that are not powers of two).
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      gl.uniform1i(uniform(name), unit);
    };

    // The tilt the phone reports, against how it was held when the first reading came: the picture moves when the phone moves.
    let tilt: { x: number; y: number } | null = null;
    let rest: { beta: number; gamma: number } | null = null;
    const onOrientation = ({ beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null) return;
      rest ??= { beta, gamma };
      const clamp = (value: number) => Math.max(-1, Math.min(1, value / tiltRange));
      tilt = { x: clamp(gamma - rest.gamma), y: clamp(beta - rest.beta) };
    };
    const listen = () => {
      window.addEventListener("deviceorientation", onOrientation);
      cleanups.push(() => window.removeEventListener("deviceorientation", onOrientation));
    };
    const orientation = (window as Window & { DeviceOrientationEvent?: Orientation }).DeviceOrientationEvent;
    if (orientation?.requestPermission) {
      // iOS asks the visitor first, and only from a tap: the first tap on the page asks once.
      const ask = () => { orientation.requestPermission!().then((answer) => { if (answer === "granted") listen(); }).catch(() => {}); };
      window.addEventListener("click", ask, { once: true });
      cleanups.push(() => window.removeEventListener("click", ask));
    } else if (orientation) listen();

    let size = { width: 0, height: 0, ratio: 1 };
    const resize = () => {
      const pixels = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.round(element.clientWidth * pixels);
      const height = Math.round(element.clientHeight * pixels);
      if (width === element.width && height === element.height) return;
      element.width = width;
      element.height = height;
      gl.viewport(0, 0, width, height);
      size = { ...size, width, height };
      place();
    };
    // Like object-cover: the picture fills the box and the side that overflows is cropped around the focus.
    const place = () => {
      if (!size.width || !size.height) return;
      const box = size.width / size.height;
      const [scaleX, scaleY] = box > size.ratio ? [1, size.ratio / box] : [box / size.ratio, 1];
      gl.uniform2f(scale, scaleX, scaleY);
      gl.uniform2f(shift, (1 - scaleX) * focusX, (1 - scaleY) * focusY);
    };

    const current = { x: 0, y: 0 };
    const draw = (time: number) => {
      if (stopped) return;
      const target = tilt ?? { x: Math.sin((time / swayX) * Math.PI * 2), y: Math.sin((time / swayY) * Math.PI * 2) * 0.6 };
      // Ease toward the target so a jumpy sensor still moves the picture smoothly.
      current.x += (target.x - current.x) * 0.06;
      current.y += (target.y - current.y) * 0.06;
      gl.uniform2f(offset, current.x * reach, current.y * reach);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      frame = requestAnimationFrame(draw);
    };

    Promise.all([load(src), load(depth)]).then(([picture, map]) => {
      if (stopped) return;
      texture(0, picture, "picture");
      texture(1, map, "depth");
      size.ratio = picture.naturalWidth / picture.naturalHeight;
      const observer = new ResizeObserver(resize);
      observer.observe(element);
      cleanups.push(() => observer.disconnect());
      resize();
      frame = requestAnimationFrame((time) => { draw(time); setReady(true); });
    }).catch(() => {});

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      cleanups.forEach((cleanup) => cleanup());
      // The context is left alive: a canvas has only one, so losing it here would leave a remount (Strict Mode runs effects twice) blank.
      // It goes with the canvas.
    };
  }, [src, depth, focusX, focusY]);

  return <canvas ref={canvas} className={`absolute inset-0 size-full transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} />;
}
