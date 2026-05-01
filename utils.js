import {
  APP_CONFIG,
  CREATE_DEFAULTS,
  LANE_COLORS,
  PROMPTS,
  ROOM_OPTION_SETS,
} from "./config.js";

const DIFFICULTY_FALLBACKS = {
  easy: ["easy", "medium", "hard"],
  medium: ["medium", "easy", "hard"],
  hard: ["hard", "medium", "easy"],
};

const LENGTH_TARGETS = {
  short: 96,
  medium: 146,
  long: 999,
};

export function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getOrCreatePlayerId() {
  const existing = localStorage.getItem("raceboard-player-id");
  if (existing) return existing;

  const created = (
    crypto.randomUUID?.() || Math.random().toString(36).slice(2)
  ).replace(/-/g, "");

  localStorage.setItem("raceboard-player-id", created);
  return created;
}

export function randomFallbackName() {
  return "Racer " + String(Math.floor(100 + Math.random() * 900));
}

export function normalizeName(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 18);
}

export function randCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function uniqueId(prefix = "id") {
  return prefix + "-" + Math.random().toString(36).slice(2, 10);
}

export function normalizeRoomSettings(settings = {}) {
  const length = ROOM_OPTION_SETS.lengths.includes(settings.length)
    ? settings.length
    : CREATE_DEFAULTS.length;
  const difficulty = ROOM_OPTION_SETS.difficulties.includes(settings.difficulty)
    ? settings.difficulty
    : CREATE_DEFAULTS.difficulty;
  const parsedCount = Number(settings.paragraphCount);
  const paragraphCount = ROOM_OPTION_SETS.paragraphCounts.includes(parsedCount)
    ? parsedCount
    : CREATE_DEFAULTS.paragraphCount;

  return {
    length,
    difficulty,
    paragraphCount,
  };
}

export function buildRaceBundle(settings = {}, previousTitles = []) {
  const normalized = normalizeRoomSettings(settings);
  const sourceTitles = [];
  const paragraphs = [];
  const blocked = new Set(previousTitles || []);

  while (paragraphs.length < normalized.paragraphCount) {
    const prompt = pickPromptByDifficulty(normalized.difficulty, [...blocked, ...sourceTitles]);
    sourceTitles.push(prompt.title);
    paragraphs.push(adaptPromptLength(prompt.text, normalized.length));
  }

  return {
    settings: normalized,
    sourceTitles,
    paragraphs,
    totalChars: paragraphs.reduce((sum, paragraph) => sum + paragraph.length, 0),
    label: settingsLabel(normalized),
  };
}

function pickPromptByDifficulty(difficulty, blockedTitles) {
  const blocked = new Set(blockedTitles || []);
  const order = DIFFICULTY_FALLBACKS[difficulty] || DIFFICULTY_FALLBACKS.medium;

  for (const level of order) {
    const pool = PROMPTS.filter(
      (prompt) => prompt.difficulty === level && !blocked.has(prompt.title),
    );
    if (pool.length) {
      return pool[Math.floor(Math.random() * pool.length)];
    }
  }

  return PROMPTS[Math.floor(Math.random() * PROMPTS.length)];
}

function adaptPromptLength(text, length) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  const target = LENGTH_TARGETS[length] || LENGTH_TARGETS.medium;

  if (clean.length <= target) {
    return clean;
  }

  const slice = clean.slice(0, target + 1);
  const boundary = Math.max(
    slice.lastIndexOf("."),
    slice.lastIndexOf(","),
    slice.lastIndexOf(";"),
    slice.lastIndexOf(" "),
  );
  const safeIndex = boundary > target * 0.72 ? boundary : target;
  let result = clean.slice(0, safeIndex).trim();

  if (!/[.!?]$/.test(result)) {
    result += ".";
  }

  return result;
}

export function getRoomParagraphs(room) {
  const raw = Array.isArray(room?.promptSegments) ? room.promptSegments : [room?.prompt || ""];
  return raw.map((value) => String(value || "").trim()).filter(Boolean);
}

export function getRoomTotalChars(room) {
  const stored = Number(room?.totalChars);
  if (stored > 0) return stored;
  return getRoomParagraphs(room).reduce((sum, paragraph) => sum + paragraph.length, 0);
}

export function getCurrentParagraph(room, segmentIndex = 0) {
  const paragraphs = getRoomParagraphs(room);
  if (!paragraphs.length) return "";
  const safeIndex = clamp(segmentIndex, 0, paragraphs.length - 1);
  return paragraphs[safeIndex] || "";
}

export function countCorrectChars(typed, prompt) {
  const input = String(typed || "");
  const target = String(prompt || "");
  let count = 0;

  for (let index = 0; index < input.length && index < target.length; index += 1) {
    if (input[index] === target[index]) {
      count += 1;
    }
  }

  return count;
}

export function settingsLabel(settings = {}) {
  const normalized = normalizeRoomSettings(settings);
  return (
    capitalize(normalized.length) +
    " text · " +
    normalized.paragraphCount +
    " " +
    (normalized.paragraphCount === 1 ? "para" : "paras") +
    " · " +
    capitalize(normalized.difficulty)
  );
}

function capitalize(value) {
  const text = String(value || "");
  return text ? text[0].toUpperCase() + text.slice(1) : "";
}

export function playerRecord({ id, name, lane, ready, now }) {
  return {
    id,
    name,
    lane,
    joinedAt: now,
    lastActiveAt: now,
    ready,
    progress: 0,
    currentIndex: 0,
    attempts: 0,
    mistakes: 0,
    accuracy: 100,
    wpm: 0,
    finished: false,
    finishedAt: null,
    completionMs: null,
  };
}

export function pruneStalePlayers(players, now) {
  return Object.fromEntries(
    Object.entries(players || {}).filter(([, player]) => {
      const lastActiveAt = player.lastActiveAt || player.joinedAt || 0;
      return now - lastActiveAt < APP_CONFIG.staleMs;
    }),
  );
}

export function nextLane(players) {
  const used = new Set(Object.values(players || {}).map((player) => player.lane));
  for (let lane = 1; lane <= APP_CONFIG.maxPlayers; lane += 1) {
    if (!used.has(lane)) return lane;
  }
  return Object.keys(players || {}).length + 1;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function formatPercent(value) {
  const rounded = Math.round(((value || 0) + Number.EPSILON) * 10) / 10;
  return String(rounded).replace(/\.0$/, "") + "%";
}

export function formatDuration(ms) {
  return (Math.max(ms || 0, 0) / 1000).toFixed(1) + "s";
}

export function ordinal(value) {
  const mod10 = value % 10;
  const mod100 = value % 100;

  if (mod10 === 1 && mod100 !== 11) return value + "st";
  if (mod10 === 2 && mod100 !== 12) return value + "nd";
  if (mod10 === 3 && mod100 !== 13) return value + "rd";
  return value + "th";
}

export function laneColor(lane) {
  return LANE_COLORS[(Math.max(1, lane) - 1) % LANE_COLORS.length];
}

export function round2(value) {
  return Math.round(((value || 0) + Number.EPSILON) * 100) / 100;
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderPromptHtml(prompt, typed) {
  if (!prompt) {
    return '<div class="empty-state compact">The shared paragraph appears here when the race starts.</div>';
  }

  return Array.from(prompt)
    .map((char, index) => {
      let className = "pending";
      if (index < typed.length) {
        className = typed[index] === char ? "correct" : "wrong";
      } else if (index === typed.length) {
        className = "current";
      }

      return `<span class="char ${className}">${char === " " ? "&nbsp;" : escapeHtml(char)}</span>`;
    })
    .join("");
}

export function createChatMessage(senderId, senderName, text) {
  return {
    id: uniqueId("chat"),
    senderId,
    senderName,
    text: String(text || "").trim().slice(0, 160),
    createdAt: Date.now(),
  };
}

export function sortChatMessages(messages) {
  return [...(messages || [])].sort((left, right) => {
    return (left.createdAt || 0) - (right.createdAt || 0);
  });
}

export function byLane(left, right) {
  return (left.lane || 999) - (right.lane || 999);
}
