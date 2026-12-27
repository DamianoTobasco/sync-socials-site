// Generated from sync-socials-app/src/components/ui/eclipse.ts.
const TAU = Math.PI * 2;
const clamp = (t) => Math.max(0, Math.min(1, t));
const mix = (x, y, t) => x + (y - x) * t;
function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function generator(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
const W = (100 * 19) / 9,
  X = W - 50,
  R = 43.4;
// Map the craters to a sphere. Horizontal travel of one radius turns it one radian.
// Only the longitudes revealed by this particular switch need to be baked.
function makeMoon(n) {
  const radius = n / 2,
    turn = (X - 50) / R;
  const zero = Math.ceil((Math.PI / 2 + turn) * radius) + 2;
  const width = zero + Math.ceil((Math.PI / 2) * radius) + 3;
  const height = new Float32Array(width * n);
  const basalt = new Float32Array(width * n);
  const rand = generator(721);
  const grid = Float32Array.from({ length: 65536 }, () => rand() - 0.5);
  function noise(x, y, z) {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z);
    const at = (j * 256 + i + k * 7919) & 65535,
      next = (at + 7919) & 65535;
    const dx = smooth(0, 1, x - i),
      dy = smooth(0, 1, y - j);
    const near = mix(
      mix(grid[at], grid[(at + 1) & 65535], dx),
      mix(grid[(at + 256) & 65535], grid[(at + 257) & 65535], dx),
      dy,
    );
    const far = mix(
      mix(grid[next], grid[(next + 1) & 65535], dx),
      mix(grid[(next + 256) & 65535], grid[(next + 257) & 65535], dx),
      dy,
    );
    return mix(near, far, smooth(0, 1, z - k));
  }
  const ring = Float32Array.from({ length: n }, (_, j) => Math.sqrt(1 - ((j + 0.5) / radius - 1) ** 2));
  // Sample the stone in 3D to avoid pinching the texture at the poles.
  const right = Float32Array.from({ length: width }, (_, i) => Math.sin((i - zero) / radius));
  const forward = Float32Array.from({ length: width }, (_, i) => Math.cos((i - zero) / radius));
  for (let j = 0; j < n; j++)
    for (let i = 0; i < width; i++) {
      const k = j * width + i,
        v = (j + 0.5) / n,
        u = 0.5 + 0.5 * ring[j] * right[i],
        w = 0.5 - 0.5 * ring[j] * forward[i];
      const m =
        noise(u * 5 + 8, v * 5 + 11, w * 5) +
        0.55 * noise(u * 10, v * 10, w * 10) +
        0.29 * noise(u * 24, v * 24, w * 24) +
        0.18 * noise(u * 52, v * 52, w * 52) +
        0.13 * noise(u * 105, v * 105, w * 105);
      basalt[k] = 0.85 * m - 0.34 * smooth(0.1, 0.22, m) + 0.09 * (rand() - 0.5);
      height[k] =
        0.004 * m +
        0.002 * noise(u * 32, v * 32, w * 32) +
        0.0009 * noise(u * 74, v * 74, w * 74) +
        0.00046 * ring[j] * rand();
    }
  // Use distance on the globe so a crater foreshortens as it reaches either edge.
  function crater(longitude, y, r, depth) {
    const h = Math.sqrt(1 - y * y),
      cx = zero + longitude * radius,
      cy = (y + 1) * radius - 0.5;
    const ry = r * 1.48,
      span = ry * 2 >= h ? Math.PI : Math.asin((ry * 2) / h);
    const left = Math.max(0, Math.floor(cx - span * radius));
    const right = Math.min(width - 1, Math.ceil(cx + span * radius));
    const bottom = Math.min(n - 1, Math.ceil(cy + ry * n));
    for (let j = Math.max(0, Math.floor(cy - ry * n)); j <= bottom; j++) {
      const dy = (j - cy) / radius;
      for (let i = left; i <= right; i++) {
        const d = (i - cx) / radius;
        const chord2 = dy * dy + (h - ring[j]) ** 2 + 2 * h * ring[j] * (1 - Math.cos(d));
        const t = Math.sqrt(chord2) / (r * 2),
          k = j * width + i;
        height[k] += r * depth * (0.092 * Math.exp(-((t - 1) ** 2) * 27) - 0.22 * (1 - smooth(0.28, 1, t)));
        basalt[k] -= depth * 0.32 * (1 - smooth(0.7, 1, t));
      }
    }
  }
  for (let i = 0; i < 785; i++)
    crater(
      (i / 785 - 0.5) * TAU - turn / 2,
      2 * rand() - 1,
      0.003 + 0.026 * rand() ** 4,
      0.27 + 0.54 * rand(),
    );
  for (const [x, y, r] of [
    [0.24, 0.51, 0.058],
    [0.28, 0.42, 0.021],
    [0.41, 0.74, 0.045],
    [0.54, 0.26, 0.039],
    [0.55, 0.48, 0.023],
    [0.75, 0.32, 0.051],
    [0.71, 0.65, 0.03],
    [0.77, 0.7, 0.014],
    [0.44, 0.83, 0.018],
  ]) {
    crater(Math.asin((2 * x - 1) / Math.sqrt(1 - (2 * y - 1) ** 2)), 2 * y - 1, r, 1.15);
  }
  for (const [lon, y, r] of [
    [-1.34, -0.22, 0.062],
    [-1.43, -0.03, 0.024],
    [-1.7, 0.47, 0.041],
    [-2.28, -0.42, 0.04],
    [-2.03, 0.14, 0.053],
    [-2.84, -0.08, 0.05],
  ])
    crater(lon, y, r, 1.08);
  // Store surface slopes in the moon's own coordinate system. They turn with
  // the terrain, while the sun, shadows and eclipse ring stay in screen space.
  const east = new Float32Array(width * n),
    south = new Float32Array(width * n);
  for (let j = 0; j < n; j++)
    for (let i = 1; i < width - 1; i++) {
      const k = j * width + i;
      east[k] = ((height[k + 1] - height[k - 1]) * n * 0.45) / ring[j];
      if (j > 0 && j < n - 1) south[k] = (height[k + width] - height[k - width]) * n * 0.45 * ring[j];
    }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext("2d"),
    frame = ctx.createImageData(n, n),
    out = frame.data;
  const longitude = new Float32Array(n * n),
    z = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) / radius - 1,
        y = (j + 0.5) / radius - 1,
        l = Math.hypot(x, y),
        k = j * n + i;
      if (l >= 1) continue;
      z[k] = Math.sqrt(1 - l * l);
      longitude[k] = zero + radius * Math.atan2(x, z[k]);
      out[4 * k + 3] = clamp((1 - l) * radius) * 255;
    }
  let last = -1;
  return function shade(p, night) {
    if (p === last) return canvas;
    last = p;
    const offset = turn * radius * p;
    for (let j = 0; j < n; j++) {
      const y = (j + 0.5) / radius - 1,
        h = ring[j];
      for (let i = 0; i < n; i++) {
        const k = j * n + i,
          front = z[k];
        if (!front) continue;
        const x = (i + 0.5) / radius - 1,
          u = longitude[k] - offset;
        const column = Math.floor(u),
          at = j * width + column,
          f = u - column;
        const rock = mix(basalt[at], basalt[at + 1], f);
        const a = mix(east[at], east[at + 1], f),
          b = mix(south[at], south[at + 1], f);
        const sx = (a * front - b * x * y) / h,
          sy = b * h,
          sz = (-a * x - b * front * y) / h;
        const sun = smooth(-0.23, 0.34, x - 0.47 * front - 0.045 * y - 0.85 * sx + 0.12 * sy + 0.39 * sz);
        const day = 165 + 31 * front - y * 33 + 17 * x + rock * 102 - sx * 73 + sy * 52;
        const shadow = 8 + 9 * front - 5 * y - 5 * x + rock * 10 + 12 * (1 - front * front) ** 5;
        out[4 * k] = mix(Math.min(255, day + sun * 89), shadow - 3, night);
        out[4 * k + 1] = mix(Math.min(255, day + sun * 74), shadow, night);
        out[4 * k + 2] = mix(Math.min(255, day + 4 + sun * 47), shadow + 6, night);
      }
    }
    ctx.putImageData(frame, 0, 0);
    return canvas;
  };
}
let moon;
function disk(c, x, y, r, color) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = color;
  c.fill();
}
function glow(c, x, y, r, stops) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [k, v] of stops) g.addColorStop(k, v);
  disk(c, x, y, r, g);
}
const specks = generator(332);
const stars = Array.from({ length: 33 }, () => [
  17 + specks() * 100,
  16 + specks() * 68,
  0.6 + specks() ** 3 * 1.7,
  0.35 + specks() * 0.65,
]);
function render(control, p, flash = 0) {
  const { ctx: c, canvas, el } = control;
  if (!canvas.width) return;
  const x = mix(50, X, p),
    night = smooth(0.29, 0.97, p),
    total = smooth(0.84, 1, p);
  el.style.setProperty("--night", String(night));
  c.resetTransform();
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.setTransform(canvas.width / (W * 2), 0, 0, canvas.height / 300, canvas.width / 4, canvas.height / 2);
  if (night > 0)
    for (const [sx, sy, r, a] of stars) {
      c.globalAlpha = a * night * 0.91;
      disk(c, sx, sy - 50, r, "#d6e6ff");
      if (r > 1.8)
        glow(c, sx, sy - 50, 7, [
          [0, "#cbe7ff99"],
          [1, "#b7d1ff00"],
        ]);
    }
  // Solar disk and soft spill on the track.
  c.globalAlpha = (1 - total) * 0.93;
  glow(c, X, 0, 131, [
    [0, "#fffed8"],
    [0.31, "#fff7bf"],
    [0.46, "#ffe29873"],
    [0.72, "#ffdf9a25"],
    [1, "#ffda9c00"],
  ]);
  c.globalAlpha = 1;
  glow(c, X, 0, R - 0.5, [
    [0, "#fffef2"],
    [0.65, "#fffdda"],
    [0.88, "#fff6ac"],
    [0.98, "#ffce53"],
    [1, "#ffbb42"],
  ]);
  if (night > 0) {
    c.globalAlpha = night;
    glow(c, X, 0, R - 0.45, [
      [0, "#ffdb8b"],
      [0.86, "#ffbb64"],
      [1, "#ff8e2e"],
    ]);
  }
  if (total > 0) {
    c.globalAlpha = total * 0.86;
    glow(c, X, 0, 108, [
      [0, "#ffe5b2"],
      [0.393, "#fff4d8"],
      [0.43, "#ffe5c685"],
      [0.49, "#f9e0c544"],
      [0.63, "#eacfb81c"],
      [1, "#efd8b600"],
    ]);
    c.save();
    c.translate(X, 0);
    for (let i = 0; i < 95; i++) {
      c.rotate(2.39996);
      c.globalAlpha = (0.03 + 0.055 * Math.cos(i * 3) ** 2) * total;
      c.fillStyle = "#ffe7c8";
      c.beginPath();
      c.moveTo(R, -0.8);
      c.lineTo(R + 4 + Math.sin(i * 77) ** 8 * 15, 0);
      c.lineTo(R, 1);
      c.fill();
    }
    c.restore();
  }
  c.save();
  c.translate(x, 0);
  c.globalAlpha = 1 - night;
  c.shadowColor = "rgba(30,26,24,.45)";
  c.shadowOffsetX = -canvas.height * 0.018;
  c.shadowOffsetY = canvas.height * 0.014;
  c.shadowBlur = canvas.height * 0.042;
  disk(c, 0, 0, R - 0.55, "#696864");
  c.restore();
  c.globalAlpha = 1;
  moon ?? (moon = makeMoon(136));
  c.drawImage(moon(p, night), x - R, -R, R * 2, R * 2);
  if (total > 0) {
    c.globalAlpha = total;
    const rim = c.createLinearGradient(X - R, -R, X + R, R);
    ["#fff5cb", "#dcddf4", "#fff9ec", "#ffd4a4", "#f5f1de"].forEach((col, i) => rim.addColorStop(i / 4, col));
    c.beginPath();
    c.arc(x, 0, R, 0, TAU);
    c.strokeStyle = rim;
    c.lineWidth = 2.38;
    c.stroke();
  }
  if (flash > 0) {
    c.globalAlpha = flash;
    glow(c, x + R, -3, 78, [
      [0, "#fff"],
      [0.1, "#ffffef"],
      [0.32, "#ffca8b91"],
      [1, "#ffae5800"],
    ]);
    glow(c, x + R, -3, 14, [
      [0, "white"],
      [0.25, "#fffde4"],
      [1, "#ffefbb00"],
    ]);
  }
  c.globalAlpha = 1;
}
// Trails wind around the sun. Their orbital speed drops as the cloud disperses.
function corona(el, night) {
  const box = el.getBoundingClientRect();
  const r = box.height * 0.434;
  const outer = Math.min(300, innerWidth * 0.52);
  const side = Math.ceil((outer + r + 10) * 2);
  const sheet = document.createElement("canvas");
  sheet.setAttribute("aria-hidden", "true");
  sheet.className = "eclipse-dust";
  const scale = Math.min(devicePixelRatio, 2);
  sheet.width = sheet.height = Math.ceil(side * scale);
  sheet.style.width = sheet.style.height = side + "px";
  sheet.style.viewTransitionName = "eclipse-sparks";
  document.body.append(sheet);
  const c = sheet.getContext("2d");
  c.scale(scale, scale);
  c.translate(side / 2, side / 2);
  c.lineCap = "round";
  const rand = generator(5462);
  const count = 820;
  const points = Array.from({ length: count }, (_, i) => {
    const band = rand();
    return {
      phase: ((i % 3) * TAU) / 3 + (rand() - 0.5) * (i % 4 ? 0.97 : 2.96),
      spin: 5 + 1.8 * rand(),
      lag: rand() * 0.16,
      speed: 0.12 + 0.88 * band ** 1.25,
      size: (0.49 + rand() ** 3 * 1.14) * 0.89,
      opacity: 0.42 + rand() * 0.58,
      trail: 0.016 + 0.023 * rand(),
      color: i % 5,
      twinkle: rand() * 8,
      scatter: rand() - 0.5,
    };
  });
  const amber = ["#fffce5", "#ffe792", "#ff9640", "#ffbb67", "#fff6ce"];
  const embers = ["#ff8365", "#ffb379", "#ff504a", "#ffb876", "#ffa154"];
  const ice = ["#9386ff", "#aacbff", "#ff9c9b", "#cfe5ff", "#e5f4ff"];
  function draw(t, p) {
    const b = el.getBoundingClientRect();
    sheet.style.left = b.left + b.width - b.height / 2 - side / 2 + "px";
    sheet.style.top = b.top + b.height / 2 - side / 2 + "px";
    c.clearRect(-side / 2, -side / 2, side, side);
    if (!b.width || t <= 0 || t >= 1) return;
    const age = night ? t : (1 - t) ** 1.33;
    const light = smooth(0, 0.041, age) * (1 - smooth(0.28, 0.99, age));
    const core = smooth(0, 0.025, age) * (1 - smooth(0.07, 0.37, age));
    c.globalAlpha = core * 0.36;
    glow(c, 0, 0, Math.max(r * 2.9, 92), [
      [0, "#ffcb8700"],
      [0.26, "#ffb86e70"],
      [0.51, "#fe9a5440"],
      [1, "#fa892500"],
    ]);
    for (const d of points) {
      const a = (age - d.lag) / (1 - d.lag);
      if (a <= 0) continue;
      const life = smooth(0, 0.025, a) * (1 - smooth(0.56, 1, a));
      const distance = outer * d.speed;
      const radius = r + 1 + distance * (1 - (1 - a) ** 2.3);
      const angle = d.phase - d.spin * (1 - (1 - a) ** 3) + a * d.scatter * 2.7;
      const trail = d.trail * (1 - a) ** 1.8;
      const tip = angle + trail * (5.7 * (1 - d.speed) + 1.7);
      const tail = Math.max(r + 1, radius - distance * trail * 0.9);
      const intensity = light * life * d.opacity * (0.84 + 0.16 * Math.sin(51 * a + d.twinkle));
      if (intensity < 0.015) continue;
      c.globalAlpha = clamp(intensity * (night ? 1 : 1.22));
      const stage = age + 0.16 * d.scatter;
      c.strokeStyle = (
        stage < 0.245 ? (night ? amber : embers) : stage < (night ? 0.42 : 0.59) ? embers : ice
      )[d.color];
      c.lineWidth = d.size * (1.52 - 0.95 * a);
      c.beginPath();
      c.moveTo(Math.cos(tip) * tail, Math.sin(tip) * tail);
      c.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      c.stroke();
    }
    // At first contact the visible crescent emits sparks behind the lunar limb.
    if (p < 1) {
      c.globalCompositeOperation = "destination-out";
      c.globalAlpha = 1;
      disk(c, (p - 1) * (b.width - b.height), 0, r, "black");
      c.globalCompositeOperation = "source-over";
    }
  }
  return { draw, sheet };
}
/**
 * Connect the visible and responsive copies to a single theme and animation.
 * Return a disposer so client navigation never leaves a canvas or listeners behind.
 */
export function mountEclipse(controls, key, defaultDark) {
  if (!controls.length) return () => {};
  const root = document.documentElement;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const observer =
    typeof ResizeObserver === "function"
      ? new ResizeObserver((entries) => {
          for (const entry of entries) {
            const control = switches.find((item) => item.el === entry.target);
            if (control) resize(control);
          }
        })
      : null;
  function fromStorage(value) {
    return value === "dark" || (value !== "light" && defaultDark);
  }
  function readTheme() {
    try {
      return fromStorage(localStorage.getItem(key));
    } catch {
      return fromStorage(root.dataset.theme ?? null);
    }
  }
  let dark = readTheme();
  let position = Number(dark);
  let moving = null;
  let drag = null;
  let transition = null;
  const switches = [];
  showTheme();
  for (const el of controls) {
    el.classList.add("eclipse-toggle");
    el.setAttribute("role", "switch");
    el.setAttribute("aria-checked", String(dark));
    el.setAttribute("aria-label", "Dark mode");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      el.classList.add("eclipse-basic");
      el.replaceChildren();
      continue;
    }
    const recess = document.createElement("span"),
      shade = document.createElement("span");
    recess.className = "eclipse-recess";
    shade.className = "eclipse-shade";
    canvas.className = "eclipse-sky";
    for (const part of [recess, shade, canvas]) part.setAttribute("aria-hidden", "true");
    el.replaceChildren(recess, shade, canvas);
    const control = { el, canvas, ctx };
    switches.push(control);
    observer?.observe(el);
    resize(control);
  }
  function resize(control) {
    const { el, canvas } = control;
    if (!el.offsetWidth) return;
    const ratio = Math.max(2, Math.min(devicePixelRatio, 3));
    const width = Math.ceil(el.offsetWidth * 2 * ratio),
      height = Math.ceil(el.offsetHeight * 3 * ratio);
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    render(control, position);
  }
  if (!observer) window.addEventListener("resize", () => switches.forEach(resize), options);
  function paint(p, flash = 0) {
    position = p;
    for (const sw of switches) if (sw.el.offsetWidth) render(sw, p, flash);
  }
  function showTheme() {
    if (controller.signal.aborted) return;
    const theme = dark ? "dark" : "light";
    if (root.dataset.theme !== theme) root.dataset.theme = theme;
  }
  function clearTransition() {
    if (transition) transition.skipTransition();
    transition = null;
    root.classList.remove("eclipse-fade");
    for (const el of controls) el.style.removeProperty("view-transition-name");
  }
  function fade(el) {
    if (!document.startViewTransition || motion.matches || document.hidden) return showTheme();
    clearTransition();
    el.style.viewTransitionName = "eclipse-switch";
    root.classList.add("eclipse-fade");
    const vt = (transition = document.startViewTransition(showTheme));
    vt.ready.catch(() => {});
    vt.finished.then(() => {
      if (transition === vt) {
        transition = null;
        clearTransition();
      }
    });
  }
  function stop() {
    if (moving) {
      cancelAnimationFrame(moving.frame);
      moving.dust?.sheet.remove();
      moving = null;
    }
    clearTransition();
  }
  function setTheme(el, next, { immediate = false, save = true } = {}) {
    stop();
    const changed = dark !== next;
    dark = next;
    for (const button of controls) button.setAttribute("aria-checked", String(next));
    if (save) {
      try {
        localStorage.setItem(key, next ? "dark" : "light");
      } catch {}
    }
    const end = Number(next);
    if (immediate || motion.matches || document.hidden || !switches.length) {
      showTheme();
      paint(end);
      return;
    }
    const start = performance.now(),
      initial = position;
    const duration = changed ? 330 + Math.abs(end - initial) * 280 : 220;
    const delay = next ? duration * 0.5 : 0;
    const life = next ? 2180 : 1420;
    const dusty = changed ? corona(el, next) : null;
    const state = (moving = { dust: dusty, frame: 0 });
    let flipped = root.dataset.theme === (next ? "dark" : "light");
    function frame(now) {
      if (moving !== state) return;
      const ms = Math.max(0, now - start),
        t = clamp(ms / duration);
      if (!flipped && ms >= duration * (next ? 0.39 : 0.34)) {
        flipped = true;
        fade(el);
      }
      if (t < 1 || position !== end || ms < duration + 250) {
        const p = mix(initial, end, smooth(0, 1, t));
        const flash = changed ? Math.exp(-(((ms - duration * (next ? 0.83 : 0.18)) / 117) ** 2)) : 0;
        paint(p, flash);
      }
      if (dusty) dusty.draw((ms - delay) / life, position);
      if (ms < (dusty ? life + delay : duration)) state.frame = requestAnimationFrame(frame);
      else {
        dusty?.sheet.remove();
        moving = null;
        paint(end);
      }
    }
    state.frame = requestAnimationFrame(frame);
  }
  for (const el of controls) {
    let suppressClick = false;
    el.addEventListener(
      "pointerdown",
      (e) => {
        if (!e.isPrimary || e.button !== 0 || drag || !switches.length) return;
        suppressClick = false;
        drag = { el, id: e.pointerId, base: position, x: e.clientX, slid: false };
        el.setPointerCapture?.(e.pointerId);
      },
      options,
    );
    el.addEventListener(
      "pointermove",
      (e) => {
        if (!drag || drag.el !== el || drag.id !== e.pointerId) return;
        const dx = e.clientX - drag.x;
        if (!drag.slid) {
          if (Math.abs(dx) < 4) return;
          drag.slid = true;
          stop();
          showTheme();
        }
        paint(clamp(drag.base + dx / (el.offsetWidth - el.offsetHeight)));
      },
      options,
    );
    function release(e) {
      if (!drag || drag.el !== el || e.pointerId !== drag.id) return;
      const { slid } = drag;
      drag = null;
      if (slid) {
        suppressClick = true;
        setTheme(el, e.type === "pointerup" ? position >= 0.5 : dark);
      }
    }
    el.addEventListener("pointerup", release, options);
    el.addEventListener("pointercancel", release, options);
    el.addEventListener("lostpointercapture", release, options);
    el.addEventListener(
      "click",
      (e) => {
        if (suppressClick && e.detail) {
          suppressClick = false;
          return;
        }
        setTheme(el, !dark);
      },
      options,
    );
    el.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          setTheme(el, e.key === "ArrowRight");
        }
      },
      options,
    );
  }
  function recover(next) {
    drag = null;
    setTheme(controls[0], next, { immediate: true, save: false });
  }
  window.addEventListener(
    "storage",
    (e) => {
      if (e.key === key || e.key === null) recover(readTheme());
    },
    options,
  );
  window.addEventListener(
    "pageshow",
    (e) => {
      if (e.persisted) recover(readTheme());
    },
    options,
  );
  motion.addEventListener("change", () => recover(dark), options);
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) recover(dark);
    },
    options,
  );
  return () => {
    stop();
    showTheme();
    controller.abort();
    observer?.disconnect();
    for (const el of controls) {
      el.replaceChildren();
      el.classList.remove("eclipse-basic");
      el.style.removeProperty("--night");
    }
  };
}
