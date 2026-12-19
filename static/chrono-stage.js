(() => {
  /**
   * B11杀 · 王思远「司辰」动态时钟与万象棋子舞台
   * 包含：巨型天文时钟（实时平滑走针 + 反向旋转齿轮环）、
   *       悬空棋子底座光环、3D 视差人物呼吸/残影层、Canvas 时砂粒子与微电弧。
   */
  const SVG_NS = "http://www.w3.org/2000/svg";
  const ROMANS = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  const CARD_ASSET_BASE = "/static/assets/cards/";
  const SGS_CARDS = [
    { file: "slash.png", suit: "♠", rank: "7", red: false },
    { file: "jink.png", suit: "♦", rank: "2", red: true },
    { file: "peach.png", suit: "♥", rank: "3", red: true },
    { file: "analeptic.png", suit: "♠", rank: "9", red: false },
    { file: "lightning.png", suit: "♠", rank: "A", red: false },
    { file: "thunder__slash.png", suit: "♠", rank: "5", red: false },
    { file: "nullification.png", suit: "♣", rank: "Q", red: false },
    { file: "duel.png", suit: "♣", rank: "A", red: false },
    { file: "archery_attack.png", suit: "♥", rank: "A", red: true },
    { file: "savage_assault.png", suit: "♠", rank: "7", red: false },
    { file: "dismantlement.png", suit: "♣", rank: "3", red: false },
    { file: "ex_nihilo.png", suit: "♥", rank: "7", red: true },
  ];

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    return node;
  }

  function buildGearPath(cx, cy, outerR, innerR, teeth, holeR) {
    const pts = [];
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.18;
      const a2 = a0 + step * 0.34;
      const a3 = a0 + step * 0.56;
      const a4 = a0 + step * 0.72;
      pts.push([cx + Math.cos(a0) * innerR, cy + Math.sin(a0) * innerR]);
      pts.push([cx + Math.cos(a1) * innerR, cy + Math.sin(a1) * innerR]);
      pts.push([cx + Math.cos(a2) * outerR, cy + Math.sin(a2) * outerR]);
      pts.push([cx + Math.cos(a3) * outerR, cy + Math.sin(a3) * outerR]);
      pts.push([cx + Math.cos(a4) * innerR, cy + Math.sin(a4) * innerR]);
    }
    let d = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ") + " Z";
    if (holeR > 0) {
      d += ` M${cx + holeR},${cy} A${holeR},${holeR} 0 1,0 ${cx - holeR},${cy} A${holeR},${holeR} 0 1,0 ${cx + holeR},${cy} Z`;
    }
    return d;
  }

  function createClockSVG() {
    const svg = svgEl("svg", {
      viewBox: "0 0 1000 1000",
      class: "chrono-clock-svg",
      "aria-hidden": "true",
    });

    const defs = svgEl("defs");

    const dialGrad = svgEl("radialGradient", { id: "cs-dial", cx: "50%", cy: "50%", r: "50%" });
    dialGrad.append(
      svgEl("stop", { offset: "0%", "stop-color": "#163138", "stop-opacity": "0.34" }),
      svgEl("stop", { offset: "58%", "stop-color": "#0e1d23", "stop-opacity": "0.24" }),
      svgEl("stop", { offset: "86%", "stop-color": "#0a1216", "stop-opacity": "0.14" }),
      svgEl("stop", { offset: "100%", "stop-color": "#07090b", "stop-opacity": "0.0" }),
    );
    defs.appendChild(dialGrad);

    const goldGrad = svgEl("linearGradient", { id: "cs-gold", x1: "0%", y1: "0%", x2: "100%", y2: "100%" });
    goldGrad.append(
      svgEl("stop", { offset: "0%", "stop-color": "#fff1c7" }),
      svgEl("stop", { offset: "45%", "stop-color": "#d4ab5e" }),
      svgEl("stop", { offset: "100%", "stop-color": "#7b5a24" }),
    );
    defs.appendChild(goldGrad);

    const cyanGlow = svgEl("filter", { id: "cs-cyan-glow", x: "-30%", y: "-30%", width: "160%", height: "160%" });
    cyanGlow.append(
      svgEl("feGaussianBlur", { stdDeviation: "4", result: "blur" }),
      svgEl("feMerge", {}),
    );
    cyanGlow.lastChild.append(
      svgEl("feMergeNode", { in: "blur" }),
      svgEl("feMergeNode", { in: "SourceGraphic" }),
    );
    defs.appendChild(cyanGlow);

    svg.appendChild(defs);

    const cx = 500;
    const cy = 500;

    // 仅保留镂空齿轮结构与实时指针（去掉实心表盘、刻度、罗马数字与扫光扇形）
    const gearOuter = svgEl("g", { class: "clock-gear-slow" });
    gearOuter.appendChild(svgEl("path", {
      d: buildGearPath(cx, cy, 488, 466, 48, 444),
      fill: "rgba(212,171,94,0.34)",
      stroke: "url(#cs-gold)",
      "stroke-width": 1.6,
      "fill-rule": "evenodd",
    }));
    svg.appendChild(gearOuter);

    const gearMid = svgEl("g", { class: "clock-gear-rev" });
    gearMid.appendChild(svgEl("path", {
      d: buildGearPath(cx, cy, 336, 308, 24, 266),
      fill: "rgba(212,171,94,0.24)",
      stroke: "url(#cs-gold)",
      "stroke-width": 1.6,
      "fill-rule": "evenodd",
    }));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      gearMid.appendChild(svgEl("line", {
        x1: cx + Math.cos(a) * 28,
        y1: cy + Math.sin(a) * 28,
        x2: cx + Math.cos(a) * 268,
        y2: cy + Math.sin(a) * 268,
        stroke: "rgba(212,171,94,0.34)",
        "stroke-width": 5,
      }));
    }
    svg.appendChild(gearMid);

    const subGearL = svgEl("g", { class: "clock-gear-sub-l" });
    subGearL.appendChild(svgEl("path", {
      d: buildGearPath(355, 420, 78, 64, 14, 34),
      fill: "rgba(75,227,194,0.16)",
      stroke: "rgba(94,242,210,0.52)",
      "stroke-width": 1.5,
      "fill-rule": "evenodd",
    }));
    svg.appendChild(subGearL);

    const subGearR = svgEl("g", { class: "clock-gear-sub-r" });
    subGearR.appendChild(svgEl("path", {
      d: buildGearPath(650, 565, 96, 80, 16, 46),
      fill: "rgba(212,171,94,0.16)",
      stroke: "rgba(232,194,116,0.52)",
      "stroke-width": 1.5,
      "fill-rule": "evenodd",
    }));
    svg.appendChild(subGearR);

    // 保留一圈轻盈罗马数字（位于外齿环与中层齿轮之间，无厚重实心底盘）
    svg.appendChild(svgEl("circle", { cx, cy, r: 438, fill: "none", stroke: "rgba(212,171,94,0.42)", "stroke-width": 1.4 }));
    svg.appendChild(svgEl("circle", { cx, cy, r: 356, fill: "none", stroke: "rgba(212,171,94,0.34)", "stroke-width": 1.2 }));
    for (let i = 0; i < 12; i++) {
      const deg = i * 30;
      const rad = (deg - 90) * (Math.PI / 180);
      const r = 398;
      const x = cx + Math.cos(rad) * r;
      const y = cy + Math.sin(rad) * r;
      const txt = svgEl("text", {
        x: x.toFixed(1),
        y: y.toFixed(1),
        fill: "#edd08e",
        "font-family": "Georgia, 'Times New Roman', serif",
        "font-size": i % 3 === 0 ? "42" : "34",
        "font-weight": "700",
        "text-anchor": "middle",
        "dominant-baseline": "central",
        transform: `rotate(${deg} ${x.toFixed(1)} ${y.toFixed(1)})`,
        opacity: i % 3 === 0 ? "0.96" : "0.82",
      });
      txt.textContent = ROMANS[i];
      svg.appendChild(txt);
    }

    const sweep = svgEl("g"); // 占位保持接口一致
    svg.appendChild(sweep);

    const hourHand = svgEl("g", { class: "hand-hour" });
    hourHand.appendChild(svgEl("path", {
      d: "M500,545 L491,500 L494,340 L486,322 L500,265 L514,322 L506,340 L509,500 Z",
      fill: "url(#cs-gold)",
      stroke: "#2b1d09",
      "stroke-width": 1.5,
    }));
    svg.appendChild(hourHand);

    const minHand = svgEl("g", { class: "hand-minute" });
    minHand.appendChild(svgEl("path", {
      d: "M500,565 L493,500 L496,215 L489,198 L500,132 L511,198 L504,215 L507,500 Z",
      fill: "url(#cs-gold)",
      stroke: "#2b1d09",
      "stroke-width": 1.2,
    }));
    svg.appendChild(minHand);

    const secHand = svgEl("g", { class: "hand-second", filter: "url(#cs-cyan-glow)" });
    secHand.appendChild(svgEl("line", {
      x1: 500,
      y1: 595,
      x2: 500,
      y2: 78,
      stroke: "#5ef2d2",
      "stroke-width": 2.4,
      "stroke-linecap": "round",
    }));
    secHand.appendChild(svgEl("circle", { cx: 500, cy: 120, r: 5, fill: "#d7fff5", stroke: "#5ef2d2", "stroke-width": 1.5 }));
    secHand.appendChild(svgEl("circle", { cx: 500, cy: 582, r: 8, fill: "none", stroke: "#5ef2d2", "stroke-width": 2 }));
    svg.appendChild(secHand);

    svg.appendChild(svgEl("circle", { cx, cy, r: 22, fill: "#1a130b", stroke: "url(#cs-gold)", "stroke-width": 4 }));
    svg.appendChild(svgEl("circle", { cx, cy, r: 9, fill: "#5ef2d2", filter: "url(#cs-cyan-glow)" }));

    return { svg, hourHand, minHand, secHand, sweep, cx, cy };
  }

  function createMiniClock(cx, cy, r, tone, opacity, handSpeedSec) {
    const g = svgEl("g", { opacity, filter: "url(#cs-drift-sketch)" });
    const stroke = tone === "cyan" ? "rgba(136, 224, 206, 0.58)" : "rgba(214, 184, 126, 0.62)";
    const fill = tone === "cyan" ? "rgba(24, 42, 48, 0.28)" : "rgba(34, 30, 24, 0.26)";

    // 极简手绘表冠小环
    g.appendChild(svgEl("circle", { cx, cy: cy - r - r * 0.14, r: r * 0.11, fill: "none", stroke, "stroke-width": 2 }));

    // 简单双圈表盘 + 4 个主方位小点（柔和不杂乱）
    g.appendChild(svgEl("circle", { cx, cy, r, fill, stroke, "stroke-width": 2.4 }));
    g.appendChild(svgEl("circle", { cx, cy, r: r * 0.84, fill: "none", stroke, "stroke-width": 1.1, opacity: "0.55" }));
    for (let i = 0; i < 4; i++) {
      const a = (i * 90) * (Math.PI / 180);
      g.appendChild(svgEl("circle", {
        cx: (cx + Math.cos(a) * r * 0.72).toFixed(1),
        cy: (cy + Math.sin(a) * r * 0.72).toFixed(1),
        r: Math.max(2, r * 0.028),
        fill: stroke,
      }));
    }

    // 缓慢旋转的纤细手绘指针
    const handLong = svgEl("line", {
      x1: cx, y1: cy + r * 0.1, x2: cx, y2: cy - r * 0.58,
      stroke, "stroke-width": 1.8, "stroke-linecap": "round",
      class: "drift-hand",
      style: `transform-origin:${cx}px ${cy}px; animation-duration:${handSpeedSec}s`,
    });
    const handShort = svgEl("line", {
      x1: cx, y1: cy + r * 0.08, x2: cx + r * 0.34, y2: cy - r * 0.2,
      stroke, "stroke-width": 2.2, "stroke-linecap": "round",
      class: "drift-hand-rev",
      style: `transform-origin:${cx}px ${cy}px; animation-duration:${handSpeedSec * 3.8}s`,
    });
    g.append(handShort, handLong);
    g.appendChild(svgEl("circle", { cx, cy, r: Math.max(2.6, r * 0.045), fill: stroke }));
    return g;
  }

  function createDriftLayer() {
    const svg = svgEl("svg", {
      viewBox: "0 0 1920 1080",
      preserveAspectRatio: "xMidYMid slice",
      class: "chrono-drift-svg",
      "aria-hidden": "true",
    });

    const defs = svgEl("defs");
    const driftSketch = svgEl("filter", { id: "cs-drift-sketch", x: "-10%", y: "-10%", width: "120%", height: "120%" });
    driftSketch.append(
      svgEl("feTurbulence", { type: "fractalNoise", baseFrequency: "0.02", numOctaves: "2", seed: "19", result: "n" }),
      svgEl("feDisplacementMap", { in: "SourceGraphic", in2: "n", scale: "2.8", xChannelSelector: "R", yChannelSelector: "G" }),
    );
    defs.appendChild(driftSketch);
    svg.appendChild(defs);

    // 简洁柔和的漂浮手绘齿轮（少齿数、无杂乱辐条）
    const gears = [
      { cx: 1610, cy: 235, out: 148, inn: 126, teeth: 10, hole: 86, tone: "gold", op: 0.22, dur: 120, rev: false, bob: "drift-bob-a", blur: false },
      { cx: 1415, cy: 130, out: 76, inn: 63, teeth: 8, hole: 38, tone: "cyan", op: 0.20, dur: 64, rev: true, bob: "drift-bob-b", blur: true },
      { cx: 1785, cy: 575, out: 118, inn: 100, teeth: 10, hole: 66, tone: "gold", op: 0.20, dur: 94, rev: true, bob: "drift-bob-c", blur: false },
      { cx: 1260, cy: 875, out: 132, inn: 112, teeth: 10, hole: 78, tone: "cyan", op: 0.16, dur: 108, rev: false, bob: "drift-bob-b", blur: true },
      { cx: 165, cy: 195, out: 106, inn: 89, teeth: 8, hole: 58, tone: "gold", op: 0.20, dur: 84, rev: true, bob: "drift-bob-c", blur: false },
      { cx: 125, cy: 820, out: 90, inn: 75, teeth: 8, hole: 48, tone: "cyan", op: 0.18, dur: 72, rev: false, bob: "drift-bob-a", blur: true },
    ];

    gears.forEach((cfg) => {
      const bob = svgEl("g", { class: cfg.bob });
      if (cfg.blur) bob.setAttribute("style", "filter: blur(1.2px)");
      const spin = svgEl("g", {
        class: cfg.rev ? "drift-spin-ccw" : "drift-spin-cw",
        style: `transform-origin:${cfg.cx}px ${cfg.cy}px; animation-duration:${cfg.dur}s`,
      });
      const fill = cfg.tone === "cyan" ? "rgba(96, 176, 164, 0.08)" : "rgba(196, 166, 112, 0.09)";
      const stroke = cfg.tone === "cyan" ? "rgba(136, 224, 206, 0.52)" : "rgba(214, 184, 126, 0.56)";
      spin.appendChild(svgEl("path", {
        d: buildGearPath(cfg.cx, cfg.cy, cfg.out, cfg.inn, cfg.teeth, cfg.hole),
        fill, stroke, "stroke-width": 2, "stroke-linejoin": "round", "fill-rule": "evenodd",
        opacity: cfg.op, filter: "url(#cs-drift-sketch)",
      }));
      bob.appendChild(spin);
      svg.appendChild(bob);
    });

    // 漂浮的极简手绘怀表
    const miniClocks = [
      { cx: 1465, cy: 525, r: 122, tone: "gold", op: 0.30, bob: "drift-bob-b", hand: 28 },
      { cx: 1685, cy: 860, r: 90, tone: "cyan", op: 0.25, bob: "drift-bob-a", hand: 22 },
      { cx: 1175, cy: 395, r: 64, tone: "cyan", op: 0.24, bob: "drift-bob-c", hand: 18 },
      { cx: 295, cy: 885, r: 78, tone: "gold", op: 0.24, bob: "drift-bob-b", hand: 24 },
    ];
    miniClocks.forEach((mc) => {
      const bob = svgEl("g", { class: mc.bob });
      bob.appendChild(createMiniClock(mc.cx, mc.cy, mc.r, mc.tone, mc.op, mc.hand));
      svg.appendChild(bob);
    });

    return svg;
  }

  const THEMES = {
    b11__wangsiyuan: {
      key: "chrono",
      name: "王思远",
      sprite: "/static/assets/generals/b11__wangsiyuan_cutout.png",
    },
    b11__yutianyu: {
      key: "divine",
      name: "于天雨",
      sprite: "/static/assets/generals/b11__yutianyu_cutout.png",
    },
  };

  function createDivineHaloSVG() {
    const svg = svgEl("svg", {
      viewBox: "0 0 1000 1000",
      class: "chrono-clock-svg divine-halo-svg",
      "aria-hidden": "true",
    });

    const defs = svgEl("defs");
    const goldGrad = svgEl("linearGradient", { id: "dh-gold", x1: "0%", y1: "0%", x2: "100%", y2: "100%" });
    goldGrad.append(
      svgEl("stop", { offset: "0%", "stop-color": "#fff5d6" }),
      svgEl("stop", { offset: "48%", "stop-color": "#e2b562" }),
      svgEl("stop", { offset: "100%", "stop-color": "#9a6328" }),
    );
    const roseGlow = svgEl("filter", { id: "dh-glow", x: "-30%", y: "-30%", width: "160%", height: "160%" });
    roseGlow.append(
      svgEl("feGaussianBlur", { stdDeviation: "4", result: "blur" }),
      svgEl("feMerge", {}),
    );
    roseGlow.lastChild.append(
      svgEl("feMergeNode", { in: "blur" }),
      svgEl("feMergeNode", { in: "SourceGraphic" }),
    );
    defs.append(goldGrad, roseGlow);
    svg.appendChild(defs);

    const cx = 500;
    const cy = 500;

    // 外层慢转神纹金环 + 12 道星芒
    const outer = svgEl("g", { class: "clock-gear-slow" });
    outer.appendChild(svgEl("circle", { cx, cy, r: 462, fill: "none", stroke: "url(#dh-gold)", "stroke-width": 3, opacity: "0.85" }));
    outer.appendChild(svgEl("circle", { cx, cy, r: 442, fill: "none", stroke: "rgba(255,214,158,0.52)", "stroke-width": 1.4, "stroke-dasharray": "12 8 3 8" }));
    outer.appendChild(svgEl("circle", { cx, cy, r: 386, fill: "none", stroke: "url(#dh-gold)", "stroke-width": 2, opacity: "0.7" }));
    for (let i = 0; i < 12; i++) {
      const a = (i * 30) * (Math.PI / 180);
      const isMajor = i % 3 === 0;
      const r1 = 386;
      const r2 = isMajor ? 484 : 464;
      outer.appendChild(svgEl("line", {
        x1: (cx + Math.cos(a) * r1).toFixed(1),
        y1: (cy + Math.sin(a) * r1).toFixed(1),
        x2: (cx + Math.cos(a) * r2).toFixed(1),
        y2: (cy + Math.sin(a) * r2).toFixed(1),
        stroke: isMajor ? "#fff0c4" : "rgba(232,188,116,0.7)",
        "stroke-width": isMajor ? 3 : 1.6,
      }));
      // 外环菱形星点
      const rx = cx + Math.cos(a) * 414;
      const ry = cy + Math.sin(a) * 414;
      outer.appendChild(svgEl("circle", {
        cx: rx.toFixed(1),
        cy: ry.toFixed(1),
        r: isMajor ? 6 : 3.2,
        fill: isMajor ? "#ff98a4" : "#f6d99a",
        filter: isMajor ? "url(#dh-glow)" : "",
      }));
    }
    svg.appendChild(outer);

    // 中层反向旋转八角星阵 + 6 枚环绕神辉玉珠（呼应于天雨 6 体力上限）
    const mid = svgEl("g", { class: "clock-gear-rev" });
    mid.appendChild(svgEl("circle", { cx, cy, r: 332, fill: "none", stroke: "rgba(245,156,168,0.5)", "stroke-width": 1.6 }));
    mid.appendChild(svgEl("circle", { cx, cy, r: 264, fill: "none", stroke: "url(#dh-gold)", "stroke-width": 1.8, "stroke-dasharray": "6 10" }));
    // 双重交错正方星阵（八芒星）
    for (let rot = 0; rot < 2; rot++) {
      const pts = [];
      for (let i = 0; i < 4; i++) {
        const a = (i * 90 + rot * 45) * (Math.PI / 180);
        pts.push(`${(cx + Math.cos(a) * 332).toFixed(1)},${(cy + Math.sin(a) * 332).toFixed(1)}`);
      }
      mid.appendChild(svgEl("polygon", {
        points: pts.join(" "),
        fill: "rgba(232, 180, 102, 0.05)",
        stroke: rot === 0 ? "rgba(244,214,148,0.58)" : "rgba(255,154,168,0.45)",
        "stroke-width": 1.6,
      }));
    }
    // 6 枚神辉玉珠
    for (let i = 0; i < 6; i++) {
      const a = (i * 60 - 90) * (Math.PI / 180);
      const ox = cx + Math.cos(a) * 332;
      const oy = cy + Math.sin(a) * 332;
      mid.appendChild(svgEl("circle", {
        cx: ox.toFixed(1), cy: oy.toFixed(1), r: 12,
        fill: i === 0 ? "#ff6b7c" : "rgba(255, 224, 152, 0.25)",
        stroke: "#fff0c4",
        "stroke-width": 2,
        filter: "url(#dh-glow)",
      }));
    }
    svg.appendChild(mid);

    // 内层柔和莲瓣弧光
    const inner = svgEl("g", { class: "clock-gear-slow" });
    for (let i = 0; i < 12; i++) {
      const a = (i * 30) * (Math.PI / 180);
      inner.appendChild(svgEl("line", {
        x1: (cx + Math.cos(a) * 140).toFixed(1),
        y1: (cy + Math.sin(a) * 140).toFixed(1),
        x2: (cx + Math.cos(a) * 235).toFixed(1),
        y2: (cy + Math.sin(a) * 235).toFixed(1),
        stroke: "rgba(255,222,164,0.32)",
        "stroke-width": 1.4,
      }));
    }
    svg.appendChild(inner);

    return svg;
  }

  class ChronoStage {
    constructor(container, spriteUrl) {
      this.container = container;
      this.spriteUrl = spriteUrl;
      this.themeId = "b11__wangsiyuan";
      this.themeKey = "chrono";
      this.active = false;
      this.rafId = null;
      this.particles = [];
      this.stars = [];
      this.cards = [];
      this.targetX = 0;
      this.targetY = 0;
      this.curX = 0;
      this.curY = 0;
      this._build();
      this._bindEvents();
    }

    _build() {
      this.container.textContent = "";
      this.container.classList.add("chrono-stage");

      // 背景深渊极光层
      const backdrop = document.createElement("div");
      backdrop.className = "chrono-backdrop";
      this.container.appendChild(backdrop);

      // 对应背景插画中灯笼、星盘与怀表位置的柔和暖光闪烁层
      const glows = document.createElement("div");
      glows.className = "chrono-lantern-glows";
      glows.setAttribute("aria-hidden", "true");
      this.container.appendChild(glows);

      // 暗部漂浮时钟与齿轮层（超远景）
      this.driftWrap = document.createElement("div");
      this.driftWrap.className = "chrono-drift-wrap";
      this.driftWrap.appendChild(createDriftLayer());
      this.container.appendChild(this.driftWrap);

      // 巨型时钟 / 神域光轮层（视差远景）
      this.clockWrap = document.createElement("div");
      this.clockWrap.className = "chrono-clock-wrap";
      const clock = createClockSVG();
      this.clockSvg = clock.svg;
      this.hourHand = clock.hourHand;
      this.minHand = clock.minHand;
      this.secHand = clock.secHand;
      this.sweep = clock.sweep;
      this.clockCx = clock.cx;
      this.clockCy = clock.cy;
      this.haloSvg = createDivineHaloSVG();
      this.haloSvg.classList.add("hidden");
      this.clockWrap.append(this.clockSvg, this.haloSvg);
      this.container.appendChild(this.clockWrap);

      // 粒子 Canvas（中景时砂与微光）
      this.canvas = document.createElement("canvas");
      this.canvas.className = "chrono-particles";
      this.ctx = this.canvas.getContext("2d");
      this.container.appendChild(this.canvas);

      // 角色后方飘落的三国杀卡牌层
      this.cardsBackLayer = document.createElement("div");
      this.cardsBackLayer.className = "chrono-cards-layer cards-back";
      this.cardsBackLayer.setAttribute("aria-hidden", "true");
      this.container.appendChild(this.cardsBackLayer);

      // 王者万象棋子感角色舞台（中前景）
      this.actorWrap = document.createElement("div");
      this.actorWrap.className = "chrono-actor-wrap";

      // 悬空棋子底座
      const pedestal = document.createElement("div");
      pedestal.className = "chess-pedestal";
      pedestal.innerHTML = `
        <div class="pedestal-beam"></div>
        <div class="pedestal-ring ring-outer"></div>
        <div class="pedestal-ring ring-mid"></div>
        <div class="pedestal-ring ring-inner"></div>
        <div class="pedestal-core"></div>
      `;
      this.actorWrap.appendChild(pedestal);

      // 角色呼吸与悬浮容器
      const figure = document.createElement("div");
      figure.className = "chrono-figure";

      const echo = document.createElement("img");
      echo.className = "chrono-sprite chrono-echo";
      echo.src = this.spriteUrl;
      echo.alt = "";
      echo.setAttribute("aria-hidden", "true");
      this.echoEl = echo;

      const sprite = document.createElement("img");
      sprite.className = "chrono-sprite chrono-main-sprite";
      sprite.src = this.spriteUrl;
      sprite.alt = "王思远";
      this.spriteEl = sprite;

      const sheen = document.createElement("div");
      sheen.className = "chrono-sheen";
      sheen.style.setProperty("--sprite-url", `url("${this.spriteUrl}")`);
      this.sheenEl = sheen;

      figure.append(echo, sprite, sheen);
      this.actorWrap.appendChild(figure);
      this.container.appendChild(this.actorWrap);

      // 角色前方两侧飘落的三国杀卡牌层（景深虚化）
      this.cardsFrontLayer = document.createElement("div");
      this.cardsFrontLayer.className = "chrono-cards-layer cards-front";
      this.cardsFrontLayer.setAttribute("aria-hidden", "true");
      this.container.appendChild(this.cardsFrontLayer);

      // 实时数字时辰微标
      this.clockReadout = document.createElement("div");
      this.clockReadout.className = "chrono-readout";
      this.clockReadout.setAttribute("aria-hidden", "true");
      this.container.appendChild(this.clockReadout);

      this._resize();
      this._initParticles();
      this._initStars();
      this._initCards();
    }

    _resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.width = w;
      this.height = h;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _initParticles() {
      this.particles = [];
      const count = this.themeKey === "divine"
        ? Math.max(36, Math.min(110, Math.round(this.width / 14))) : 44;
      this.stillPetals = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      for (let i = 0; i < count; i++) {
        this.particles.push(this._spawnParticle(true));
      }
    }

    _initStars() {
      this.stars = [];
      const count = 68;
      const palette = [
        "255, 242, 206", // 暖金星点
        "235, 248, 255", // 月白微星
        "142, 248, 224", // 淡青星芒
      ];
      for (let i = 0; i < count; i++) {
        this.stars.push({
          nx: Math.random(),
          ny: Math.random(),
          r: 0.55 + Math.random() * 1.25,
          minA: 0.04 + Math.random() * 0.12,
          maxA: 0.45 + Math.random() * 0.5,
          speed: 0.0007 + Math.random() * 0.0022,
          phase: Math.random() * Math.PI * 2,
          depth: 0.3 + Math.random() * 0.9,
          color: palette[Math.floor(Math.random() * palette.length)],
          cross: Math.random() < 0.2,
        });
      }
    }

    _createCardElement(spec, isFront) {
      const card = document.createElement("div");
      card.className = `falling-card${isFront ? " is-front" : ""}`;

      const front = document.createElement("div");
      front.className = "fc-face fc-front";
      const frontImg = document.createElement("img");
      frontImg.src = CARD_ASSET_BASE + spec.file;
      frontImg.alt = "";
      frontImg.draggable = false;

      const corner = document.createElement("div");
      corner.className = `fc-corner${spec.red ? " red" : ""}`;
      const rank = document.createElement("span");
      rank.className = "fc-rank";
      rank.textContent = spec.rank;
      const suit = document.createElement("span");
      suit.className = "fc-suit";
      suit.textContent = spec.suit;
      corner.append(rank, suit);
      front.append(frontImg, corner);

      const back = document.createElement("div");
      back.className = "fc-face fc-back";
      const backImg = document.createElement("img");
      backImg.src = `${CARD_ASSET_BASE}card-back.png`;
      backImg.alt = "";
      backImg.draggable = false;
      back.appendChild(backImg);

      card.append(front, back);
      return card;
    }

    _pickCardX(isFront) {
      const centerRatio = this.container.classList.contains("centered") ? 0.5 : 0.3;
      const centerX = this.width * centerRatio;
      const side = Math.random() < 0.5 ? -1 : 1;
      if (isFront) {
        // 前景卡牌主要在人物左右两侧飘落，避免挡住正脸
        const offset = (0.15 + Math.random() * 0.30) * this.width;
        return Math.max(40, Math.min(this.width - 40, centerX + side * offset));
      }
      // 后景卡牌环绕人物与时钟周围更大范围
      const offset = (0.04 + Math.random() * 0.42) * this.width;
      return Math.max(30, Math.min(this.width - 30, centerX + side * offset));
    }

    _resetCard(c, randomY = false) {
      c.baseX = this._pickCardX(c.isFront);
      c.y = randomY ? Math.random() * (this.height + 160) - 80 : -95 - Math.random() * 140;
      c.vy = c.isFront ? 0.63 + Math.random() * 0.48 : 0.42 + Math.random() * 0.42;
      c.swayAmp = 22 + Math.random() * 44;
      c.swaySpeed = 0.00072 + Math.random() * 0.00098;
      c.phase = Math.random() * Math.PI * 2;
      c.rx = Math.random() * 360;
      c.ry = Math.random() * 360;
      c.rz = Math.random() * 360;
      c.vrx = (Math.random() - 0.5) * 1.2;
      c.vry = (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 1.05);
      c.vrz = (Math.random() - 0.5) * 0.7;
      c.scale = c.isFront ? 0.92 + Math.random() * 0.24 : 0.62 + Math.random() * 0.34;
      c.maxOpacity = c.isFront ? 0.82 + Math.random() * 0.14 : 0.58 + Math.random() * 0.24;
    }

    _initCards() {
      this.cardsBackLayer.textContent = "";
      this.cardsFrontLayer.textContent = "";
      this.cards = [];
      const backCount = 16;
      const frontCount = 8;
      for (let i = 0; i < backCount + frontCount; i++) {
        const isFront = i >= backCount;
        const spec = SGS_CARDS[i % SGS_CARDS.length];
        const elNode = this._createCardElement(spec, isFront);
        (isFront ? this.cardsFrontLayer : this.cardsBackLayer).appendChild(elNode);
        const card = { el: elNode, isFront, depth: isFront ? 1.45 : 0.6 };
        this._resetCard(card, true);
        this.cards.push(card);
      }
    }

    _updateCards(t) {
      if (!this.cards.length) return;
      const px = this.curX * 16;
      const py = this.curY * 10;
      for (let i = 0; i < this.cards.length; i++) {
        const c = this.cards[i];
        c.y += c.vy;
        c.rx += c.vrx;
        c.ry += c.vry;
        c.rz += c.vrz;
        const x = c.baseX + Math.sin(t * c.swaySpeed + c.phase) * c.swayAmp + px * c.depth;
        const y = c.y + py * c.depth;

        // 顶部柔和渐入、底部柔和渐出
        let fade = 1;
        if (c.y < 70) fade = Math.max(0, (c.y + 80) / 150);
        else if (c.y > this.height - 130) fade = Math.max(0, (this.height + 50 - c.y) / 180);

        c.el.style.opacity = (c.maxOpacity * fade).toFixed(3);
        c.el.style.transform =
          `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${c.scale.toFixed(2)}) ` +
          `rotateX(${c.rx.toFixed(1)}deg) rotateY(${c.ry.toFixed(1)}deg) rotateZ(${c.rz.toFixed(1)}deg)`;

        if (c.y > this.height + 100) {
          this._resetCard(c, false);
        }
      }
    }

    _spawnParticle(randomY = false) {
      const isDivine = this.themeKey === "divine";
      const isAlt = Math.random() < 0.55;
      const isPetal = isDivine;
      const isRune = !isDivine && Math.random() < 0.14;
      return {
        x: Math.random() * this.width,
        y: randomY ? Math.random() * this.height : (isPetal ? -16 : this.height + 16),
        vx: (Math.random() - 0.5) * (isPetal ? 0.55 : 0.25),
        vy: isPetal ? 0.35 + Math.random() * 0.45 : -(0.22 + Math.random() * 0.55),
        r: isRune ? 11 + Math.random() * 6 : (isPetal ? 3 + Math.random() ** 2 * 10 : 1.1 + Math.random() * 2.4),
        alpha: 0.22 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        color: isDivine
          ? (isAlt ? "255, 186, 211" : "255, 232, 239")
          : (isAlt ? "94, 242, 210" : "238, 198, 118"),
        rune: isRune ? ROMANS[Math.floor(Math.random() * ROMANS.length)] : null,
        petal: isPetal,
      };
    }

    setTheme(generalId) {
      const cfg = THEMES[generalId] || THEMES.b11__wangsiyuan;
      this.themeId = generalId in THEMES ? generalId : "b11__wangsiyuan";
      this.themeKey = cfg.key;
      const isDivine = cfg.key === "divine";

      this.container.classList.toggle("theme-divine", isDivine);
      this.container.classList.toggle("theme-chrono", !isDivine);
      this.clockSvg.classList.toggle("hidden", isDivine);
      this.haloSvg.classList.toggle("hidden", !isDivine);
      this.driftWrap.classList.toggle("hidden", isDivine);
      this.clockReadout.classList.toggle("hidden", isDivine);

      this.spriteUrl = cfg.sprite;
      this.echoEl.src = cfg.sprite;
      this.spriteEl.src = cfg.sprite;
      this.spriteEl.alt = cfg.name;
      this.sheenEl.style.setProperty("--sprite-url", `url("${cfg.sprite}")`);
      this._initParticles();
    }

    _bindEvents() {
      this._onResize = () => {
        if (this.active) this._resize();
      };
      this._onMove = (e) => {
        if (!this.active) return;
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        this.targetX = Math.max(-1, Math.min(1, nx));
        this.targetY = Math.max(-1, Math.min(1, ny));
      };
      window.addEventListener("resize", this._onResize);
      window.addEventListener("pointermove", this._onMove, { passive: true });
    }

    setActive(on) {
      this.active = Boolean(on);
      this.container.classList.toggle("hidden", !this.active);
      if (this.active) {
        this._resize();
        if (!this.rafId) this._loop();
      } else if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    _updateClock() {
      const now = new Date();
      const ms = now.getMilliseconds();
      const s = now.getSeconds() + ms / 1000;
      const m = now.getMinutes() + s / 60;
      const h = (now.getHours() % 12) + m / 60;

      const secDeg = s * 6;
      const minDeg = m * 6;
      const hourDeg = h * 30;

      const ox = this.clockCx;
      const oy = this.clockCy;
      this.secHand.setAttribute("transform", `rotate(${secDeg.toFixed(2)} ${ox} ${oy})`);
      this.sweep.setAttribute("transform", `rotate(${secDeg.toFixed(2)} ${ox} ${oy})`);
      this.minHand.setAttribute("transform", `rotate(${minDeg.toFixed(2)} ${ox} ${oy})`);
      this.hourHand.setAttribute("transform", `rotate(${hourDeg.toFixed(2)} ${ox} ${oy})`);

      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const ss = String(now.getSeconds()).padStart(2, "0");
      const text = `${hh}:${mm}:${ss}`;
      if (this.clockReadout.textContent !== text) {
        this.clockReadout.textContent = text;
      }
    }

    _updateParallax() {
      this.curX += (this.targetX - this.curX) * 0.05;
      this.curY += (this.targetY - this.curY) * 0.05;
      const cx = (this.curX * -14).toFixed(2);
      const cy = (this.curY * -10).toFixed(2);
      const ry = (this.curX * 4.5).toFixed(2);
      const rx = (this.curY * -3.5).toFixed(2);
      this.clockWrap.style.transform = `translate3d(${cx}px, ${cy}px, 0) perspective(1100px) rotateX(${rx}deg) rotateY(${ry}deg)`;

      if (this.driftWrap) {
        const dx = (this.curX * -22).toFixed(2);
        const dy = (this.curY * -14).toFixed(2);
        this.driftWrap.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.04)`;
      }

      const ax = (this.curX * 12).toFixed(2);
      const ay = (this.curY * 7).toFixed(2);
      this.actorWrap.style.transform = `translate3d(${ax}px, ${ay}px, 0)`;
    }

    _drawStars(ctx, t) {
      const px = this.curX * -10;
      const py = this.curY * -8;
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const wave = 0.5 + 0.5 * Math.sin(t * s.speed + s.phase);
        const glint = wave * wave * wave; // 柔和暗淡、偶有轻闪
        const a = s.minA + (s.maxA - s.minA) * glint;
        const x = s.nx * this.width + px * s.depth;
        const y = s.ny * this.height + py * s.depth;

        // 柔和微光晕
        if (s.r > 1.15 && glint > 0.35) {
          ctx.beginPath();
          ctx.arc(x, y, s.r * 3.1, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${s.color}, ${(a * 0.22).toFixed(3)})`;
          ctx.fill();
        }

        // 细小星点核心
        ctx.beginPath();
        ctx.arc(x, y, s.r * (0.75 + 0.35 * glint), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${s.color}, ${a.toFixed(3)})`;
        ctx.fill();

        // 少数较亮星点在闪耀峰值出现极细十字星芒
        if (s.cross && glint > 0.58) {
          const len = s.r * (3.6 + 3.2 * glint);
          const ca = a * 0.72 * ((glint - 0.58) / 0.42);
          ctx.strokeStyle = `rgba(${s.color}, ${ca.toFixed(3)})`;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(x - len, y);
          ctx.lineTo(x + len, y);
          ctx.moveTo(x, y - len);
          ctx.lineTo(x, y + len);
          ctx.stroke();
        }
      }
    }

    _updateParticles(t) {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      const step = Math.max(0, Math.min(3, (t - (this.lastFrame ?? t)) / 16.67));
      this.lastFrame = t;
      if (this.themeKey !== "divine") this._drawStars(ctx, t);
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (p.petal) {
          if (!this.stillPetals) {
            const wind = Math.sin(t * 0.00055) + Math.cos(t * 0.0018 + p.phase);
            p.x += (p.vx + 0.32 + wind * 0.48) * step;
            p.y += (p.vy + p.r * 0.046 + 0.22 * Math.sin(t * 0.003 + p.phase)) * step;
          }
        } else {
          p.x += p.vx + Math.sin(t * 0.001 + p.phase) * 0.16;
          p.y += p.vy;
        }
        const flicker = 0.65 + 0.35 * Math.sin(t * 0.0024 + p.phase);
        const a = Math.max(0, Math.min(1, p.alpha * flicker));

        if (p.rune) {
          ctx.font = `600 ${p.r}px Georgia, serif`;
          ctx.fillStyle = `rgba(${p.color}, ${(a * 0.42).toFixed(3)})`;
          ctx.fillText(p.rune, p.x, p.y);
        } else if (p.petal) {
          ctx.save();
          ctx.translate(p.x, p.y);
          const tilt = p.phase + (this.stillPetals ? 0 : t * (0.001 + p.r * 0.00006));
          ctx.rotate(tilt);
          ctx.scale(p.r, p.r * (0.16 + 0.84 * Math.abs(Math.cos(tilt * 1.5))));
          ctx.beginPath();
          ctx.moveTo(-1, 0);
          ctx.bezierCurveTo(-0.35, -0.57, 0.7, -0.95, 1, -0.2);
          ctx.lineTo(0.72, 0);
          ctx.lineTo(1, 0.2);
          ctx.bezierCurveTo(0.55, 0.88, -0.25, 0.65, -1, 0);
          ctx.fillStyle = `rgba(${p.color}, ${0.48 + p.alpha * 0.55})`;
          ctx.fill();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${p.color}, ${a.toFixed(3)})`;
          ctx.fill();
        }

        if (p.y < -25 || p.y > this.height + 25 || p.x < -30 || p.x > this.width + 30) {
          this.particles[i] = this._spawnParticle(false);
        }
      }
    }

    _loop = (t = 0) => {
      if (!this.active) return;
      this._updateClock();
      this._updateParallax();
      this._updateParticles(t);
      if (this.themeKey !== "divine") this._updateCards(t);
      this.rafId = requestAnimationFrame(this._loop);
    };
  }

  function buildOrnateGear(cx, cy, outerR, innerR, teeth, holeR, tone, spokes) {
    const g = svgEl("g", { class: "tg-wheel", style: `transform-origin:${cx}px ${cy}px` });
    const isCyan = tone === "cyan";
    const fill = isCyan ? "url(#tg-cyan-metal)" : "url(#tg-gold-metal)";
    const stroke = isCyan ? "#8cf5de" : "#f4dc9d";
    const dark = "#0b0806";

    // 外齿环
    g.appendChild(svgEl("path", {
      d: buildGearPath(cx, cy, outerR, innerR, teeth, holeR),
      fill,
      stroke,
      "stroke-width": Math.max(1.5, outerR * 0.008),
      "stroke-linejoin": "round",
      "fill-rule": "evenodd",
    }));

    // 内刻线装饰环
    const midR = (innerR + holeR) * 0.5;
    g.appendChild(svgEl("circle", {
      cx, cy, r: midR,
      fill: "none",
      stroke: isCyan ? "rgba(140,245,222,0.45)" : "rgba(255,240,194,0.45)",
      "stroke-width": Math.max(1, outerR * 0.006),
      "stroke-dasharray": outerR > 200 ? "10 8" : "5 5",
    }));

    // 暗色实体内盘（保证闭合时有遮挡感）
    g.appendChild(svgEl("circle", {
      cx, cy, r: holeR + 2,
      fill: isCyan ? "rgba(10, 22, 26, 0.92)" : "rgba(18, 13, 9, 0.94)",
      stroke: isCyan ? "rgba(94,242,210,0.45)" : "rgba(212,171,94,0.5)",
      "stroke-width": Math.max(1.2, outerR * 0.006),
    }));

    // 辐条
    const hubR = Math.max(12, holeR * 0.28);
    for (let i = 0; i < spokes; i++) {
      const a = (i * Math.PI * 2) / spokes;
      g.appendChild(svgEl("line", {
        x1: (cx + Math.cos(a) * hubR * 0.8).toFixed(1),
        y1: (cy + Math.sin(a) * hubR * 0.8).toFixed(1),
        x2: (cx + Math.cos(a) * holeR).toFixed(1),
        y2: (cy + Math.sin(a) * holeR).toFixed(1),
        stroke: fill,
        "stroke-width": Math.max(4, outerR * 0.042),
        "stroke-linecap": "round",
      }));
    }

    // 中心轴与微光宝石
    g.appendChild(svgEl("circle", { cx, cy, r: hubR, fill: dark, stroke, "stroke-width": Math.max(2, outerR * 0.012) }));
    g.appendChild(svgEl("circle", {
      cx, cy, r: hubR * 0.42,
      fill: isCyan ? "#6bf5d7" : "#e8be66",
      opacity: "0.9",
    }));
    return g;
  }

  function ensureTransitionOverlay() {
    let overlay = document.getElementById("gear-transition");
    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.id = "gear-transition";
    overlay.className = "gear-transition hidden";
    overlay.setAttribute("aria-hidden", "true");

    const scrim = document.createElement("div");
    scrim.className = "tg-scrim";
    overlay.appendChild(scrim);

    const svg = svgEl("svg", {
      viewBox: "0 0 1920 1080",
      preserveAspectRatio: "xMidYMid slice",
      class: "tg-svg",
    });

    const defs = svgEl("defs");
    const goldMetal = svgEl("linearGradient", { id: "tg-gold-metal", x1: "0%", y1: "0%", x2: "100%", y2: "100%" });
    goldMetal.append(
      svgEl("stop", { offset: "0%", "stop-color": "#f3d893" }),
      svgEl("stop", { offset: "45%", "stop-color": "#b4873a" }),
      svgEl("stop", { offset: "100%", "stop-color": "#4f3714" }),
    );
    const cyanMetal = svgEl("linearGradient", { id: "tg-cyan-metal", x1: "0%", y1: "0%", x2: "100%", y2: "100%" });
    cyanMetal.append(
      svgEl("stop", { offset: "0%", "stop-color": "#6cdcc5" }),
      svgEl("stop", { offset: "50%", "stop-color": "#24665c" }),
      svgEl("stop", { offset: "100%", "stop-color": "#0f2c2a" }),
    );
    defs.append(goldMetal, cyanMetal);
    svg.appendChild(defs);

    // 左侧齿轮阵（滚入时向右移动，主轮顺时针）
    const leftWing = svgEl("g", { class: "tg-wing tg-wing-left" });
    leftWing.appendChild(svgEl("rect", { x: -420, y: -80, width: 1385, height: 1240, fill: "#0a0806", opacity: "0.96" }));
    const leftSpecs = [
      { cx: 120, cy: 140, out: 290, inn: 256, teeth: 18, hole: 188, tone: "cyan", spokes: 6, dir: "ccw", dur: 2.2 },
      { cx: 150, cy: 960, out: 270, inn: 238, teeth: 16, hole: 170, tone: "gold", spokes: 5, dir: "ccw", dur: 2.0 },
      { cx: 520, cy: 540, out: 520, inn: 468, teeth: 28, hole: 356, tone: "gold", spokes: 6, dir: "cw", dur: 2.8 },
      { cx: 790, cy: 130, out: 175, inn: 150, teeth: 14, hole: 102, tone: "gold", spokes: 4, dir: "ccw", dur: 1.5 },
      { cx: 830, cy: 940, out: 165, inn: 142, teeth: 14, hole: 96, tone: "cyan", spokes: 4, dir: "ccw", dur: 1.4 },
      { cx: 950, cy: 330, out: 108, inn: 91, teeth: 12, hole: 58, tone: "cyan", spokes: 4, dir: "ccw", dur: 1.1 },
      { cx: 945, cy: 760, out: 98, inn: 82, teeth: 12, hole: 52, tone: "gold", spokes: 3, dir: "cw", dur: 1.0 },
      { cx: 640, cy: 40, out: 76, inn: 63, teeth: 10, hole: 36, tone: "cyan", spokes: 3, dir: "cw", dur: 0.9 },
      { cx: 480, cy: 1020, out: 84, inn: 70, teeth: 10, hole: 40, tone: "gold", spokes: 3, dir: "cw", dur: 0.95 },
    ];
    leftSpecs.forEach((s) => {
      const w = buildOrnateGear(s.cx, s.cy, s.out, s.inn, s.teeth, s.hole, s.tone, s.spokes);
      w.classList.add(s.dir === "cw" ? "tg-spin-cw" : "tg-spin-ccw");
      w.style.animationDuration = `${s.dur}s`;
      leftWing.appendChild(w);
    });

    // 右侧齿轮阵（滚入时向左移动，主轮逆时针）
    const rightWing = svgEl("g", { class: "tg-wing tg-wing-right" });
    rightWing.appendChild(svgEl("rect", { x: 955, y: -80, width: 1385, height: 1240, fill: "#0a0806", opacity: "0.96" }));
    const rightSpecs = [
      { cx: 1800, cy: 150, out: 285, inn: 252, teeth: 18, hole: 184, tone: "gold", spokes: 6, dir: "cw", dur: 2.2 },
      { cx: 1770, cy: 950, out: 275, inn: 242, teeth: 16, hole: 174, tone: "cyan", spokes: 5, dir: "cw", dur: 2.0 },
      { cx: 1400, cy: 540, out: 520, inn: 468, teeth: 28, hole: 356, tone: "gold", spokes: 6, dir: "ccw", dur: 2.8 },
      { cx: 1130, cy: 135, out: 172, inn: 148, teeth: 14, hole: 100, tone: "cyan", spokes: 4, dir: "cw", dur: 1.5 },
      { cx: 1090, cy: 945, out: 168, inn: 144, teeth: 14, hole: 98, tone: "gold", spokes: 4, dir: "cw", dur: 1.4 },
      { cx: 970, cy: 540, out: 116, inn: 98, teeth: 12, hole: 62, tone: "cyan", spokes: 4, dir: "cw", dur: 1.15 },
      { cx: 985, cy: 265, out: 82, inn: 68, teeth: 10, hole: 40, tone: "gold", spokes: 3, dir: "ccw", dur: 0.95 },
      { cx: 990, cy: 815, out: 88, inn: 73, teeth: 10, hole: 44, tone: "cyan", spokes: 3, dir: "ccw", dur: 1.0 },
      { cx: 1290, cy: 35, out: 72, inn: 60, teeth: 10, hole: 34, tone: "gold", spokes: 3, dir: "ccw", dur: 0.9 },
    ];
    rightSpecs.forEach((s) => {
      const w = buildOrnateGear(s.cx, s.cy, s.out, s.inn, s.teeth, s.hole, s.tone, s.spokes);
      w.classList.add(s.dir === "cw" ? "tg-spin-cw" : "tg-spin-ccw");
      w.style.animationDuration = `${s.dur}s`;
      rightWing.appendChild(w);
    });

    svg.append(leftWing, rightWing);
    overlay.appendChild(svg);

    // 咬合瞬间中央青金光缝与印章
    const seam = document.createElement("div");
    seam.className = "tg-seam";
    const crest = document.createElement("div");
    crest.className = "tg-crest";
    crest.textContent = "杀";
    overlay.append(seam, crest);

    document.body.appendChild(overlay);
    return overlay;
  }

  function playGearTransition(onMidpoint) {
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      return Promise.resolve(onMidpoint && onMidpoint());
    }

    const overlay = ensureTransitionOverlay();
    return new Promise((resolve) => {
      overlay.classList.remove("hidden", "phase-open", "phase-hold");
      overlay.classList.add("phase-init");
      // 强制回流确保初始位置生效
      void overlay.offsetWidth;

      overlay.classList.remove("phase-init");
      overlay.classList.add("phase-close");

      // 560ms：齿轮完全滚入咬合，切换至大厅
      setTimeout(async () => {
        overlay.classList.add("phase-hold");
        try {
          if (onMidpoint) await onMidpoint();
        } finally {
          // 短暂停顿咬合闪光后滚开
          setTimeout(() => {
            overlay.classList.remove("phase-close", "phase-hold");
            overlay.classList.add("phase-open");
            setTimeout(() => {
              overlay.classList.add("hidden");
              overlay.classList.remove("phase-open");
              resolve();
            }, 640);
          }, 220);
        }
      }, 560);
    });
  }

  window.ChronoStage = ChronoStage;
  window.playGearTransition = playGearTransition;
})();
