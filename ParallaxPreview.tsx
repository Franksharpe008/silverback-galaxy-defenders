import React, { useEffect, useRef, useState } from "react";

/**
 * Silverback: Galaxy Defenders — Parallax Background Preview (v2)
 * ----------------------------------------------------------------
 * Upgrades:
 * - Cosmic "clouds" (moving space fog/nebula bands) layered behind stars
 * - Planetary SURFACE phases with parallax horizon + mountain silhouettes
 * - Distant planets & moons (persistent background bodies with slow parallax)
 * - Existing stages kept: stars → nebula → planet fly-by → asteroids → comets
 * - Palette swap when surface changes (to feel like "new planet")
 * - CRT effect + speed slider retained
 */

// --- Small helpers ---------------------------------------------------------
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b));
const rand = (min: number, max: number) => Math.random() * (max - min) + min;
const pick = <T,>(arr: T[]): T => arr[(Math.random() * arr.length) | 0];

// --- Types -----------------------------------------------------------------
/** @.vscode/extensions/redhat.vscode-xml-0.29.0-darwin-x64/docs/images/Features/JumpToTypeDefinitionXSD.gif {{x:number,y:number,speed:number,size:number,alpha:number}} Star */
/** @.vscode/extensions/redhat.vscode-xml-0.29.0-darwin-x64/docs/images/Features/JumpToTypeDefinitionXSD.gif {{x:number,y:number,r:number,hue:number,alpha:number,speed:number}} Planet */
/** @.vscode/extensions/redhat.vscode-xml-0.29.0-darwin-x64/docs/images/Features/JumpToTypeDefinitionXSD.gif {{x:number,y:number,vx:number,vy:number,size:number,alpha:number}} Asteroid */
/** @.vscode/extensions/redhat.vscode-xml-0.29.0-darwin-x64/docs/images/Features/JumpToTypeDefinitionXSD.gif {{x:number,y:number,life:number,vx:number,vy:number}} Comet */
/** @.vscode/extensions/redhat.vscode-xml-0.29.0-darwin-x64/docs/images/Features/JumpToTypeDefinitionXSD.gif {{x:number,y:number,r:number,hue:number,alpha:number,parallax:number}} DistantBody */

// --- Theme palettes ---------------------------------------------------------
const PALETTES = {
  deep: {
    bg: "#070a12",
    fog1: 215,
    fog2: 260,
    silver: "#d5dbe3",
  },
  dune: {
    bg: "#0b0a0f",
    fog1: 28,
    fog2: 340,
    silver: "#e3dccf",
  },
  glacial: {
    bg: "#05090f",
    fog1: 195,
    fog2: 210,
    silver: "#dbe9f7",
  },
} as const;

type PaletteKey = keyof typeof PALETTES;

// --- Config ----------------------------------------------------------------
const STAGES: Array<
  | "stars"
  | "nebula"
  | "surfaceA"
  | "planet"
  | "asteroids"
  | "comets"
  | "surfaceB"
> = ["stars", "nebula", "surfaceA", "planet", "asteroids", "comets", "surfaceB"];

const STAGE_DURATIONS: Record<string, number> = {
  stars: 10_000,
  nebula: 12_000,
  surfaceA: 12_000,
  planet: 10_000,
  asteroids: 12_000,
  comets: 8_000,
  surfaceB: 14_000,
};

// --- Component --------------------------------------------------------------
const ParallaxPreview: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [crtOn, setCrtOn] = useState(true);
  const [speed, setSpeed] = useState(1);

  // Scene objects
  const starsFar = useRef<any[]>([]);
  const starsMid = useRef<any[]>([]);
  const starsNear = useRef<any[]>([]);

  const fogOffset = useRef(0); // cosmic clouds scroll
  const fogAlpha = useRef(0.35);

  const nebulaAlpha = useRef(0);
  const nebulaHue = useRef(rand(200, 280));

  const planet: React.MutableRefObject<any | null> = useRef(null);
  const asteroids = useRef<any[]>([]);
  const comets = useRef<any[]>([]);

  const distantBodies = useRef<any[]>([]); // slow parallax planets/moons

  const stage = useRef<(typeof STAGES)[number]>("stars");
  const stageStart = useRef(performance.now());

  const paletteKey = useRef<PaletteKey>("deep");

  // Helpers -----------------------------------------------------------------
  const spawnStars = (count: number, spdMin: number, spdMax: number, sizeMin: number, sizeMax: number) => {
    const c = canvasRef.current!;
    const list: any[] = [];
    for (let i = 0; i < count; i++) {
      list.push({
        x: Math.random() * c.width,
        y: Math.random() * c.height,
        speed: rand(spdMin, spdMax),
        size: rand(sizeMin, sizeMax),
        alpha: rand(0.4, 1),
      });
    }
    return list;
  };

  const seedDistantBodies = () => {
    const c = canvasRef.current!;
    const arr: any[] = [];
    const count = 4 + (Math.random() * 3) | 0;
    for (let i = 0; i < count; i++) {
      arr.push({
        x: Math.random() * c.width,
        y: Math.random() * c.height * 0.7,
        r: rand(18, 46),
        hue: rand(160, 320),
        alpha: rand(0.25, 0.6),
        parallax: rand(0.1, 0.25),
      });
    }
    distantBodies.current = arr;
  };

  // Responsive resize -------------------------------------------------------
  useEffect(() => {
    const c = canvasRef.current!;
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const handle = () => {
      const { innerWidth: w, innerHeight: h } = window;
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
      c.style.width = w + "px";
      c.style.height = h + "px";
      const ctx = c.getContext("2d")!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      starsFar.current = spawnStars(160, 0.08, 0.18, 0.5, 1.0);
      starsMid.current = spawnStars(110, 0.18, 0.35, 0.8, 1.6);
      starsNear.current = spawnStars(70, 0.35, 0.75, 1.0, 2.2);
      seedDistantBodies();
    };
    handle();
    window.addEventListener("resize", handle);
    return () => window.removeEventListener("resize", handle);
  }, []);

  // Stage cycling -----------------------------------------------------------
  useEffect(() => {
    const cycle = (now: number) => {
      const key = stage.current;
      const dur = STAGE_DURATIONS[key] || 10_000;
      if (now - stageStart.current > dur) {
        // advance stage
        const idx = (STAGES.indexOf(stage.current) + 1) % STAGES.length;
        stage.current = STAGES[idx];
        stageStart.current = now;

        if (stage.current === "nebula") {
          nebulaHue.current = rand(190, 300);
        }
        if (stage.current === "planet") {
          // spawn a planet entering from the right
          const c = canvasRef.current!;
          const r = rand(40, 90);
          planet.current = {
            x: c.width + r + 50,
            y: rand(c.height * 0.25, c.height * 0.75),
            r,
            hue: rand(180, 260),
            alpha: 0.0,
            speed: rand(0.25, 0.5),
          };
        }
        if (stage.current === "asteroids") {
          asteroids.current = [];
          const c = canvasRef.current!;
          for (let i = 0; i < 60; i++) {
            asteroids.current.push({
              x: rand(0, c.width * 1.5),
              y: rand(0, c.height),
              vx: -rand(0.8, 2.2),
              vy: rand(-0.15, 0.15),
              size: rand(1.5, 3.5),
              alpha: rand(0.5, 1),
            });
          }
        }
        if (stage.current === "comets") {
          comets.current = [];
          const c = canvasRef.current!;
          for (let i = 0; i < 12; i++) {
            const dir = rand(-0.6, -0.3);
            comets.current.push({
              x: rand(c.width * 0.2, c.width * 1.2),
              y: rand(-c.height * 0.2, c.height * 0.6),
              life: rand(0.8, 1.6),
              vx: dir * rand(1.2, 2.6),
              vy: rand(0.4, 1.2),
            });
          }
        }
        if (stage.current === "surfaceA") {
          paletteKey.current = pick(["dune", "glacial"]);
        }
        if (stage.current === "surfaceB") {
          // ensure a different palette than last surface
          const opts = (Object.keys(PALETTES) as PaletteKey[]).filter((k) => k !== paletteKey.current);
          paletteKey.current = pick(opts);
          // refresh distant bodies to feel like a new sky
          seedDistantBodies();
        }
      }
      return requestAnimationFrame(() => cycle(performance.now()));
    };
    const id = cycle(performance.now());
    return () => cancelAnimationFrame(id);
  }, []);

  // Main animation loop -----------------------------------------------------
  useEffect(() => {
    const c = canvasRef.current!;
    const ctx = c.getContext("2d")!;

    const drawCosmicFog = () => {
      const pal = PALETTES[paletteKey.current];
      fogOffset.current -= 0.2 * speed; // slow drift
      const bands = 3;
      for (let i = 0; i < bands; i++) {
        const y = ((i * c.height) / bands + (fogOffset.current * (i + 1))) % c.height;
        const hue = i % 2 === 0 ? pal.fog1 : pal.fog2;
        const grad = ctx.createLinearGradient(0, y, c.width, y + c.height * 0.25);
        grad.addColorStop(0, `hsla(${hue}, 70%, 55%, ${fogAlpha.current * 0.18})`);
        grad.addColorStop(0.5, `hsla(${hue + 20}, 80%, 50%, ${fogAlpha.current * 0.10})`);
        grad.addColorStop(1, `hsla(${hue + 40}, 80%, 45%, ${fogAlpha.current * 0.06})`);
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.globalCompositeOperation = "source-over";
      }
    };

    const drawStars = (list: any[], brightness: number = 1) => {
      for (let s of list) {
        s.x -= s.speed * speed;
        if (s.x < -4) s.x = c.width + rand(0, 40);
        ctx.globalAlpha = clamp(s.alpha * brightness, 0, 1);
        ctx.fillStyle = s.size > 1.2 ? "rgba(200,220,255,0.85)" : "rgba(200,220,255,0.35)";
        ctx.fillRect(s.x, s.y, s.size, s.size);
        if (Math.random() < 0.002) s.alpha = rand(0.5, 1);
      }
      ctx.globalAlpha = 1;
    };

    const drawNebula = () => {
      const target = stage.current === "nebula" ? 0.6 : 0.0;
      nebulaAlpha.current = nebulaAlpha.current + (target - nebulaAlpha.current) * 0.02;
      if (nebulaAlpha.current < 0.01) return;
      const grad = ctx.createRadialGradient(
        c.width * 0.6,
        c.height * 0.45,
        50,
        c.width * 0.5,
        c.height * 0.6,
        Math.max(c.width, c.height)
      );
      const hue = nebulaHue.current;
      grad.addColorStop(0, `hsla(${hue}, 90%, 70%, ${nebulaAlpha.current * 0.7})`);
      grad.addColorStop(0.5, `hsla(${hue + 30}, 80%, 55%, ${nebulaAlpha.current * 0.5})`);
      grad.addColorStop(1, `hsla(${hue + 60}, 70%, 35%, ${nebulaAlpha.current * 0.25})`);
      ctx.fillStyle = grad;
      ctx.globalCompositeOperation = "screen";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.globalCompositeOperation = "source-over";
    };

    const drawDistantBodies = () => {
      const pal = PALETTES[paletteKey.current];
      for (const b of distantBodies.current) {
        b.x -= b.parallax * speed; // slow parallax drift
        if (b.x < -b.r) b.x = c.width + b.r; // loop around
        ctx.save();
        ctx.globalAlpha = b.alpha;
        const grd = ctx.createRadialGradient(b.x - b.r * 0.2, b.y - b.r * 0.2, b.r * 0.2, b.x, b.y, b.r);
        grd.addColorStop(0, `hsl(${b.hue},70%,75%)`);
        grd.addColorStop(1, `hsl(${b.hue},50%,35%)`);
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        // subtle rim light
        ctx.strokeStyle = `hsla(${b.hue + 40},80%,70%,0.35)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.r * 1.15, b.r * 0.28, -0.35, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    };

    const drawPlanetFlyby = () => {
      const p = planet.current;
      if (!p) return;
      p.alpha = clamp(p.alpha + 0.02, 0, 0.9);
      p.x -= p.speed * 1.5 * speed;
      ctx.save();
      ctx.globalAlpha = p.alpha;
      const grd = ctx.createRadialGradient(p.x - p.r * 0.2, p.y - p.r * 0.2, p.r * 0.2, p.x, p.y, p.r);
      grd.addColorStop(0, `hsl(${p.hue},70%,75%)`);
      grd.addColorStop(1, `hsl(${p.hue},60%,35%)`);
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `hsla(${p.hue + 60}, 80%, 70%, 0.5)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r * 1.3, p.r * 0.35, -0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (p.x < -p.r - 40) planet.current = null;
    };

    const drawAsteroids = () => {
      if (stage.current !== "asteroids" && asteroids.current.length === 0) return;
      const list = asteroids.current;
      for (let a of list) {
        a.x += a.vx * speed;
        a.y += a.vy * speed;
        if (a.x < -8) {
          a.x = c.width + rand(0, 40);
          a.y = rand(0, c.height);
        }
        ctx.globalAlpha = a.alpha;
        ctx.fillStyle = PALETTES[paletteKey.current].silver;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(a.x - a.size, a.y + a.size * 0.6);
        ctx.lineTo(a.x - a.size * 0.2, a.y + a.size * 0.9);
        ctx.lineTo(a.x + a.size * 0.4, a.y + a.size * 0.2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const drawComets = () => {
      if (stage.current !== "comets" && comets.current.length === 0) return;
      const list = comets.current;
      ctx.save();
      for (let i = list.length - 1; i >= 0; i--) {
        const m = list[i];
        m.x += m.vx * speed;
        m.y += m.vy * speed;
        m.life -= 0.01;
        const trail = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 20, m.y - m.vy * 20);
        trail.addColorStop(0, "rgba(255,255,255,0.9)");
        trail.addColorStop(1, "rgba(120,220,255,0.0)");
        ctx.strokeStyle = trail;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - m.vx * 18, m.y - m.vy * 18);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(m.x, m.y, 2, 2);
        if (m.life <= 0) list.splice(i, 1);
      }
      ctx.restore();
    };

    const drawSurfaceParallax = () => {
      // visible during surface stages
      if (stage.current !== "surfaceA" && stage.current !== "surfaceB") return;
      const pal = PALETTES[paletteKey.current];

      // horizon gradient
      const g = ctx.createLinearGradient(0, c.height * 0.55, 0, c.height);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0.65)");
      ctx.fillStyle = g;
      ctx.fillRect(0, c.height * 0.55, c.width, c.height * 0.45);

      // mountains layers (parallax)
      const layers = [
        { h: 0.80, amp: 14, speedMul: 0.35, alpha: 0.35 },
        { h: 0.86, amp: 22, speedMul: 0.55, alpha: 0.45 },
        { h: 0.92, amp: 30, speedMul: 0.85, alpha: 0.65 },
      ];
      const baseHue = paletteKey.current === "dune" ? 25 : paletteKey.current === "glacial" ? 200 : 260;
      const t = performance.now() * 0.0002;
      layers.forEach((L, i) => {
        ctx.save();
        ctx.globalAlpha = L.alpha;
        ctx.fillStyle = `hsl(${baseHue + i * 8}, 40%, ${35 - i * 6}%)`;
        ctx.beginPath();
        const yBase = c.height * L.h;
        for (let x = 0; x <= c.width + 10; x += 10) {
          const y = yBase + Math.sin((x + t * 600 * L.speedMul) * 0.01) * L.amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.lineTo(c.width, c.height);
        ctx.lineTo(0, c.height);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });
    };

    const drawCRT = () => {
      if (!crtOn) return;
      // scanlines
      ctx.save();
      ctx.globalAlpha = 0.08;
      for (let y = 0; y < c.height; y += 3) {
        ctx.fillStyle = "#000";
        ctx.fillRect(0, y, c.width, 1);
      }
      ctx.restore();
      // vignette
      const v = ctx.createRadialGradient(c.width * 0.5, c.height * 0.5, 0, c.width * 0.5, c.height * 0.5, Math.max(c.width, c.height) * 0.7);
      v.addColorStop(0, "rgba(0,0,0,0)");
      v.addColorStop(1, "rgba(0,0,0,0.25)");
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, c.width, c.height);
    };

    const loop = () => {
      const pal = PALETTES[paletteKey.current];

      // clear background (palette-based)
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, c.width, c.height);

      // cosmic fog first (behind far stars)
      drawCosmicFog();

      // parallax stars & space elements
      drawStars(starsFar.current, 0.9);
      drawDistantBodies();
      drawNebula();
      drawStars(starsMid.current, 1);
      drawPlanetFlyby();
      drawAsteroids();
      drawStars(starsNear.current, 1.1);
      drawComets();

      // surface horizon if applicable (foreground backdrop)
      drawSurfaceParallax();

      drawCRT();

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [crtOn, speed]);

  return (
    <div className="w-screen h-screen relative bg-black">
      <canvas ref={canvasRef} className="block w-full h-full" />
      {/* UI Overlay */}
      <div className="pointer-events-auto absolute left-4 top-4 flex gap-3 items-center bg-black/40 backdrop-blur-sm text-white px-4 py-3 rounded-2xl shadow-xl border border-white/10">
        <div className="font-bold tracking-wide">SILVERBACK • Galaxy Defenders</div>
        <div className="hidden md:flex items-center gap-2">
          <label className="text-xs opacity-80">Speed</label>
          <input
            type="range"
            min={0.5}
            max={2}
            step={0.1}
            value={speed}
            onChange={(e) => setSpeed(parseFloat(e.target.value))}
          />
          <button
            className="ml-2 px-3 py-1 rounded-full text-xs bg-white/10 hover:bg-white/20 border border-white/20"
            onClick={() => setCrtOn((v) => !v)}
          >
            {crtOn ? "CRT: ON" : "CRT: OFF"}
          </button>
        </div>
      </div>
      <div className="absolute right-4 bottom-4 text-white/70 text-xs bg-black/40 rounded-lg px-3 py-2 border border-white/10 space-y-1">
        <div>Stages evolve: Stars → Nebula → Surface A → Planet → Asteroids → Comets → Surface B → repeat</div>
        <div>Cosmic fog + distant planets/moons run continuously with slow parallax.</div>
        <div>Toggle CRT, adjust speed; responsive to window size.</div>
      </div>
    </div>
  );
};

export default ParallaxPreview;