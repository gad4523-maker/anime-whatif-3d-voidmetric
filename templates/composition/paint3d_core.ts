// Voidmetric v8.2 — Original Anime Cel-Painted Canvas2D Texture Engine (Shinkai / MAPPA / Ghibli-inspired!)
// Replaces European storybook cottages/cobbles with crisp modern Japanese/Anime architectural & sky textures:
//   - Hard-edged 3-tone Shinkai cumulus clouds (`animeCloudHD` / `cloudHD`)
//   - Modern Japanese apartment/office glass-and-tile facades with diagonal anime window glare (`animeFacadeHD` / `facadeHD`)
//   - Crisp Tokyo asphalt + zebra crosswalk roads (`roadHD`), clean pale tiled anime sidewalks (`cobbleHD` / `sidewalkHD`)
//   - Vibrant anime grass (`grassHD`), clean concrete/plaster stone (`stoneHD`), dojo/tatami wood (`planksHD`, `beamHD`, `tatamiHD`)
//   - Manga-cracked battle crater concrete (`craterHD`) and glowing anime vending machine / neon sign textures!
import * as THREE from "three";

export function rng(seed: number) {
  let s = seed | 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cache = new Map<string, THREE.CanvasTexture>();
export function ctex(
  key: string,
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, r: () => number) => void,
  repeat = false,
): THREE.CanvasTexture {
  let t = cache.get(key);
  if (!t) {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    let seed = 1;
    for (let i = 0; i < key.length; i++) seed = (seed * 31 + key.charCodeAt(i)) | 0;
    draw(cv.getContext("2d")!, rng(seed));
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    cache.set(key, t);
  }
  return t;
}

export function rep(tex: THREE.CanvasTexture, u: number, v: number): THREE.CanvasTexture {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(u, v);
  t.needsUpdate = true;
  return t;
}

// ---------------- Shinkai / Ghibli 3-tone hard-cel anime cumulus clouds ----------------
export type AnimeCloudPal = { top: string; mid: string; bot: string };
export const ANIME_CLOUD_PALS: Record<"day" | "golden" | "night" | "domain", AnimeCloudPal> = {
  day: { top: "#ffffff", mid: "#cfe6ff", bot: "#88aee8" },
  golden: { top: "#fff2c6", mid: "#ff9e74", bot: "#7f4888" },
  night: { top: "#4f5899", mid: "#2a2d5e", bot: "#151636" },
  domain: { top: "#ffd6df", mid: "#c4385c", bot: "#3d122e" },
};

export function animeCloudHD(seedIdx: number, pal: AnimeCloudPal = ANIME_CLOUD_PALS.day): THREE.CanvasTexture {
  const key = `vmAnimeCloud_${seedIdx}_${pal.top}_${pal.mid}_${pal.bot}`;
  return ctex(key, 640, 320, (g, r) => {
    const puffs: [number, number, number][] = [];
    const n = 7 + (seedIdx % 3);
    for (let i = 0; i < n; i++) {
      const u = i / Math.max(1, n - 1);
      const cx = 115 + u * 410 + (r() - 0.5) * 35;
      const arch = Math.sin(u * Math.PI);
      const cy = 225 - arch * (85 + r() * 48);
      const rad = 46 + arch * 44 + r() * 22;
      puffs.push([cx, cy, rad]);
    }
    const drawMass = (ox: number, oy: number, col: string, scale = 1) => {
      g.fillStyle = col;
      for (const [x, y, rad] of puffs) {
        g.beginPath(); g.arc(x + ox, y + oy, rad * scale, 0, Math.PI * 2); g.fill();
      }
      g.fillRect(110 + ox, 212 + oy, 420, 48 * scale);
    };
    // Crisp 3-band Shinkai cel shadow -> mid -> sunlit cream crown (NO blurry watercolor smudges!)
    drawMass(0, 14, pal.bot, 1.0);
    drawMass(0, 2, pal.mid, 0.96);
    drawMass(-6, -12, pal.top, 0.86);
    // Flat anime cloud base cutoff
    g.globalCompositeOperation = "destination-out";
    g.fillRect(0, 258, 640, 70);
    g.globalCompositeOperation = "source-over";
  });
}

// Legacy alias kept compatible with existing callers
export const cloudHD = (k: number, c?: { top?: string; lit?: string; mid?: string; bot?: string; shade?: string }) =>
  animeCloudHD(k, {
    top: c?.top ?? c?.lit ?? "#ffffff",
    mid: c?.mid ?? "#cfe6ff",
    bot: c?.bot ?? c?.shade ?? "#88aee8",
  });

// ---------------- Modern Japanese / Anime City Building Facades ----------------
export type AnimeFacadeStyle = {
  wall: string;
  trim: string;
  glass: string;
  litGlass?: string;
  night?: boolean;
  balcony?: boolean;
};

export function animeFacadeHD(key: string, wM: number, hM: number, st: AnimeFacadeStyle): THREE.CanvasTexture {
  return ctex(`vmAFac_${key}_${st.wall}_${st.night ? 1 : 0}`, 512, 512, (g, r) => {
    const W = 512, H = 512;
    // Crisp flat concrete/tile base + vertical subtle anime sky bounce
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, st.wall);
    gr.addColorStop(1, "#" + new THREE.Color(st.wall).multiplyScalar(0.90).getHexString());
    g.fillStyle = gr; g.fillRect(0, 0, W, H);

    // Subtle concrete expansion tile grid (modern Tokyo apartment block look!)
    g.strokeStyle = "rgba(18, 22, 38, 0.12)";
    g.lineWidth = 2;
    for (let y = 0; y < H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    for (let x = 0; x < W; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }

    const floors = Math.max(2, Math.min(7, Math.round(hM / 3.0)));
    const cols = Math.max(2, Math.min(5, Math.round(wM / 2.2)));
    const fh = H / floors, cw = W / cols;

    for (let fl = 0; fl < floors; fl++) {
      const y0 = fl * fh;
      // Floor slab concrete trim band
      g.fillStyle = st.trim;
      g.fillRect(0, y0 + fh - 12, W, 12);
      g.fillStyle = "rgba(13,12,18,0.28)";
      g.fillRect(0, y0 + fh - 2, W, 2);

      for (let c = 0; c < cols; c++) {
        const x0 = c * cw + cw * 0.14;
        const ww = cw * 0.72, wh = fh * 0.56, wy = y0 + fh * 0.16;
        const isLit = st.night && r() < 0.55;
        // Bold dark anime window frame
        g.fillStyle = "#181a28";
        g.fillRect(x0 - 4, wy - 4, ww + 8, wh + 8);
        // Window glass (cel sky blue OR warm glowing anime night apartment!)
        g.fillStyle = isLit ? (st.litGlass ?? "#ffe28a") : st.glass;
        g.fillRect(x0, wy, ww, wh);
        // Crisp diagonal Shinkai anime window glare streaks!
        if (!isLit) {
          g.fillStyle = "rgba(255,255,255,0.42)";
          g.beginPath();
          g.moveTo(x0 + ww * 0.12, wy); g.lineTo(x0 + ww * 0.34, wy);
          g.lineTo(x0 + ww * 0.08, wy + wh); g.lineTo(x0, wy + wh);
          g.closePath(); g.fill();
          g.fillStyle = "rgba(255,255,255,0.24)";
          g.beginPath();
          g.moveTo(x0 + ww * 0.44, wy); g.lineTo(x0 + ww * 0.54, wy);
          g.lineTo(x0 + ww * 0.28, wy + wh); g.lineTo(x0 + ww * 0.18, wy + wh);
          g.closePath(); g.fill();
        }
        // Center sliding-window mullion
        g.fillStyle = "#181a28";
        g.fillRect(x0 + ww * 0.5 - 2, wy, 4, wh);

        // Optional Tokyo apartment steel balcony railing!
        if (st.balcony && fl < floors - 1) {
          const ry = wy + wh * 0.62, rh = wh * 0.46;
          g.fillStyle = "rgba(24, 28, 42, 0.32)";
          g.fillRect(x0 - 6, ry, ww + 12, rh);
          g.strokeStyle = "#1b1d2a"; g.lineWidth = 3;
          g.strokeRect(x0 - 6, ry, ww + 12, rh);
          for (let k = 1; k < 5; k++) {
            const rx = x0 - 6 + ((ww + 12) * k) / 5;
            g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx, ry + rh); g.stroke();
          }
        }
      }
    }
  });
}

// Backwards-compatible wrapper for legacy callers
export const facadeHD = (key: string, w: number, h: number, st: { wall: string; shutter?: string }) =>
  animeFacadeHD(key, w, h, { wall: st.wall, trim: "#d8dce6", glass: "#62b5f2", balcony: true });

// ---------------- Crisp Anime Terrain, Sidewalk, Road, Concrete & Dojo Textures ----------------
export const grassHD = () => ctex("vmAnimeGrassHD", 512, 512, (g, r) => {
  // Vivid Ghibli/Shinkai cel emerald grass (clean flat base + crisp sunlit cel grass blades!)
  g.fillStyle = "#52b84a"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 140; i++) {
    const x = r() * 512, y = r() * 512, rad = 16 + r() * 34;
    g.fillStyle = r() < 0.55 ? "rgba(116, 224, 88, 0.28)" : "rgba(42, 134, 62, 0.22)";
    g.beginPath(); g.ellipse(x, y, rad, rad * 0.55, 0, 0, Math.PI * 2); g.fill();
  }
  // Crisp anime grass tufts
  for (let i = 0; i < 240; i++) {
    const x = r() * 512, y = r() * 512, h = 7 + r() * 10;
    g.strokeStyle = r() < 0.5 ? "#8cf06c" : "#2f8c46";
    g.lineWidth = 2.6; g.lineCap = "round";
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 7, y - h); g.stroke();
  }
}, true);

/** Clean modern Japanese tiled sidewalk pavement (replaces medieval cobblestones!). */
export const sidewalkHD = () => ctex("vmAnimeSidewalkHD", 512, 512, (g, r) => {
  g.fillStyle = "#d4d8e2"; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const shade = (r() - 0.5) * 10;
      g.fillStyle = `rgb(${212 + shade}, ${216 + shade}, ${226 + shade})`;
      g.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  g.strokeStyle = "rgba(42, 48, 68, 0.34)"; g.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
  }
}, true);
export const cobbleHD = sidewalkHD;

/** Modern Japanese city asphalt with clean white edge markings & crisp dashed center line! */
export const roadHD = () => ctex("vmAnimeRoadHD", 512, 512, (g, r) => {
  g.fillStyle = "#565d70"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 380; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.04)" : "rgba(18,22,34,0.08)";
    g.fillRect(r() * 512, r() * 512, 5 + r() * 10, 3 + r() * 5);
  }
  // Crisp white edge lines + bold anime dashed yellow/white divider
  g.fillStyle = "#f2f5fa";
  g.fillRect(0, 22, 512, 14);
  g.fillRect(0, 476, 512, 14);
  g.fillStyle = "#ffe066";
  g.fillRect(24, 244, 185, 24);
  g.fillRect(284, 244, 185, 24);
}, true);

export const stoneHD = (key = "vmAnimeConc", cols = ["#cfd4df", "#c5cbd8", "#d7dce6", "#bec4d2"], seam = "#6f768c") =>
  ctex(key, 512, 512, (g, r) => {
    g.fillStyle = cols[0]; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 128) {
      for (let x = 0; x < 512; x += 256) {
        g.fillStyle = cols[Math.floor(r() * cols.length)];
        g.fillRect(x + 2, y + 2, 252, 124);
        // Architectural concrete form-tie dots (instant modern Japanese concrete cue!)
        g.fillStyle = seam;
        for (const dx of [36, 220]) for (const dy of [30, 98]) {
          g.beginPath(); g.arc(x + dx, y + dy, 3.5, 0, Math.PI * 2); g.fill();
        }
      }
    }
    g.strokeStyle = seam; g.lineWidth = 3;
    for (let y = 0; y <= 512; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
    for (let x = 0; x <= 512; x += 256) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  }, true);

export const roofHD = (col = "#8a94a8") => ctex(`vmAnimeRoof_${col}`, 256, 256, (g) => {
  g.fillStyle = col; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "rgba(18,22,36,0.22)"; g.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
  }
}, true);

export const planksHD = () => ctex("vmAnimeWoodFloorHD", 512, 512, (g, r) => {
  g.fillStyle = "#c9965c"; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    g.fillStyle = `rgb(${198 + (r() - 0.5) * 16}, ${146 + (r() - 0.5) * 12}, ${90 + (r() - 0.5) * 10})`;
    g.fillRect(0, y + 2, 512, 60);
    g.fillStyle = "rgba(70,40,18,0.28)";
    g.fillRect(0, y, 512, 3);
  }
}, true);

export const beamHD = () => ctex("vmAnimeBeamHD", 256, 256, (g) => {
  g.fillStyle = "#9c673e"; g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(42,24,14,0.18)";
  for (let y = 12; y < 256; y += 28) g.fillRect(0, y, 256, 4);
}, true);

export const brick = () => stoneHD("vmAnimeTile", ["#c86a52", "#be604a", "#d2745c", "#b85a44"], "#6e382e");

export const tatamiHD = () => ctex("vmTatamiHD", 512, 512, (g) => {
  g.fillStyle = "#d2c884"; g.fillRect(0, 0, 512, 512);
  g.fillStyle = "rgba(120,108,52,0.12)";
  for (let y = 0; y < 512; y += 6) g.fillRect(0, y, 512, 2);
  g.strokeStyle = "#2d4c3b"; g.lineWidth = 20;
  g.strokeRect(10, 10, 236, 492); g.strokeRect(266, 10, 236, 492);
}, true);

export const craterHD = () => ctex("vmAnimeCraterHD", 512, 512, (g, r) => {
  g.fillStyle = "#8f8580"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(46,38,44,0.18)" : "rgba(218,208,198,0.14)";
    g.beginPath(); g.ellipse(r() * 512, r() * 512, 12 + r() * 34, 8 + r() * 24, r() * 3, 0, 7); g.fill();
  }
  // Crisp manga-style angular shatter cracks!
  g.strokeStyle = "#181320"; g.lineWidth = 5; g.lineJoin = "round";
  for (let i = 0; i < 14; i++) {
    let x = r() * 512, y = r() * 512;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 95; y += (r() - 0.5) * 95; g.lineTo(x, y); }
    g.stroke();
  }
}, true);

/** Iconic Japanese anime vending machine front texture (unlit NOINK)! */
export const vendingMachineTex = () => ctex("vmVendingHD", 256, 512, (g) => {
  g.fillStyle = "#f2f5fa"; g.fillRect(0, 0, 256, 512);
  g.strokeStyle = "#0d0c12"; g.lineWidth = 10; g.strokeRect(5, 5, 246, 502);
  // Bright red/blue top header
  g.fillStyle = "#e03438"; g.fillRect(10, 10, 236, 56);
  g.fillStyle = "#ffffff"; g.font = "900 28px 'Arial Black', sans-serif"; g.textAlign = "center";
  g.fillText("DRINKS", 128, 48);
  // 3 illuminated display rows of colorful cans!
  const cols = ["#36b8ff", "#ffe042", "#ff5852", "#52d668", "#ff9438", "#b478ff"];
  for (let row = 0; row < 3; row++) {
    const ry = 82 + row * 82;
    g.fillStyle = "#e4f4ff"; g.fillRect(20, ry, 216, 68);
    g.strokeStyle = "#0d0c12"; g.lineWidth = 5; g.strokeRect(20, ry, 216, 68);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = cols[(row * 2 + i) % cols.length];
      g.fillRect(28 + i * 34, ry + 14, 24, 38);
      g.strokeStyle = "#0d0c12"; g.lineWidth = 3; g.strokeRect(28 + i * 34, ry + 14, 24, 38);
      // Price button
      g.fillStyle = "#222536"; g.fillRect(28 + i * 34, ry + 56, 24, 8);
    }
  }
  // Coin slot + glowing blue dispensing flap
  g.fillStyle = "#2b3042"; g.fillRect(28, 354, 200, 124);
  g.strokeStyle = "#0d0c12"; g.lineWidth = 6; g.strokeRect(28, 354, 200, 124);
  g.fillStyle = "#62d8ff"; g.fillRect(42, 418, 172, 44);
});
