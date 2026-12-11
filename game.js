const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const map = [
  "1111111111111111",
  "1000000010000001",
  "1011100010111101",
  "1010000010000101",
  "1010111111100101",
  "1000100000000101",
  "1110101110111101",
  "1000101000000001",
  "1011101011110101",
  "1000001000010101",
  "1011111011010101",
  "1010000011010001",
  "1010111111010111",
  "1000100001000001",
  "1000000000010001",
  "1111111111111111"
];

let player = { x: 1.5, y: 1.5, angle: 0 };
let entity = { x: 14.5, y: 14.5, active: false };
let cells = [
  { x: 13.5, y: 1.5, got: false },
  { x: 1.5, y: 12.5, got: false },
  { x: 13.5, y: 11.5, got: false }
];
const elevator = { x: 14.5, y: 14.5 };

let running = false;
let won = false;
let battery = 100;
let sanity = 100;
let keys = {};
let lastTime = 0;
let idleTime = 0;
let collected = 0;
let entityTick = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener("resize", resize);
resize();

function isWall(x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return ty < 0 || ty >= map.length || tx < 0 || tx >= map[0].length || map[ty][tx] === "1";
}

function move(dx, dy) {
  const radius = 0.16;
  if (!isWall(player.x + dx, player.y)) player.x += dx;
  if (!isWall(player.x, player.y + dy)) player.y += dy;
  if (isWall(player.x + radius, player.y) || isWall(player.x - radius, player.y)) {
    player.x = Math.round(player.x);
  }
  if (isWall(player.x, player.y + radius) || isWall(player.x, player.y - radius)) {
    player.y = Math.round(player.y);
  }
}

function castRay(angle) {
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  let dist = 0;
  const step = 0.025;
  while (dist < 18) {
    const x = player.x + cos * dist;
    const y = player.y + sin * dist;
    if (isWall(x, y)) return dist;
    dist += step;
  }
  return 18;
}

function drawWallColumn(x, rayAngle) {
  const dist = castRay(rayAngle);
  const corrected = dist * Math.cos(rayAngle - player.angle);
  const height = Math.min(innerHeight * 1.5, innerHeight / (corrected * 0.72));
  const top = (innerHeight - height) / 2;
  const shade = Math.max(0, 1 - corrected / 11);
  const wallX = player.x + Math.cos(rayAngle) * dist;
  const wallY = player.y + Math.sin(rayAngle) * dist;
  const grid = ((wallX % 1 + wallY % 1 + 2) % 1);
  const stripe = grid < 0.04 ? 25 : 0;
  const r = Math.floor(104 * shade + 16 + stripe);
  const g = Math.floor(96 * shade + 13 + stripe);
  const b = Math.floor(35 * shade + 8);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(x, top, Math.ceil(innerWidth / 240) + 1, height);

  if (grid > .92) {
    ctx.fillStyle = `rgba(30,28,12,${shade * .24})`;
    ctx.fillRect(x, top, 1, height);
  }
}

function drawWorld() {
  const w = innerWidth;
  const h = innerHeight;

  ctx.fillStyle = "#2b2a1a";
  ctx.fillRect(0, 0, w, h / 2);
  ctx.fillStyle = "#17170f";
  ctx.fillRect(0, h / 2, w, h / 2);

  const ceilingBands = 6;
  for (let i = 0; i < ceilingBands; i++) {
    const y = h / 2 - (i + 1) * h / 26;
    ctx.fillStyle = i % 2 ? "rgba(185,174,91,.035)" : "rgba(255,242,150,.055)";
    ctx.fillRect(0, y, w, 2);
  }

  const columns = 240;
  const columnWidth = w / columns;
  for (let i = 0; i < columns; i++) {
    const rayAngle = player.angle - 0.49 + (i / columns) * 0.98;
    drawWallColumn(i * columnWidth, rayAngle);
  }

  drawFloors(w, h);
  drawObjects(w, h);
}

function drawFloors(w, h) {
  ctx.fillStyle = "rgba(96,91,46,.25)";
  for (let y = h / 2 + 20; y < h; y += 38) {
    ctx.fillRect(0, y, w, 1);
  }
  ctx.fillStyle = "rgba(215,201,103,.08)";
  for (let x = 0; x < w; x += 95) ctx.fillRect(x, h / 2, 1, h / 2);

  ctx.fillStyle = "rgba(255,239,145,.12)";
  ctx.fillRect(w * .42, h * .19, w * .16, 5);
  ctx.fillRect(w * .44, h * .22, w * .12, 2);
}

function projectEntity(target) {
  let dx = target.x - player.x;
  let dy = target.y - player.y;
  let dist = Math.sqrt(dx * dx + dy * dy);
  let angle = Math.atan2(dy, dx) - player.angle;
  while (angle < -Math.PI) angle += Math.PI * 2;
  while (angle > Math.PI) angle -= Math.PI * 2;
  if (Math.abs(angle) > 0.55 || dist > 18) return;

  const lineDist = castRay(player.angle + angle);
  if (lineDist + 0.15 < dist) return;

  const size = Math.min(innerHeight * 1.2, innerHeight / (dist * 0.58));
  const x = innerWidth / 2 + Math.tan(angle) * innerWidth * 1.02;
  const y = innerHeight / 2 + size * .12;
  return { x, y, size, dist };
}

function drawObjects(w, h) {
  const objects = [];
  cells.forEach((cell, i) => {
    if (!cell.got) objects.push({ kind: "cell", data: cell, dist: Math.hypot(cell.x - player.x, cell.y - player.y), i });
  });
  if (collected === 3) objects.push({ kind: "elevator", data: elevator, dist: Math.hypot(elevator.x - player.x, elevator.y - player.y) });
  if (entity.active) objects.push({ kind: "entity", data: entity, dist: Math.hypot(entity.x - player.x, entity.y - player.y) });
  objects.sort((a, b) => b.dist - a.dist);

  for (const object of objects) {
    const p = projectEntity(object.data);
    if (!p) continue;
    if (object.kind === "cell") drawCell(p);
    if (object.kind === "elevator") drawElevator(p);
    if (object.kind === "entity") drawEntity(p);
  }
}

function drawCell(p) {
  const s = p.size * .34;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = "rgba(225,214,104,.18)";
  ctx.fillRect(-s * .7, -s * .8, s * 1.4, s * 1.6);
  ctx.fillStyle = "#d8ca58";
  ctx.fillRect(-s * .42, -s * .48, s * .84, s * .96);
  ctx.fillStyle = "#777239";
  ctx.fillRect(-s * .32, -s * .36, s * .64, s * .72);
  ctx.fillStyle = "#eee69a";
  ctx.fillRect(-s * .12, -s * .6, s * .24, s * .24);
  ctx.restore();
}

function drawElevator(p) {
  const s = p.size;
  ctx.fillStyle = "#29291c";
  ctx.fillRect(p.x - s * .22, p.y - s * .5, s * .44, s * .68);
  ctx.fillStyle = "#bcae57";
  ctx.fillRect(p.x - s * .18, p.y - s * .46, s * .36, s * .58);
  ctx.fillStyle = "#15150f";
  ctx.fillRect(p.x - s * .13, p.y - s * .42, s * .26, s * .5);
  ctx.fillStyle = "#e3dc99";
  ctx.fillRect(p.x - s * .05, p.y - s * .38, s * .10, s * .07);
}

function drawEntity(p) {
  const s = p.size * .55;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = "rgba(15,10,8,.95)";
  ctx.beginPath();
  ctx.ellipse(0, s * .05, s * .28, s * .46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#080808";
  ctx.beginPath();
  ctx.arc(0, -s * .48, s * .25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(20,10,8,.9)";
  ctx.lineWidth = Math.max(2, s * .05);
  ctx.beginPath();
  ctx.moveTo(-s * .2, s * .1); ctx.lineTo(-s * .38, s * .65);
  ctx.moveTo(s * .2, s * .1); ctx.lineTo(s * .38, s * .65);
  ctx.stroke();
  ctx.restore();
}

function update(dt) {
  if (!running) return;
  idleTime += dt;
  const speed = (keys.ShiftLeft || keys.ShiftRight ? 2.5 : 1.45) * dt;
  let dx = 0, dy = 0;
  if (keys.w || keys.ArrowUp) { dx += Math.cos(player.angle) * speed; dy += Math.sin(player.angle) * speed; }
  if (keys.s || keys.ArrowDown) { dx -= Math.cos(player.angle) * speed; dy -= Math.sin(player.angle) * speed; }
  if (keys.a) { dx += Math.cos(player.angle - Math.PI / 2) * speed; dy += Math.sin(player.angle - Math.PI / 2) * speed; }
  if (keys.d) { dx += Math.cos(player.angle + Math.PI / 2) * speed; dy += Math.sin(player.angle + Math.PI / 2) * speed; }
  if (keys.ArrowLeft) player.angle -= 1.8 * dt;
  if (keys.ArrowRight) player.angle += 1.8 * dt;
  move(dx, dy);

  battery = Math.max(0, battery - dt * .55);
  document.getElementById("battery").style.width = battery + "%";

  cells.forEach((cell) => {
    if (!cell.got && Math.hypot(player.x - cell.x, player.y - cell.y) < .55) {
      cell.got = true;
      collected++;
      document.getElementById("cells").textContent = collected;
      if (collected === 3) {
        document.querySelector("#objective strong").textContent = "Reach the elevator";
      }
    }
  });

  if (collected === 3 && Math.hypot(player.x - elevator.x, player.y - elevator.y) < .55) {
    finish(true);
  }

  if (collected >= 2) entity.active = true;
  if (entity.active) updateEntity(dt);

  const entityDistance = Math.hypot(player.x - entity.x, player.y - entity.y);
  if (entity.active && entityDistance < 0.48) finish(false);
  sanity = Math.max(0, 100 - (entity.active ? Math.max(0, 8 - entityDistance) * 10 : 0));
  document.getElementById("sanity").style.width = sanity + "%";

  idleTime += dt;
  if (idleTime > 5) document.getElementById("prompt").style.opacity = "0";
}

function updateEntity(dt) {
  entityTick += dt;
  if (entityTick < .25) return;
  entityTick = 0;
  const ex = Math.floor(entity.x);
  const ey = Math.floor(entity.y);
  const dirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1]
  ].sort((a, b) => {
    const da = Math.hypot(entity.x + a[0] - player.x, entity.y + a[1] - player.y);
    const db = Math.hypot(entity.x + b[0] - player.x, entity.y + b[1] - player.y);
    return da - db;
  });
  for (const [dx, dy] of dirs) {
    if (!isWall(ex + dx + .5, ey + dy + .5)) {
      const mx = dx * .035;
      const my = dy * .035;
      if (!isWall(entity.x + mx, entity.y + my)) {
        entity.x += mx;
        entity.y += my;
        break;
      }
    }
  }
}

function frame(time) {
  const dt = Math.min(.05, (time - lastTime) / 1000 || 0);
  lastTime = time;
  update(dt);
  drawWorld();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function finish(victory) {
  if (won) return;
  running = false;
  won = victory;
  const message = document.getElementById("message");
  document.getElementById("messageCode").textContent = victory ? "ACCESS GRANTED" : "SIGNAL LOST";
  document.getElementById("messageTitle").textContent = victory ? "LEVEL EXITED" : "YOU WERE FOUND";
  document.getElementById("messageText").textContent = victory
    ? `Extraction successful. ${collected} power cells recovered.`
    : "The room remains quiet. It is not empty.";
  message.classList.remove("hidden");
  document.exitPointerLock?.();
}

function reset() {
  player = { x: 1.5, y: 1.5, angle: 0 };
  entity = { x: 14.5, y: 14.5, active: false };
  cells.forEach((cell) => cell.got = false);
  battery = 100;
  sanity = 100;
  collected = 0;
  won = false;
  running = true;
  entityTick = 0;
  document.getElementById("cells").textContent = "0";
  document.querySelector("#objective strong").textContent = "Find 3 power cells";
  document.getElementById("message").classList.add("hidden");
  document.getElementById("battery").style.width = "100%";
  document.getElementById("sanity").style.width = "100%";
}

document.getElementById("start").addEventListener("click", () => {
  document.getElementById("menu").classList.add("hidden");
  reset();
});
document.getElementById("again").addEventListener("click", reset);

addEventListener("keydown", (e) => {
  keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = true;
  idleTime = 0;
});
addEventListener("keyup", (e) => {
  keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false;
});
canvas.addEventListener("click", () => {
  if (running && matchMedia("(pointer:fine)").matches) canvas.requestPointerLock?.();
});
document.addEventListener("mousemove", (e) => {
  if (document.pointerLockElement === canvas && running) {
    player.angle += e.movementX * .0024;
  }
});

document.querySelectorAll("#movePad button").forEach((button) => {
  const key = button.dataset.key;
  const press = (e) => { e.preventPreventDefault?.(); keys[key] = true; };
  const release = () => { keys[key] = false; };
  button.addEventListener("touchstart", press, { passive: false });
  button.addEventListener("touchend", release);
  button.addEventListener("mousedown", press);
  button.addEventListener("mouseup", release);
});
