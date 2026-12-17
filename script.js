"use strict";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const TILE = 30;
const COLS = 21;
const ROWS = 23;

const LEVEL_MAP = [
  "#####################",
  "#.........#.........#",
  "#.###.###.#.###.###.#",
  "#o###.###.#.###.###o#",
  "#...................#",
  "#.###.#.#####.#.###.#",
  "#.....#...#...#.....#",
  "#####.###.#.###.#####",
  "    #.#.......#.#    ",
  "#####.#.##-##.#.#####",
  "     ...#   #...     ",
  "#####.#.#####.#.#####",
  "    #.#.......#.#    ",
  "#####.#.#####.#.#####",
  "#.........#.........#",
  "#.###.###.#.###.###.#",
  "#o..#..... .....#..o#",
  "###.#.#.#####.#.#.###",
  "#.....#...#...#.....#",
  "#.######### #########",
  "#...................#",
  "#o######.P.######..o#",
  "#####################"
];

const DOM = {
  mainMenu: document.getElementById("main-menu"),
  gameScreen: document.getElementById("game-screen"),
  gameOver: document.getElementById("game-over"),
  playerName: document.getElementById("player-name"),
  startButton: document.getElementById("start-button"),
  pauseButton: document.getElementById("pause-button"),
  resumeButton: document.getElementById("resume-button"),
  restartButton: document.getElementById("restart-button"),
  playAgainButton: document.getElementById("play-again-button"),
  mainMenuButton: document.getElementById("main-menu-button"),
  pauseOverlay: document.getElementById("pause-overlay"),
  levelOverlay: document.getElementById("level-overlay"),
  levelOverlayTitle: document.getElementById("level-overlay-title"),
  levelOverlayMessage: document.getElementById("level-overlay-message"),
  hudPlayer: document.getElementById("hud-player"),
  currentScore: document.getElementById("current-score"),
  hudHighScore: document.getElementById("hud-high-score"),
  lives: document.getElementById("lives"),
  level: document.getElementById("level"),
  menuHighScore: document.getElementById("menu-high-score"),
  menuTopPlayer: document.getElementById("menu-top-player"),
  leaderboard: document.getElementById("leaderboard-list"),
  finalPlayer: document.getElementById("final-player"),
  finalScore: document.getElementById("final-score"),
  finalHighScore: document.getElementById("final-high-score"),
  newRecord: document.getElementById("new-record-banner"),
  gameOverTitle: document.getElementById("game-over-title")
};

let maze = [];
let pacman;
let ghosts = [];
let playerName = "PLAYER";
let score = 0;
let lives = 3;
let level = 1;
let remainingPellets = 0;
let powerTimer = 0;
let gameState = "menu";
let lastTime = 0;
let gameStartHighScore = 0;
let levelTransition = false;
let deathTimer = 0;
let animationFrameId = 0;

const STORAGE_LEADERBOARD = "pacmanLeaderboard";
const STORAGE_HIGH_SCORE = "pacmanHighScore";

function readLeaderboard() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_LEADERBOARD));
    return Array.isArray(stored) ? stored : [];
  } catch (_) {
    return [];
  }
}

function getHighScore() {
  try {
    const parsed = Number.parseInt(localStorage.getItem(STORAGE_HIGH_SCORE), 10);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch (_) {
    return 0;
  }
}

function saveLeaderboardEntry(name, finalScore) {
  if (finalScore <= 0) return;
  const entries = readLeaderboard();
  entries.push({ name: name.slice(0, 12).toUpperCase(), score: finalScore });
  entries.sort((a, b) => b.score - a.score);
  const topFive = entries.slice(0, 5);
  try {
    localStorage.setItem(STORAGE_LEADERBOARD, JSON.stringify(topFive));
  } catch (_) {}
  if (finalScore > getHighScore()) {
    try {
      localStorage.setItem(STORAGE_HIGH_SCORE, String(finalScore));
    } catch (_) {}
  }
  renderLeaderboard();
}

function renderLeaderboard() {
  const entries = readLeaderboard();
  DOM.leaderboard.innerHTML = "";
  if (entries.length === 0) {
    const li = document.createElement("li");
    li.textContent = "1. --- 0";
    DOM.leaderboard.appendChild(li);
    return;
  }
  entries.forEach((entry, index) => {
    const li = document.createElement("li");
    li.innerHTML = `<span>${index + 1}</span><span>${escapeHtml(entry.name)}</span><strong>${entry.score}</strong>`;
    DOM.leaderboard.appendChild(li);
  });
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value;
  return div.innerHTML;
}

function updateMenuStats() {
  const entries = readLeaderboard();
  const high = getHighScore();
  DOM.menuHighScore.textContent = high.toLocaleString("id-ID");
  DOM.menuTopPlayer.textContent = entries[0] ? entries[0].name : "-";
  DOM.hudHighScore.textContent = high.toLocaleString("id-ID");
  renderLeaderboard();
}

function showScreen(screen) {
  [DOM.mainMenu, DOM.gameScreen, DOM.gameOver].forEach((item) => item.classList.remove("active"));
  screen.classList.add("active");
}

function cloneMap() {
  return LEVEL_MAP.map((row) => row.split(""));
}

function findStartMarkers() {
  const pacStart = { col: 10, row: 21 };
  const ghostStarts = [
    { col: 8, row: 14, color: "#ff3045" },
    { col: 9, row: 14, color: "#ff72b8" },
    { col: 11, row: 14, color: "#35eaff" },
    { col: 12, row: 14, color: "#ff9d2e" }
  ];

  maze.forEach((row, rowIndex) => {
    row.forEach((tile, colIndex) => {
      if (tile === "P") {
        pacStart.col = colIndex;
        pacStart.row = rowIndex;
        maze[rowIndex][colIndex] = ".";
      }
    });
  });
  return { pacStart, ghostStarts };
}

function resetEntities() {
  const { pacStart, ghostStarts } = findStartMarkers();
  pacman = {
    col: pacStart.col,
    row: pacStart.row,
    x: pacStart.col * TILE + TILE / 2,
    y: pacStart.row * TILE + TILE / 2,
    dir: { col: 0, row: 0 },
    nextDir: { col: 0, row: 0 },
    speed: 112,
    mouth: 0,
    mouthDirection: 1
  };

  ghosts = ghostStarts.map((start, index) => ({
    col: start.col,
    row: start.row,
    x: start.col * TILE + TILE / 2,
    y: start.row * TILE + TILE / 2,
    dir: index % 2 === 0 ? { col: -1, row: 0 } : { col: 1, row: 0 },
    color: start.color,
    vulnerable: false,
    eaten: false,
    homeCol: start.col,
    homeRow: start.row,
    moveCounter: index * 0.25
  }));
}

function countPellets() {
  remainingPellets = 0;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (maze[row][col] === "." || maze[row][col] === "o") remainingPellets++;
    }
  }
}

function startGame() {
  playerName = DOM.playerName.value.trim().toUpperCase() || "PLAYER";
  playerName = playerName.slice(0, 12);
  score = 0;
  lives = 3;
  level = 1;
  powerTimer = 0;
  levelTransition = false;
  deathTimer = 0;
  gameStartHighScore = getHighScore();
  maze = cloneMap();
  resetEntities();
  countPellets();
  gameState = "playing";
  DOM.pauseOverlay.hidden = true;
  DOM.levelOverlay.hidden = true;
  DOM.pauseButton.textContent = "PAUSE";
  DOM.hudPlayer.textContent = playerName;
  showScreen(DOM.gameScreen);
  updateHud();
  lastTime = performance.now();
  cancelAnimationFrame(animationFrameId);
  animationFrameId = requestAnimationFrame(gameLoop);
}

function restartGame() {
  startGame();
}

function updateHud() {
  DOM.currentScore.textContent = score.toLocaleString("id-ID");
  DOM.hudHighScore.textContent = getHighScore().toLocaleString("id-ID");
  DOM.lives.textContent = lives > 0 ? "● ".repeat(lives).trim() : "-";
  DOM.level.textContent = String(level);
}

function isWall(col, row) {
  if (row < 0 || row >= ROWS) return true;
  if (col < 0) return false;
  if (col >= COLS) return false;
  const tile = maze[row][col];
  // " " is walkable floor (an eaten pellet or a gap), not a wall.
  return tile === "#" || tile === "-";
}

function canMoveTo(entity, colDelta, rowDelta) {
  const nextCol = entity.col + colDelta;
  const nextRow = entity.row + rowDelta;
  if (nextCol < 0) return true;
  if (nextCol >= COLS) return true;
  if (nextRow < 0 || nextRow >= ROWS) return false;
  return !isWall(nextCol, nextRow);
}

// Tile centers sit at index * TILE + TILE / 2. Indexes -1 and COLS are the
// off-screen centers used by the side tunnel.
const CENTER_EPSILON = 0.001;

function centerIndex(position) {
  return (position - TILE / 2) / TILE;
}

function isAtTileCenter(entity) {
  const ix = centerIndex(entity.x);
  const iy = centerIndex(entity.y);
  return Math.abs(ix - Math.round(ix)) * TILE < CENTER_EPSILON &&
    Math.abs(iy - Math.round(iy)) * TILE < CENTER_EPSILON;
}

function snapEntity(entity) {
  entity.x = Math.round(centerIndex(entity.x)) * TILE + TILE / 2;
  entity.y = Math.round(centerIndex(entity.y)) * TILE + TILE / 2;
}

function updateTile(entity) {
  entity.col = Math.floor(entity.x / TILE);
  entity.row = Math.max(0, Math.min(ROWS - 1, Math.floor(entity.y / TILE)));
}

// Moves an entity along its direction by speed * deltaSeconds. The distance is
// walked center to center, so an entity always stops at (and may turn on) every
// tile center it crosses, regardless of frame rate. `chooseDirection` is called
// each time the entity sits exactly on an on-screen tile center.
function moveEntity(entity, deltaSeconds, chooseDirection) {
  let remaining = entity.speed * deltaSeconds;

  for (let guard = 0; guard < 8; guard++) {
    updateTile(entity);

    if (isAtTileCenter(entity)) {
      snapEntity(entity);
      updateTile(entity);
      if (entity.col >= 0 && entity.col < COLS) {
        chooseDirection(entity);
        const moving = entity.dir.col !== 0 || entity.dir.row !== 0;
        if (moving && !canMoveTo(entity, entity.dir.col, entity.dir.row)) {
          entity.dir = { col: 0, row: 0 };
        }
      }
    }

    const horizontal = entity.dir.col !== 0;
    const sign = horizontal ? entity.dir.col : entity.dir.row;
    if (sign === 0 || remaining <= 0) break;

    const index = centerIndex(horizontal ? entity.x : entity.y);
    const nearest = Math.round(index);
    const onCenter = Math.abs(index - nearest) * TILE < CENTER_EPSILON;
    const target = onCenter ? nearest + sign : (sign > 0 ? Math.ceil(index) : Math.floor(index));
    const distanceToTarget = Math.abs(target - index) * TILE;

    if (remaining < distanceToTarget) {
      entity.x += entity.dir.col * remaining;
      entity.y += entity.dir.row * remaining;
      break;
    }

    remaining -= distanceToTarget;
    const targetPosition = target * TILE + TILE / 2;
    if (horizontal) {
      entity.x = targetPosition;
      // Side tunnel: leaving one off-screen center re-enters at the other side.
      if (target < 0) entity.x = COLS * TILE + TILE / 2;
      else if (target >= COLS) entity.x = -TILE / 2;
    } else {
      entity.y = targetPosition;
    }
  }

  updateTile(entity);
}

// Called by moveEntity each time Pac-Man is exactly on a tile center.
function choosePacmanDirection(entity) {
  if (canMoveTo(entity, entity.nextDir.col, entity.nextDir.row)) {
    entity.dir = { ...entity.nextDir };
  }
}

function updatePacman(deltaSeconds) {
  moveEntity(pacman, deltaSeconds, choosePacmanDirection);

  pacman.mouth += pacman.mouthDirection * deltaSeconds * 9;
  if (pacman.mouth > 0.45 || pacman.mouth < 0.04) pacman.mouthDirection *= -1;

  const col = Math.floor(pacman.x / TILE);
  const row = Math.floor(pacman.y / TILE);
  if (row >= 0 && row < ROWS && col >= 0 && col < COLS) {
    if (maze[row][col] === ".") {
      maze[row][col] = " ";
      remainingPellets--;
      addScore(10);
      playTone(220, 0.025, "square", 0.025);
    } else if (maze[row][col] === "o") {
      maze[row][col] = " ";
      remainingPellets--;
      addScore(50);
      activatePower();
      playTone(420, 0.12, "square", 0.05);
    }
  }

  if (remainingPellets <= 0) completeLevel();
}

function addScore(amount) {
  score += amount;
  if (score > getHighScore()) {
    try {
      localStorage.setItem(STORAGE_HIGH_SCORE, String(score));
    } catch (_) {}
  }
  updateHud();
}

function activatePower() {
  powerTimer = 7;
  ghosts.forEach((ghost) => {
    if (!ghost.eaten) ghost.vulnerable = true;
  });
}

function ghostSpeed() {
  return Math.min(82 + level * 7, 132);
}

function getValidDirections(entity, allowReverse = true) {
  const directions = [
    { col: 0, row: -1 },
    { col: 1, row: 0 },
    { col: 0, row: 1 },
    { col: -1, row: 0 }
  ];
  const available = directions.filter((dir) => canMoveTo(entity, dir.col, dir.row));
  if (!allowReverse) {
    const filtered = available.filter((dir) =>
      dir.col !== -entity.dir.col || dir.row !== -entity.dir.row
    );
    if (filtered.length) return filtered;
  }
  return available;
}

// Called by moveEntity each time a ghost is exactly on a tile center.
function chooseGhostDirection(ghost) {
  const available = getValidDirections(ghost, false);
  if (!available.length) return;

  let chosen;
  if (ghost.vulnerable) {
    chosen = available.reduce((worst, dir) => {
      const nextCol = ghost.col + dir.col;
      const nextRow = ghost.row + dir.row;
      const distance = Math.hypot(nextCol - pacman.col, nextRow - pacman.row);
      const worstCol = ghost.col + worst.col;
      const worstRow = ghost.row + worst.row;
      const worstDistance = Math.hypot(worstCol - pacman.col, worstRow - pacman.row);
      return distance > worstDistance ? dir : worst;
    }, available[0]);
  } else if ((ghost.moveCounter + ghost.col + ghost.row) % 5 > 2) {
    chosen = available.reduce((best, dir) => {
      const nextCol = ghost.col + dir.col;
      const nextRow = ghost.row + dir.row;
      const distance = Math.hypot(nextCol - pacman.col, nextRow - pacman.row);
      const bestCol = ghost.col + best.col;
      const bestRow = ghost.row + best.row;
      const bestDistance = Math.hypot(bestCol - pacman.col, bestRow - pacman.row);
      return distance < bestDistance ? dir : best;
    }, available[0]);
  } else {
    chosen = available[Math.floor(Math.random() * available.length)];
  }
  ghost.dir = chosen;
}

function updateGhost(ghost, deltaSeconds) {
  ghost.speed = ghostSpeed();
  ghost.moveCounter += deltaSeconds;

  moveEntity(ghost, deltaSeconds, chooseGhostDirection);

  if (ghost.eaten &&
      Math.abs(ghost.x - (ghost.homeCol * TILE + TILE / 2)) < 8 &&
      Math.abs(ghost.y - (ghost.homeRow * TILE + TILE / 2)) < 8) {
    ghost.eaten = false;
    ghost.vulnerable = powerTimer > 0;
  }
}

function checkCollisions() {
  ghosts.forEach((ghost) => {
    const distance = Math.hypot(pacman.x - ghost.x, pacman.y - ghost.y);
    if (distance < TILE * 0.72) {
      if (ghost.vulnerable && !ghost.eaten) {
        ghost.eaten = true;
        ghost.vulnerable = false;
        addScore(200);
        playTone(640, 0.16, "square", 0.05);
        ghost.col = ghost.homeCol;
        ghost.row = ghost.homeRow;
        ghost.x = ghost.homeCol * TILE + TILE / 2;
        ghost.y = ghost.homeRow * TILE + TILE / 2;
      } else if (!ghost.eaten && deathTimer <= 0) {
        loseLife();
      }
    }
  });
}

function loseLife() {
  lives--;
  updateHud();
  playTone(110, 0.45, "sawtooth", 0.06);
  if (lives <= 0) {
    endGame(false);
    return;
  }

  gameState = "dying";
  deathTimer = 1.2;
  pacman.dir = { col: 0, row: 0 };
  pacman.nextDir = { col: 0, row: 0 };
}

function handleDying(deltaSeconds) {
  deathTimer -= deltaSeconds;
  if (deathTimer <= 0) {
    const pacStart = findStartMarkers().pacStart;
    pacman.col = pacStart.col;
    pacman.row = pacStart.row;
    pacman.x = pacStart.col * TILE + TILE / 2;
    pacman.y = pacStart.row * TILE + TILE / 2;
    pacman.dir = { col: 0, row: 0 };
    pacman.nextDir = { col: 0, row: 0 };
    ghosts.forEach((ghost, index) => {
      ghost.col = ghost.homeCol;
      ghost.row = ghost.homeRow;
      ghost.x = ghost.homeCol * TILE + TILE / 2;
      ghost.y = ghost.homeRow * TILE + TILE / 2;
      ghost.dir = index % 2 === 0 ? { col: -1, row: 0 } : { col: 1, row: 0 };
      ghost.eaten = false;
      ghost.vulnerable = false;
    });
    powerTimer = 0;
    gameState = "playing";
  }
}

function completeLevel() {
  if (levelTransition) return;
  levelTransition = true;
  gameState = "levelComplete";
  const bonus = 1000 * level;
  addScore(bonus);
  DOM.levelOverlayTitle.textContent = "LEVEL COMPLETE";
  DOM.levelOverlayMessage.textContent = `BONUS +${bonus}`;
  DOM.levelOverlay.hidden = false;
  playTone(880, 0.25, "square", 0.06);

  window.setTimeout(() => {
    level++;
    powerTimer = 0;
    maze = cloneMap();
    resetEntities();
    countPellets();
    levelTransition = false;
    DOM.levelOverlay.hidden = true;
    gameState = "playing";
    updateHud();
  }, 1800);
}

function endGame(won) {
  gameState = "gameOver";
  const isNewRecord = score > gameStartHighScore;
  if (isNewRecord) {
    try {
      localStorage.setItem(STORAGE_HIGH_SCORE, String(score));
    } catch (_) {}
  }
  saveLeaderboardEntry(playerName, score);

  DOM.finalPlayer.textContent = playerName;
  DOM.finalScore.textContent = score.toLocaleString("id-ID");
  DOM.finalHighScore.textContent = getHighScore().toLocaleString("id-ID");
  DOM.newRecord.hidden = !isNewRecord;
  DOM.gameOverTitle.textContent = won ? "YOU WIN!" : "GAME OVER";
  showScreen(DOM.gameOver);
  updateMenuStats();
}

function togglePause() {
  if (gameState === "paused") {
    gameState = "playing";
    DOM.pauseOverlay.hidden = true;
    DOM.pauseButton.textContent = "PAUSE";
    lastTime = performance.now();
  } else if (gameState === "playing" || gameState === "dying") {
    gameState = "paused";
    DOM.pauseOverlay.hidden = false;
    DOM.pauseButton.textContent = "RESUME";
  }
}

function update(deltaSeconds) {
  if (gameState === "paused" || gameState === "levelComplete" || gameState === "gameOver") return;

  if (gameState === "dying") {
    handleDying(deltaSeconds);
    return;
  }

  if (powerTimer > 0) {
    powerTimer -= deltaSeconds;
    if (powerTimer <= 0) {
      powerTimer = 0;
      ghosts.forEach((ghost) => {
        if (!ghost.eaten) ghost.vulnerable = false;
      });
    }
  }

  updatePacman(deltaSeconds);
  ghosts.forEach((ghost) => updateGhost(ghost, deltaSeconds));
  checkCollisions();
  updateHud();
}

function drawMaze() {
  ctx.fillStyle = "#050505";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.lineWidth = 2;
  ctx.strokeStyle = "#1d36ff";
  ctx.shadowColor = "#1d36ff";
  ctx.shadowBlur = 5;

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const tile = maze[row] && maze[row][col];
      if (tile === "#") {
        const x = col * TILE;
        const y = row * TILE;
        ctx.fillStyle = "#050505";
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
      } else if (tile === "-") {
        ctx.fillStyle = "#ff72b8";
        ctx.fillRect(col * TILE + 2, row * TILE + 13, TILE - 4, 4);
      }
    }
  }

  ctx.shadowBlur = 0;

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const tile = maze[row][col];
      const x = col * TILE + TILE / 2;
      const y = row * TILE + TILE / 2;
      if (tile === ".") {
        ctx.beginPath();
        ctx.fillStyle = "#ffffff";
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (tile === "o") {
        const pulse = 7 + Math.sin(performance.now() * 0.008) * 2;
        ctx.beginPath();
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "#ffffff";
        ctx.shadowBlur = 8;
        ctx.arc(x, y, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
  }
}

function drawPacman() {
  let rotation = 0;
  if (pacman.dir.col === -1) rotation = Math.PI;
  if (pacman.dir.row === -1) rotation = -Math.PI / 2;
  if (pacman.dir.row === 1) rotation = Math.PI / 2;

  ctx.save();
  ctx.translate(pacman.x, pacman.y);
  ctx.rotate(rotation);
  ctx.beginPath();
  ctx.fillStyle = "#ffe500";
  ctx.shadowColor = "#ffe500";
  ctx.shadowBlur = 8;
  const mouth = pacman.dir.col === 0 && pacman.dir.row === 0 ? 0.12 : pacman.mouth;
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 12.5, mouth, Math.PI * 2 - mouth);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.shadowBlur = 0;
}

function drawGhost(ghost) {
  ctx.save();
  ctx.translate(ghost.x, ghost.y);

  let bodyColor = ghost.color;
  if (ghost.vulnerable && !ghost.eaten) {
    const flashing = powerTimer < 2 && Math.floor(powerTimer * 6) % 2 === 0;
    bodyColor = flashing ? "#ffffff" : "#224cff";
  }

  ctx.beginPath();
  ctx.fillStyle = bodyColor;
  ctx.arc(0, -2, 12, Math.PI, 0);
  ctx.lineTo(12, 11);
  ctx.lineTo(7, 7);
  ctx.lineTo(2, 11);
  ctx.lineTo(-3, 7);
  ctx.lineTo(-8, 11);
  ctx.lineTo(-12, 7);
  ctx.closePath();
  ctx.fill();

  if (ghost.vulnerable && !ghost.eaten) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(-5, -3, 2.2, 0, Math.PI * 2);
    ctx.arc(5, -3, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, 5);
    ctx.lineTo(-3, 2);
    ctx.lineTo(1, 5);
    ctx.lineTo(5, 2);
    ctx.lineTo(8, 5);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(-5, -3, 3.2, 0, Math.PI * 2);
    ctx.arc(5, -3, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1d36ff";
    ctx.beginPath();
    ctx.arc(-5 + ghost.dir.col * 1.5, -3 + ghost.dir.row * 1.5, 1.5, 0, Math.PI * 2);
    ctx.arc(5 + ghost.dir.col * 1.5, -3 + ghost.dir.row * 1.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function render() {
  drawMaze();
  drawPacman();
  ghosts.forEach(drawGhost);

  if (powerTimer > 0) {
    ctx.fillStyle = "#224cff";
    ctx.font = "8px monospace";
    ctx.textAlign = "right";
    ctx.fillText(`POWER ${Math.ceil(powerTimer)}`, canvas.width - 8, 17);
  }
}

function gameLoop(timestamp) {
  const deltaSeconds = Math.min((timestamp - lastTime) / 1000, 0.033);
  lastTime = timestamp;
  update(deltaSeconds);
  render();
  animationFrameId = requestAnimationFrame(gameLoop);
}

let audioContext = null;
function playTone(frequency, duration, type, volume) {
  try {
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  } catch (_) {
    // Audio is optional; gameplay continues if browser blocks Web Audio.
  }
}

function setDirection(direction) {
  if (gameState !== "playing") return;
  const directions = {
    up: { col: 0, row: -1 },
    down: { col: 0, row: 1 },
    left: { col: -1, row: 0 },
    right: { col: 1, row: 0 }
  };
  pacman.nextDir = directions[direction] || pacman.nextDir;
}

document.addEventListener("keydown", (event) => {
  const keyDirections = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right"
  };
  if (keyDirections[event.key]) {
    event.preventDefault();
    setDirection(keyDirections[event.key]);
  }
  if (event.code === "Space") {
    event.preventDefault();
    togglePause();
  }
});

DOM.startButton.addEventListener("click", startGame);
DOM.pauseButton.addEventListener("click", togglePause);
DOM.resumeButton.addEventListener("click", togglePause);
DOM.restartButton.addEventListener("click", restartGame);
DOM.playAgainButton.addEventListener("click", startGame);
DOM.mainMenuButton.addEventListener("click", () => {
  gameState = "menu";
  cancelAnimationFrame(animationFrameId);
  showScreen(DOM.mainMenu);
  updateMenuStats();
});

document.querySelectorAll("[data-direction]").forEach((button) => {
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    setDirection(button.dataset.direction);
  });
});

DOM.playerName.addEventListener("keydown", (event) => {
  if (event.key === "Enter") startGame();
});

updateMenuStats();
