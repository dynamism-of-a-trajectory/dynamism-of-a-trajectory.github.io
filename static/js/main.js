// Synced comparison: one transport drives both videos.
(function () {
  const a = document.getElementById("cmp-a");
  const b = document.getElementById("cmp-b");
  const play = document.getElementById("cmp-play");
  const scrub = document.getElementById("cmp-scrub");
  const time = document.getElementById("cmp-time");
  if (!a || !b) return;

  const duration = () => Math.min(a.duration || 0, b.duration || 0);
  const show = t => { time.textContent = t.toFixed(1) + "s"; };

  play.addEventListener("click", () => {
    if (a.paused) {
      b.currentTime = a.currentTime;
      a.play(); b.play();
      play.textContent = "Pause";
    } else {
      a.pause(); b.pause();
      play.textContent = "Play both";
    }
  });

  a.addEventListener("timeupdate", () => {
    const d = duration();
    if (d) scrub.value = (a.currentTime / d) * 1000;
    show(a.currentTime);
    if (Math.abs(a.currentTime - b.currentTime) > 0.15) b.currentTime = a.currentTime;
    if (d && a.currentTime >= d - 0.05) { a.currentTime = 0; b.currentTime = 0; }
  });

  scrub.addEventListener("input", () => {
    const t = (scrub.value / 1000) * duration();
    a.currentTime = t; b.currentTime = t;
    show(t);
  });
})();

// Agent gallery: tabs swap every clip between models.
(function () {
  const tabs = document.querySelectorAll("#agent-tabs button");
  tabs.forEach(btn => btn.addEventListener("click", () => {
    tabs.forEach(x => x.classList.toggle("on", x === btn));
    document.querySelectorAll(".gallery video").forEach(v => {
      v.src = v.dataset[btn.dataset.model];
      v.play();
    });
  }));
})();

// Leash demo. The walker's position is the coarse command; the dog's gait is
// the fine motion. Without a command, the dog replays its demonstrated loop.
(function () {
  const cv = document.getElementById("leash-canvas");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const sigmaInput = document.getElementById("sigma");
  const sigmaVal = document.getElementById("sigma-val");
  const modeButtons = document.querySelectorAll("#mode button");

  let W = 0, H = 0, mode = "ours";
  const dpr = window.devicePixelRatio || 1;
  function resize() {
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  // The demonstrated route: a small loop on the left of the canvas.
  const demo = t => ({
    x: W * 0.27 + W * 0.13 * Math.cos(t),
    y: H * 0.5 + H * 0.24 * Math.sin(t),
  });

  const walker = { x: W * 0.6, y: H * 0.4 };
  const dog = { x: W * 0.4, y: H * 0.6, vx: 0, vy: 0, phase: 0, heading: 0 };
  let target = null, lastMove = -Infinity, demoT = 0;
  const start = performance.now();

  function pointer(e) {
    const r = cv.getBoundingClientRect();
    target = { x: e.clientX - r.left, y: e.clientY - r.top };
    lastMove = performance.now();
  }
  cv.addEventListener("pointermove", pointer);
  cv.addEventListener("pointerdown", pointer);

  sigmaInput.addEventListener("input", () => {
    sigmaVal.textContent = (+sigmaInput.value).toFixed(2);
  });
  modeButtons.forEach(btn => btn.addEventListener("click", () => {
    mode = btn.dataset.mode;
    modeButtons.forEach(x => x.classList.toggle("on", x === btn));
  }));

  function drawDog() {
    const s = Math.sin(dog.phase), c = Math.cos(dog.phase);
    ctx.save();
    ctx.translate(dog.x, dog.y);
    ctx.rotate(dog.heading);
    ctx.strokeStyle = "#3a2f22";
    ctx.fillStyle = "#2a2219";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    // Four legs swinging with the gait phase, drawn on both sides of the body.
    [[-14, 1], [-8, -1], [10, -1], [16, 1]].forEach(([lx, ph]) => {
      ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx + 7 * s * ph, 13 + 2 * c * ph); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx + 7 * s * ph, -13 - 2 * c * ph); ctx.stroke();
    });
    ctx.beginPath(); ctx.ellipse(0, 0, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(28, 0, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(-38, 10 * Math.sin(dog.phase * 2)); ctx.stroke();
    ctx.restore();
  }

  function frame(now) {
    const t = (now - start) / 1000;
    const sigma = +sigmaInput.value;

    // The walker follows the pointer, or traces a figure-eight when idle.
    if (!target || now - lastMove > 2500) {
      const u = t * 0.45;
      target = {
        x: W / 2 + W * 0.32 * Math.sin(u),
        y: H / 2 + H * 0.28 * Math.sin(2 * u),
      };
    }
    walker.x += (target.x - walker.x) * 0.06;
    walker.y += (target.y - walker.y) * 0.06;

    // Where the dog is trying to go.
    let goal;
    if (mode === "ours") {
      // One leash length from the walker, perturbed more as sigma grows.
      const L = 70;
      const dx = dog.x - walker.x, dy = dog.y - walker.y;
      const dist = Math.hypot(dx, dy) || 1;
      const wobble = sigma * 45;
      goal = {
        x: walker.x + (dx / dist) * L + wobble * Math.sin(t * 1.7),
        y: walker.y + (dy / dist) * L + wobble * Math.cos(t * 1.3),
      };
    } else {
      demoT += 0.012;
      goal = demo(demoT);
    }

    // Fine motion: damped pull toward the goal plus a little of the dog's own wander.
    const pull = mode === "ours" ? 0.02 / (1 + sigma) : 0.03;
    dog.vx = dog.vx * 0.85 + (goal.x - dog.x) * pull + (Math.random() - 0.5) * 0.6;
    dog.vy = dog.vy * 0.85 + (goal.y - dog.y) * pull + (Math.random() - 0.5) * 0.6;
    dog.x += dog.vx;
    dog.y += dog.vy;
    const speed = Math.hypot(dog.vx, dog.vy);
    if (speed > 0.2) {
      const turn = ((Math.atan2(dog.vy, dog.vx) - dog.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      dog.heading += turn * 0.15;
    }
    dog.phase += 0.15 + speed * 0.12;

    ctx.fillStyle = "#ece6d9";
    ctx.fillRect(0, 0, W, H);

    // Demonstrated route.
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = "#9a9790";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const p = demo((i / 64) * Math.PI * 2);
      i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Leash: taut with the command, slack and faded without it.
    ctx.strokeStyle = "#b8321e";
    ctx.globalAlpha = mode === "ours" ? 1 : 0.25;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(walker.x, walker.y);
    const sag = mode === "ours" ? 18 + sigma * 30 : 40;
    ctx.quadraticCurveTo((walker.x + dog.x) / 2, (walker.y + dog.y) / 2 + sag, dog.x, dog.y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    drawDog();
    ctx.fillStyle = "#2b2b2b";
    ctx.beginPath();
    ctx.arc(walker.x, walker.y, 9, 0, Math.PI * 2);
    ctx.fill();

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

// Copy BibTeX.
document.querySelectorAll(".bib button").forEach(btn => btn.addEventListener("click", () => {
  navigator.clipboard.writeText(btn.parentElement.querySelector("pre").innerText);
  btn.textContent = "Copied";
  setTimeout(() => { btn.textContent = "Copy"; }, 1500);
}));
