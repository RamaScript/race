import { APP_CONFIG, LANE_COLORS, PROMPTS } from "./config.js";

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

export function pickPrompt(previousTitle = null) {
  const pool = PROMPTS.filter((prompt) => prompt.title !== previousTitle);
  const source = pool.length ? pool : PROMPTS;
  return source[Math.floor(Math.random() * source.length)];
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

export function matchPrefix(typed, prompt) {
  let index = 0;
  while (index < typed.length && index < prompt.length && typed[index] === prompt[index]) {
    index += 1;
  }
  return index;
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
