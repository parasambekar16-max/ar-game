const video = document.getElementById("video");
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const startBtn = document.getElementById("startBtn");
const startScreen = document.getElementById("startScreen");
const endScreen = document.getElementById("endScreen");

const scoreText = document.getElementById("score");
const timeText = document.getElementById("time");
const livesText = document.getElementById("lives");
const comboText = document.getElementById("combo");
const finalScoreText = document.getElementById("finalScore");
const rankText = document.getElementById("rank");
const msg = document.getElementById("msg");

let W = window.innerWidth;
let H = window.innerHeight;
canvas.width = W;
canvas.height = H;

let score = 0;
let time = 60;
let lives = 3;
let combo = 1;
let gameRunning = false;
let targets = [];
let particles = [];
let finger = null;
let lastHitTime = 0;
let spawnTimer = null;
let clockTimer = null;
let audioCtx = null;

function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W;
  canvas.height = H;
}
window.addEventListener("resize", resize);

startBtn.addEventListener("click", startGame);

function beep(freq = 600, duration = 80, type = "sine") {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    setTimeout(() => osc.stop(), duration);
  } catch (e) {}
}

async function startGame() {
  startScreen.classList.add("hidden");
  msg.textContent = "Loading hand tracking... show your hand clearly.";

  await setupHandTracking();

  gameRunning = true;
  msg.textContent = "Move index finger in air. Touch balls to hit!";
  beep(750, 120);

  spawnTimer = setInterval(spawnTarget, 750);
  clockTimer = setInterval(() => {
    time--;
    timeText.textContent = time;
    if (time <= 0) endGame();
  }, 1000);

  requestAnimationFrame(gameLoop);
}

async function setupHandTracking() {
  const hands = new Hands({
    locateFile: (file) => {
      return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
    }
  });

  hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.65,
    minTrackingConfidence: 0.65
  });

  hands.onResults(onHandResults);

  const camera = new Camera(video, {
    onFrame: async () => {
      await hands.send({ image: video });
    },
    width: 640,
    height: 480
  });

  await camera.start();
}

function onHandResults(results) {
  if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
    finger = null;
    return;
  }

  const hand = results.multiHandLandmarks[0];
  const indexTip = hand[8];

  // Because video is mirrored with CSS, reverse x for correct screen position
  finger = {
    x: (1 - indexTip.x) * W,
    y: indexTip.y * H
  };
}

function spawnTarget() {
  if (!gameRunning) return;

  const r = Math.random();
  let type = "enemy";
  if (r > 0.82 && r <= 0.93) type = "bonus";
  if (r > 0.93) type = "bomb";

  const radius = type === "bonus" ? 30 : type === "bomb" ? 34 : 32;

  targets.push({
    x: radius + Math.random() * (W - radius * 2),
    y: 120 + Math.random() * (H - 220),
    vx: (Math.random() - 0.5) * 3.5,
    vy: (Math.random() - 0.5) * 3.5,
    radius,
    type,
    life: type === "bomb" ? 160 : 135
  });
}

function gameLoop() {
  ctx.clearRect(0, 0, W, H);

  drawScannerEffect();
  updateTargets();
  updateParticles();

  if (finger) {
    drawFingerCursor();
    checkFingerHits();
  } else {
    drawNoHandText();
  }

  if (gameRunning) requestAnimationFrame(gameLoop);
}

function drawScannerEffect() {
  ctx.save();
  ctx.strokeStyle = "rgba(0,255,220,0.18)";
  ctx.lineWidth = 1;
  for (let y = 0; y < H; y += 35) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();
}

function updateTargets() {
  for (let i = targets.length - 1; i >= 0; i--) {
    const t = targets[i];

    t.x += t.vx;
    t.y += t.vy;

    if (t.x < t.radius || t.x > W - t.radius) t.vx *= -1;
    if (t.y < 105 || t.y > H - t.radius) t.vy *= -1;

    t.life--;

    if (t.life <= 0) {
      if (t.type === "enemy") loseLife();
      targets.splice(i, 1);
      continue;
    }

    drawTarget(t);
  }
}

function drawTarget(t) {
  const gradient = ctx.createRadialGradient(
    t.x - t.radius * 0.35,
    t.y - t.radius * 0.35,
    2,
    t.x,
    t.y,
    t.radius
  );

  if (t.type === "enemy") {
    gradient.addColorStop(0, "white");
    gradient.addColorStop(0.25, "#ff1744");
    gradient.addColorStop(1, "#720018");
  } else if (t.type === "bonus") {
    gradient.addColorStop(0, "white");
    gradient.addColorStop(0.3, "#00e5ff");
    gradient.addColorStop(1, "#004bff");
  } else {
    gradient.addColorStop(0, "#aaa");
    gradient.addColorStop(0.4, "#111");
    gradient.addColorStop(1, "#000");
  }

  ctx.save();
  ctx.shadowBlur = 28;
  ctx.shadowColor = t.type === "bonus" ? "#00e5ff" : t.type === "bomb" ? "#ffffff" : "#ff1744";
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(t.x, t.y, t.radius * 0.55, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = `${t.radius}px Arial`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (t.type === "bomb") ctx.fillText("💣", t.x, t.y + 2);
  if (t.type === "bonus") ctx.fillText("💎", t.x, t.y + 2);
  ctx.restore();
}

function drawFingerCursor() {
  ctx.save();
  ctx.shadowBlur = 25;
  ctx.shadowColor = "#00ffff";

  ctx.strokeStyle = "#00ffff";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(finger.x, finger.y, 24, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "rgba(0,255,255,0.35)";
  ctx.beginPath();
  ctx.arc(finger.x, finger.y, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "white";
  ctx.font = "18px Arial";
  ctx.textAlign = "center";
  ctx.fillText("👆", finger.x, finger.y - 32);

  ctx.restore();
}

function drawNoHandText() {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(20, H - 95, W - 40, 55);
  ctx.fillStyle = "white";
  ctx.font = "18px Arial";
  ctx.textAlign = "center";
  ctx.fillText("Show your hand clearly to the camera", W / 2, H - 60);
  ctx.restore();
}

function checkFingerHits() {
  const now = Date.now();
  if (now - lastHitTime < 180) return;

  for (let i = targets.length - 1; i >= 0; i--) {
    const t = targets[i];
    const dist = Math.hypot(finger.x - t.x, finger.y - t.y);

    if (dist < t.radius + 18) {
      lastHitTime = now;
      hitTarget(t);
      targets.splice(i, 1);
      break;
    }
  }
}

function hitTarget(t) {
  createExplosion(t.x, t.y, t.type);

  if (t.type === "bomb") {
    combo = 1;
    comboText.textContent = combo;
    loseLife();
    showFloatingText("-1 LIFE", t.x, t.y);
    beep(130, 170, "sawtooth");
    return;
  }

  let points = combo;
  if (t.type === "bonus") {
    points = combo * 5;
    time = Math.min(99, time + 3);
    timeText.textContent = time;
    showFloatingText("+3s +" + points, t.x, t.y);
    beep(1050, 80);
  } else {
    showFloatingText("+" + points, t.x, t.y);
    beep(780, 60);
  }

  score += points;
  scoreText.textContent = score;

  combo = Math.min(5, combo + 1);
  comboText.textContent = combo;

  if (navigator.vibrate) navigator.vibrate(45);
}

function loseLife() {
  lives--;
  livesText.textContent = "❤️".repeat(Math.max(0, lives));

  combo = 1;
  comboText.textContent = combo;

  if (navigator.vibrate) navigator.vibrate([80, 40, 80]);

  if (lives <= 0) endGame();
}

function createExplosion(x, y, type) {
  const color = type === "bonus" ? "#00e5ff" : type === "bomb" ? "#ffffff" : "#ffeb3b";

  for (let i = 0; i < 20; i++) {
    particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 9,
      vy: (Math.random() - 0.5) * 9,
      life: 28,
      color
    });
  }
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];

    p.x += p.vx;
    p.y += p.vy;
    p.life--;

    ctx.save();
    ctx.globalAlpha = p.life / 28;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (p.life <= 0) particles.splice(i, 1);
  }
}

function showFloatingText(text, x, y) {
  particles.push({
    text,
    x,
    y,
    vy: -2,
    life: 35,
    color: "#ffffff",
    isText: true
  });
}

function endGame() {
  if (!gameRunning) return;

  gameRunning = false;
  clearInterval(spawnTimer);
  clearInterval(clockTimer);

  targets = [];
  particles = [];

  finalScoreText.textContent = score;

  let rank = "Beginner";
  if (score >= 90) rank = "Hand AR Legend 🔥";
  else if (score >= 55) rank = "Pro Player ⚡";
  else if (score >= 25) rank = "Good Aim 🎯";

  rankText.textContent = "Rank: " + rank;
  endScreen.classList.remove("hidden");
  beep(300, 200);
}
