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
  backgroundUpload: document.getElementById("background-upload"),
  backgroundReset: document.getElementById("background-reset"),
  backgroundPreview: document.getElementById("background-preview"),
  backgroundPreviewImage: document.getElementById("background-preview-image"),
  backgroundStatus: document.getElementById("background-status"),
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
const STORAGE_BACKGROUND = "pacmanCustomBackground";

function applyCustomBackground(dataUrl) {
  if (!dataUrl) {
    document.body.style.removeProperty("background-image");
    document.body.style.removeProperty("background-size");
    document.body.style.removeProperty("background-position");
    document.body.style.removeProperty("background-repeat");
    document.body.style.removeProperty("background-attachment");
    DOM.backgroundPreview.hidden = true;
    DOM.backgroundPreviewImage.removeAttribute("src");
    return;
  }

  document.body.style.backgroundImage =
    `linear-gradient(rgba(5, 5, 5, 0.42), rgba(5, 5, 5, 0.42)), url("${dataUrl}")`;
  document.body.style.backgroundSize = "cover";
  document.body.style.backgroundPosition = "center";
  document.body.style.backgroundRepeat = "no-repeat";
  document.body.style.backgroundAttachment = "fixed";
  DOM.backgroundPreviewImage.src = dataUrl;
  DOM.backgroundPreview.hidden = false;
}

function loadCustomBackground() {
  try {
    const dataUrl = localStorage.getItem(STORAGE_BACKGROUND);
    if (dataUrl) {
      applyCustomBackground(dataUrl);
      DOM.backgroundStatus.textContent = "BACKGROUND KUSTOM AKTIF";
    }
  } catch (_) {
    DOM.backgroundStatus.textContent = "BACKGROUND TIDAK DAPAT DIMUAT";
  }
}

function compressBackground(file) {
  if (!file.type.startsWith("image/")) {
    DOM.backgroundStatus.textContent = "PILIH FILE GAMBAR";
    return;
  }
  if (file.size > 12 * 1024 * 1024) {
    DOM.backgroundStatus.textContent = "UKURAN MAKSIMAL 12 MB";
    return;
  }

  DOM.backgroundStatus.textContent = "MEMPROSES GAMBAR...";
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();

  image.onload = () => {
    const maxWidth = 1920;
    const maxHeight = 1080;
    const scale = Math.min(1, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const output = document.createElement("canvas");
    output.width = width;
    output.height = height;
    const outputContext = output.getContext("2d");
    outputContext.fillStyle = "#050505";
    outputContext.fillRect(0, 0, width, height);
    outputContext.drawImage(image, 0, 0, width, height);

    const dataUrl = output.toDataURL("image/jpeg", 0.82);
    try {
      localStorage.setItem(STORAGE_BACKGROUND, dataUrl);
      applyCustomBackground(dataUrl);
      DOM.backgroundStatus.textContent = "BACKGROUND BERHASIL DISIMPAN";
    } catch (_) {
      DOM.backgroundStatus.textContent = "PENYIMPANAN BROWSER PENUH";
    }
    URL.revokeObjectURL(objectUrl);
  };

  image.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    DOM.backgroundStatus.textContent = "GAMBAR TIDAK DAPAT DIBACA";
  };
  image.src = objectUrl;
}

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
    facing: { col: 1, row: 0 },
    speed: 112,
    mouth: MOUTH_IDLE,
    mouthPhase: 0,
    mouthMoving: false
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
    chaseTimer: 0,
    role: index === 1 ? "ambush" : "chase",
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

// Mouth angle (radians, half-opening). The mouth follows a smooth cosine wave
// while moving and eases to a half-open pose when stopped, so it never snaps.
const MOUTH_MIN = 0.03;
const MOUTH_MAX = 0.75;
const MOUTH_IDLE = 0.35;
const MOUTH_SPEED = 16; // radians of animation phase per second

function updateMouth(deltaSeconds) {
  const moving = pacman.dir.col !== 0 || pacman.dir.row !== 0;
  if (moving) {
    if (!pacman.mouthMoving) {
      // Resume the wave from the current opening so there is no jump.
      const n = (pacman.mouth - MOUTH_MIN) / (MOUTH_MAX - MOUTH_MIN);
      pacman.mouthPhase = Math.acos(Math.max(-1, Math.min(1, 2 * n - 1)));
    }
    pacman.mouthPhase += deltaSeconds * MOUTH_SPEED;
    pacman.mouth = MOUTH_MIN + (MOUTH_MAX - MOUTH_MIN) * (0.5 + 0.5 * Math.cos(pacman.mouthPhase));
  } else {
    pacman.mouth += (MOUTH_IDLE - pacman.mouth) * Math.min(1, deltaSeconds * 12);
  }
  pacman.mouthMoving = moving;
}

// Called by moveEntity each time Pac-Man is exactly on a tile center.
function choosePacmanDirection(entity) {
  if (canMoveTo(entity, entity.nextDir.col, entity.nextDir.row)) {
    entity.dir = { ...entity.nextDir };
  }
}

function updatePacman(deltaSeconds) {
  moveEntity(pacman, deltaSeconds, choosePacmanDirection);
  if (pacman.dir.col !== 0 || pacman.dir.row !== 0) pacman.facing = { ...pacman.dir };

  updateMouth(deltaSeconds);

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

// ---- Ghost AI -------------------------------------------------------------
// Ghosts patrol randomly until they spot Pac-Man (clear line of sight down a
// corridor, or very close by path). Once spotted they chase along the real
// shortest path through the maze for a few seconds, even after losing sight.
const UNREACHABLE = 999;

function clampInt(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function tileOf(entity) {
  return {
    col: clampInt(Math.round(centerIndex(entity.x)), 0, COLS - 1),
    row: clampInt(Math.round(centerIndex(entity.y)), 0, ROWS - 1)
  };
}

// Breadth-first walking distance from (startCol, startRow) to every tile.
function pathDistanceMap(startCol, startRow) {
  const dist = new Array(ROWS * COLS).fill(UNREACHABLE);
  if (isWall(startCol, startRow)) return dist;
  const queue = [[startCol, startRow]];
  dist[startRow * COLS + startCol] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [col, row] = queue[head];
    const next = dist[row * COLS + col] + 1;
    for (const [dc, dr] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nc = col + dc;
      const nr = row + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS || isWall(nc, nr)) continue;
      if (dist[nr * COLS + nc] !== UNREACHABLE) continue;
      dist[nr * COLS + nc] = next;
      queue.push([nc, nr]);
    }
  }
  return dist;
}

function distanceAt(map, col, row) {
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return UNREACHABLE;
  return map[row * COLS + col];
}

// Cached per Pac-Man tile; used for spotting and for fleeing.
let pacmanMapKey = "";
let pacmanMap = null;
function getPacmanDistanceMap() {
  const tile = tileOf(pacman);
  const key = tile.col + "," + tile.row;
  if (key !== pacmanMapKey) {
    pacmanMapKey = key;
    pacmanMap = pathDistanceMap(tile.col, tile.row);
  }
  return pacmanMap;
}

function hasLineOfSight(from, to, maxTiles) {
  if (from.col !== to.col && from.row !== to.row) return false;
  const stepCol = Math.sign(to.col - from.col);
  const stepRow = Math.sign(to.row - from.row);
  const length = Math.abs(to.col - from.col) + Math.abs(to.row - from.row);
  if (length > maxTiles) return false;
  for (let i = 1; i < length; i++) {
    if (isWall(from.col + stepCol * i, from.row + stepRow * i)) return false;
  }
  return true;
}

function sightRange() {
  return Math.min(7 + level, 14);
}

function chaseDuration() {
  return Math.min(4 + level * 0.5, 8);
}

function canSpotPacman(ghost) {
  const ghostTile = tileOf(ghost);
  const pacTile = tileOf(pacman);
  if (hasLineOfSight(ghostTile, pacTile, sightRange())) return true;
  return distanceAt(getPacmanDistanceMap(), ghostTile.col, ghostTile.row) <= 4;
}

// Where a chasing ghost is heading. The "ambush" ghost aims a few tiles ahead
// of Pac-Man (if that tile is open) so the pack comes from different sides.
function chaseTarget(ghost) {
  const pacTile = tileOf(pacman);
  if (ghost.role === "ambush" && (pacman.dir.col || pacman.dir.row)) {
    for (let ahead = 4; ahead >= 1; ahead--) {
      const col = pacTile.col + pacman.dir.col * ahead;
      const row = pacTile.row + pacman.dir.row * ahead;
      if (col >= 0 && col < COLS && row >= 0 && row < ROWS && !isWall(col, row)) {
        return { col, row };
      }
    }
  }
  return pacTile;
}

function pickBestDirection(ghost, available, map, wantFarthest) {
  let bestScore = wantFarthest ? -1 : UNREACHABLE + 1;
  let candidates = [];
  available.forEach((dir) => {
    const d = distanceAt(map, ghost.col + dir.col, ghost.row + dir.row);
    const better = wantFarthest ? d > bestScore : d < bestScore;
    if (better) {
      bestScore = d;
      candidates = [dir];
    } else if (d === bestScore) {
      candidates.push(dir);
    }
  });
  return candidates[Math.floor(Math.random() * candidates.length)];
}

// Called by moveEntity each time a ghost is exactly on a tile center.
function chooseGhostDirection(ghost) {
  const chasing = !ghost.vulnerable && ghost.chaseTimer > 0;
  // A chasing ghost may turn around at once; otherwise a ghost that spots
  // Pac-Man while heading away would keep running away from him.
  const available = getValidDirections(ghost, chasing);
  if (!available.length) return;

  if (ghost.vulnerable) {
    ghost.dir = pickBestDirection(ghost, available, getPacmanDistanceMap(), true);
  } else if (chasing) {
    const target = chaseTarget(ghost);
    ghost.dir = pickBestDirection(ghost, available, pathDistanceMap(target.col, target.row), false);
  } else {
    // Patrol: keep going straight most of the time, otherwise pick any exit.
    const straight = available.find((dir) => dir.col === ghost.dir.col && dir.row === ghost.dir.row);
    ghost.dir = straight && Math.random() < 0.6
      ? straight
      : available[Math.floor(Math.random() * available.length)];
  }
}

function updateGhost(ghost, deltaSeconds) {
  ghost.speed = ghostSpeed();
  ghost.moveCounter += deltaSeconds;

  if (ghost.eaten || ghost.vulnerable) {
    ghost.chaseTimer = 0;
  } else if (canSpotPacman(ghost)) {
    ghost.chaseTimer = chaseDuration();
  } else if (ghost.chaseTimer > 0) {
    ghost.chaseTimer = Math.max(0, ghost.chaseTimer - deltaSeconds);
  }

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
      ghost.chaseTimer = 0;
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
  // Face the last direction of travel, so the mouth keeps pointing that way
  // when Pac-Man stops.
  let rotation = 0;
  if (pacman.facing.col === -1) rotation = Math.PI;
  if (pacman.facing.row === -1) rotation = -Math.PI / 2;
  if (pacman.facing.row === 1) rotation = Math.PI / 2;

  ctx.save();
  ctx.translate(pacman.x, pacman.y);
  ctx.rotate(rotation);
  ctx.beginPath();
  ctx.fillStyle = "#ffe500";
  ctx.shadowColor = "#ffe500";
  ctx.shadowBlur = 8;
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 12.5, pacman.mouth, Math.PI * 2 - pacman.mouth);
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

DOM.backgroundUpload.addEventListener("change", () => {
  const file = DOM.backgroundUpload.files && DOM.backgroundUpload.files[0];
  if (file) compressBackground(file);
});

DOM.backgroundReset.addEventListener("click", () => {
  try {
    localStorage.removeItem(STORAGE_BACKGROUND);
  } catch (_) {}
  DOM.backgroundUpload.value = "";
  applyCustomBackground("");
  DOM.backgroundStatus.textContent = "BACKGROUND DEFAULT DIPULIHKAN";
});

loadCustomBackground();
updateMenuStats();
