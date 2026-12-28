import { castShadow, hangToFit } from "../src/geometry.js";

// Every scene is drawn from its width and height alone, so the small preview and
// the full-size download are the same picture.

export const finishes = {
  dark: { light: "#45413d", base: "#1d1b1a", dark: "#0c0b0a", paper: "#232120" },
  warm: { light: "#e0b57e", base: "#b98650", dark: "#855a30", paper: "#ead9bd" },
  light: { light: "#ffffff", base: "#eceae6", dark: "#bdb9b2", paper: "#fbfaf7" },
};

export const scenes = {
  posters: { label: "Posters", most: 12, fit: null, draw: drawPosters },
  phones: { label: "Phones", most: 3, fit: "fill", draw: drawPhones },
  laptop: { label: "Laptop", most: 1, fit: "fill", draw: drawLaptop },
  cards: { label: "Business cards", most: 2, fit: "all", draw: drawCards },
  book: { label: "Book", most: 1, fit: "fill", draw: drawBook },
  sign: { label: "Logo sign", most: 1, fit: null, finish: false, draw: drawSign },
};

/**
 * @param {HTMLCanvasElement} canvas its width and height set the picture's size
 * @param {{scene: string, images: CanvasImageSource[], wall: string | null,
 *   finish: string, fit: "fill" | "all", lamp: {x: number, y: number}}} options
 *   wall is a colour, or null for a transparent background; the lamp runs from 0 to 1.
 */
export function drawMockup(canvas, { scene, images, wall, finish, fit, lamp }) {
  const ctx = canvas.getContext("2d");
  const { width: W, height: H } = canvas;
  const view = {
    ctx,
    W,
    H,
    S: Math.min(W, H),
    lamp: { x: lamp.x * W, y: lamp.y * H, z: Math.max(W, H) * 0.42 },
    finish: finishes[finish],
    fit,
  };
  ctx.reset();
  ctx.imageSmoothingQuality = "high";
  if (wall) paintWall(view, wall);
  scenes[scene].draw(view, images.slice(0, scenes[scene].most));
}

export const ratioOf = (image) => (image.naturalWidth || image.width || 3) / (image.naturalHeight || image.height || 4);

function paintWall({ ctx, W, H, lamp }, colour) {
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, W, H);
  const reach = Math.hypot(W, H);
  const pool = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, reach);
  pool.addColorStop(0, "rgb(255 246 226 / 0.34)");
  pool.addColorStop(0.3, "rgb(255 246 226 / 0)");
  pool.addColorStop(0.301, "rgb(12 9 6 / 0)");
  pool.addColorStop(1, "rgb(12 9 6 / 0.66)");
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, W, H);
}

// Draws a shape twice for its shadow: a long soft one cast by the lamp and a tight
// one where it meets the wall. Canvas shadows ignore rotation, as real ones do.
function withShadow(view, centre, depth, paint) {
  const { ctx } = view;
  const cast = castShadow(centre, view.lamp, depth);
  for (const [reach, blur, strength] of [[1, 1.5, 0.5], [0.25, 0.35, 0.4]]) {
    ctx.save();
    ctx.shadowColor = `rgb(10 7 4 / ${strength})`;
    ctx.shadowBlur = depth * blur;
    ctx.shadowOffsetX = cast.x * reach;
    ctx.shadowOffsetY = cast.y * reach + depth * 0.45 * reach;
    paint();
    ctx.restore();
  }
  return cast;
}

const shade = (ctx, amount) => (ctx.fillStyle = `rgb(12 9 6 / ${amount})`);

function box(ctx, x, y, w, h, radius = 0) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
}

function sheen({ ctx, finish }, x, y, w, h) {
  const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
  gradient.addColorStop(0, finish.light);
  gradient.addColorStop(0.45, finish.base);
  gradient.addColorStop(1, finish.dark);
  return gradient;
}

// Fills the area from the top, as a screen would, or shows the whole image centred.
function place(ctx, image, x, y, w, h, fit, top = false) {
  const ratio = ratioOf(image);
  const wider = ratio > w / h;
  const byHeight = fit === "fill" ? wider : !wider;
  const dw = byHeight ? h * ratio : w;
  const dh = byHeight ? h : w / ratio;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(image, x + (w - dw) / 2, fit === "fill" && top ? y : y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function drawPosters(view, images) {
  const { ctx, W, H, S } = view;
  const margin = S * 0.08;
  const hung = hangToFit(images.map((image) => ({ ratio: ratioOf(image) })), W - margin * 2, H - margin * 2);
  const border = hung.size * 0.04;
  const mount = hung.size * 0.1;
  const top = (H - hung.height) / 2;
  hung.frames.forEach(({ x, y, w, h }, index) => {
    x += margin;
    y += top;
    const cast = withShadow(view, { x: x + w / 2, y: y + h / 2 }, hung.size * 0.075, () => {
      ctx.fillStyle = sheen(view, x, y, w, h);
      ctx.fillRect(x, y, w, h);
    });
    ctx.fillStyle = "#faf8f3";
    ctx.fillRect(x + border, y + border, w - border * 2, h - border * 2);
    // The frame stands above the mat, so it drops a thin shadow along the top and left.
    shade(ctx, 0.16);
    ctx.fillRect(x + border, y + border, w - border * 2, border * 0.4);
    ctx.fillRect(x + border, y + border, border * 0.3, h - border * 2);
    ctx.drawImage(images[index], x + mount, y + mount, w - mount * 2, h - mount * 2);
    shade(ctx, cast.dim * 0.36);
    ctx.fillRect(x, y, w, h);
  });
}

function drawPhones(view, images) {
  const { ctx, W, H, S, finish, fit } = view;
  const count = images.length;
  const tall = Math.min(H * 0.8, (W * 0.8) / (0.49 + (count - 1) * 0.42));
  const wide = tall * 0.49;
  const spots = {
    1: [[0, 0, -7]],
    2: [[-0.56, 0.02, -8], [0.56, -0.02, 7]],
    3: [[-0.86, 0.03, -10], [0.86, 0.03, 10], [0, -0.02, 0]],
  }[count];
  // The first image goes on the front phone, which is drawn last.
  const order = count === 3 ? [1, 2, 0] : images.map((_, index) => index);
  spots.forEach(([dx, dy, turn], spot) => {
    const centre = { x: W / 2 + dx * wide, y: H / 2 + dy * tall };
    const at = (paint) => {
      ctx.save();
      ctx.translate(centre.x, centre.y);
      ctx.rotate((turn * Math.PI) / 180);
      paint(-wide / 2, -tall / 2);
      ctx.restore();
    };
    const corner = wide * 0.155;
    const cast = withShadow(view, centre, S * 0.05, () =>
      at((x, y) => {
        ctx.fillStyle = sheen(view, x, y, wide, tall);
        box(ctx, x, y, wide, tall, corner);
        ctx.fill();
      }),
    );
    at((x, y) => {
      const rim = wide * 0.018;
      ctx.fillStyle = "#070707";
      box(ctx, x + rim, y + rim, wide - rim * 2, tall - rim * 2, corner - rim);
      ctx.fill();
      const edge = wide * 0.045;
      const [sx, sy, sw, sh] = [x + edge, y + edge, wide - edge * 2, tall - edge * 2];
      ctx.save();
      box(ctx, sx, sy, sw, sh, corner - edge);
      ctx.clip();
      ctx.fillStyle = fit === "all" ? finish.paper : "#fff";
      ctx.fillRect(sx, sy, sw, sh);
      place(ctx, images[order[spot]], sx, sy, sw, sh, fit);
      glare(ctx, sx, sy, sw, sh);
      ctx.restore();
      ctx.fillStyle = "#070707";
      box(ctx, -wide * 0.13, sy + wide * 0.035, wide * 0.26, wide * 0.07, wide * 0.035);
      ctx.fill();
      shade(ctx, cast.dim * 0.24);
      box(ctx, x, y, wide, tall, corner);
      ctx.fill();
    });
  });
}

function glare(ctx, x, y, w, h) {
  const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
  gradient.addColorStop(0, "rgb(255 255 255 / 0.13)");
  gradient.addColorStop(0.42, "rgb(255 255 255 / 0.03)");
  gradient.addColorStop(0.421, "rgb(255 255 255 / 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, w, h);
}

function drawLaptop(view, [image]) {
  const { ctx, W, H, S, finish, fit } = view;
  const wide = Math.min(W * 0.72, H * 0.98);
  const tall = wide * 0.645;
  const x = (W - wide) / 2;
  const y = (H - tall * 1.08) / 2;
  const corner = wide * 0.022;
  const baseTop = y + tall;
  const baseTall = wide * 0.034;
  const lip = wide * 0.085;
  const base = () => {
    ctx.beginPath();
    ctx.moveTo(x - lip, baseTop);
    ctx.lineTo(x + wide + lip, baseTop);
    ctx.lineTo(x + wide + lip, baseTop + baseTall * 0.4);
    ctx.quadraticCurveTo(x + wide + lip, baseTop + baseTall, x + wide + lip - baseTall * 2, baseTop + baseTall);
    ctx.lineTo(x - lip + baseTall * 2, baseTop + baseTall);
    ctx.quadraticCurveTo(x - lip, baseTop + baseTall, x - lip, baseTop + baseTall * 0.4);
    ctx.closePath();
  };
  // It stands on a surface, so a wide flat shadow sits under it.
  ctx.save();
  ctx.filter = `blur(${S * 0.018}px)`;
  shade(ctx, 0.55);
  ctx.beginPath();
  ctx.ellipse(W / 2, baseTop + baseTall * 1.15, wide * 0.6, wide * 0.022, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const cast = withShadow(view, { x: W / 2, y: y + tall / 2 }, S * 0.05, () => {
    ctx.fillStyle = sheen(view, x, y, wide, tall);
    box(ctx, x, y, wide, tall + corner, [corner, corner, 0, 0]);
    ctx.fill();
  });
  const rim = wide * 0.004;
  ctx.fillStyle = "#0a0a0a";
  box(ctx, x + rim, y + rim, wide - rim * 2, tall - rim, [corner - rim, corner - rim, 0, 0]);
  ctx.fill();
  const edge = wide * 0.022;
  const [sx, sy, sw, sh] = [x + edge, y + edge, wide - edge * 2, (wide - edge * 2) * 0.625];
  ctx.fillStyle = fit === "all" ? finish.paper : "#fff";
  ctx.fillRect(sx, sy, sw, sh);
  place(ctx, image, sx, sy, sw, sh, fit, true);
  glare(ctx, sx, sy, sw, sh);

  const metal = ctx.createLinearGradient(0, baseTop, 0, baseTop + baseTall);
  metal.addColorStop(0, finish.light);
  metal.addColorStop(0.25, finish.base);
  metal.addColorStop(1, finish.dark);
  ctx.fillStyle = metal;
  base();
  ctx.fill();
  shade(ctx, 0.28);
  box(ctx, W / 2 - wide * 0.075, baseTop, wide * 0.15, baseTall * 0.36, [0, 0, baseTall * 0.3, baseTall * 0.3]);
  ctx.fill();
  shade(ctx, cast.dim * 0.2);
  box(ctx, x, y, wide, tall, [corner, corner, 0, 0]);
  ctx.fill();
}

function drawCards(view, images) {
  const { ctx, W, H, S, finish, fit } = view;
  const wide = Math.min(W * 0.52, H * 0.78);
  const tall = wide / 1.75;
  const spread = W / H < 1 ? [0.12, 0.62] : [0.3, 0.36];
  const cards = [
    { image: images[1], x: W / 2 + wide * spread[0], y: H / 2 - tall * spread[1], turn: 9 },
    { image: images[0], x: W / 2 - wide * spread[0], y: H / 2 + tall * spread[1], turn: -7 },
  ];
  for (const { image, x, y, turn } of cards) {
    const at = (paint) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((turn * Math.PI) / 180);
      paint();
      ctx.restore();
    };
    const corner = wide * 0.012;
    const cast = withShadow(view, { x, y }, S * 0.022, () =>
      at(() => {
        ctx.fillStyle = finish.paper;
        box(ctx, -wide / 2, -tall / 2, wide, tall, corner);
        ctx.fill();
      }),
    );
    at(() => {
      ctx.save();
      box(ctx, -wide / 2, -tall / 2, wide, tall, corner);
      ctx.clip();
      const pad = fit === "all" ? tall * 0.2 : 0;
      if (image) place(ctx, image, -wide / 2 + pad, -tall / 2 + pad, wide - pad * 2, tall - pad * 2, fit);
      else {
        // With one image, the second card shows a plain back in the finish's colour.
        ctx.fillStyle = sheen(view, -wide / 2, -tall / 2, wide, tall);
        ctx.fillRect(-wide / 2, -tall / 2, wide, tall);
      }
      shade(ctx, cast.dim * 0.26);
      ctx.fillRect(-wide / 2, -tall / 2, wide, tall);
      ctx.restore();
    });
  }
}

function drawBook(view, [image]) {
  const { ctx, W, H, S, finish, fit } = view;
  const tall = Math.min(H * 0.68, W * 0.86);
  const wide = tall * 0.68;
  const thick = tall * 0.13;
  // Three edges meet at the near corner; the cover and the spine both run back from it.
  const across = { x: 0.95, y: -0.1 };
  const back = { x: -0.72, y: -0.24 };
  const total = wide * across.x - thick * back.x;
  const corner = { x: (W - total) / 2 - thick * back.x, y: (H - tall) / 2 + wide * 0.07 };
  const side = (origin, u, length, height, paint) => {
    ctx.save();
    ctx.transform(u.x, u.y, 0, 1, origin.x, origin.y);
    paint(length, height);
    ctx.restore();
  };

  ctx.save();
  const away = castShadow({ x: W / 2, y: H / 2 }, view.lamp, S * 0.09);
  ctx.filter = `blur(${S * 0.02}px)`;
  shade(ctx, 0.5);
  ctx.beginPath();
  const floor = corner.y + tall;
  ctx.moveTo(corner.x, floor + S * 0.006);
  ctx.lineTo(corner.x + wide * across.x, floor + wide * across.y);
  ctx.lineTo(corner.x + wide * across.x + away.x + S * 0.05, floor + wide * across.y - S * 0.03);
  ctx.lineTo(corner.x + thick * back.x + away.x - S * 0.03, floor + thick * back.y - S * 0.03);
  ctx.lineTo(corner.x + thick * back.x, floor + thick * back.y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // The page block, seen from just above.
  const u = { x: wide * across.x, y: wide * across.y };
  const v = { x: thick * back.x, y: thick * back.y };
  ctx.beginPath();
  ctx.moveTo(corner.x, corner.y);
  ctx.lineTo(corner.x + u.x, corner.y + u.y);
  ctx.lineTo(corner.x + u.x + v.x, corner.y + u.y + v.y);
  ctx.lineTo(corner.x + v.x, corner.y + v.y);
  ctx.closePath();
  ctx.fillStyle = "#efe8d8";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = "rgb(90 70 40 / 0.22)";
  ctx.lineWidth = S * 0.0012;
  for (let i = 1; i < 7; i++) {
    const t = i / 7;
    ctx.beginPath();
    ctx.moveTo(corner.x + v.x * t, corner.y + v.y * t);
    ctx.lineTo(corner.x + v.x * t + u.x, corner.y + v.y * t + u.y);
    ctx.stroke();
  }
  ctx.restore();

  side({ x: corner.x + v.x, y: corner.y + v.y }, { x: -back.x, y: -back.y }, thick, tall, (w, h) => {
    const round = ctx.createLinearGradient(0, 0, w, 0);
    round.addColorStop(0, finish.dark);
    round.addColorStop(0.55, finish.base);
    round.addColorStop(1, finish.dark);
    ctx.fillStyle = round;
    ctx.fillRect(0, 0, w, h);
  });
  side(corner, across, wide, tall, (w, h) => {
    ctx.fillStyle = finish.paper;
    ctx.fillRect(0, 0, w, h);
    const pad = fit === "all" ? w * 0.12 : 0;
    place(ctx, image, pad, pad, w - pad * 2, h - pad * 2, fit);
    // The hinge where the cover folds, and light sliding across the board.
    const hinge = ctx.createLinearGradient(0, 0, w * 0.075, 0);
    hinge.addColorStop(0, "rgb(0 0 0 / 0.3)");
    hinge.addColorStop(0.3, "rgb(255 255 255 / 0.2)");
    hinge.addColorStop(0.72, "rgb(0 0 0 / 0.24)");
    hinge.addColorStop(1, "rgb(0 0 0 / 0)");
    ctx.fillStyle = hinge;
    ctx.fillRect(0, 0, w * 0.075, h);
    const slide = ctx.createLinearGradient(0, 0, w, h);
    const fromLeft = view.lamp.x < W / 2;
    slide.addColorStop(0, fromLeft ? "rgb(255 255 255 / 0.12)" : "rgb(0 0 0 / 0.2)");
    slide.addColorStop(1, fromLeft ? "rgb(0 0 0 / 0.2)" : "rgb(255 255 255 / 0.12)");
    ctx.fillStyle = slide;
    ctx.fillRect(0, 0, w, h);
  });
}

function drawSign(view, [image]) {
  const { ctx, W, H, S } = view;
  const ratio = ratioOf(image);
  const wide = Math.min(W * 0.62, H * 0.56 * ratio);
  const tall = wide / ratio;
  const x = (W - wide) / 2;
  const y = (H - tall) / 2;
  const cast = withShadow(view, { x: W / 2, y: H / 2 }, S * 0.045, () => ctx.drawImage(image, x, y, wide, tall));

  // A darkened copy, stepped away from the lamp, gives the letters their thickness.
  const edge = new OffscreenCanvas(Math.ceil(wide), Math.ceil(tall));
  const dark = edge.getContext("2d");
  dark.drawImage(image, 0, 0, wide, tall);
  dark.globalCompositeOperation = "source-atop";
  dark.fillStyle = "rgb(12 9 6 / 0.5)";
  dark.fillRect(0, 0, wide, tall);
  const depth = S * 0.011;
  const length = Math.hypot(cast.x, cast.y + S * 0.02) || 1;
  const steps = Math.max(4, Math.ceil(depth));
  for (let i = steps; i > 0; i--) {
    const by = (depth * i) / steps / length;
    ctx.drawImage(edge, x + cast.x * by, y + (cast.y + S * 0.02) * by, wide, tall);
  }
  ctx.drawImage(image, x, y, wide, tall);
}
