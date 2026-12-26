const state = {
  sentences: [],
  index: 0,
  mode: "lined",
  selectedEnglish: null,
  selectedChinese: null,
  answers: {},
  checked: false,
  meaningOrder: [],
  rowGroups: [],
  itemToRow: new Map(),
  usedEnglish: new Set(),
  usedChinese: new Set(),
};

const $ = (id) => document.getElementById(id);
const palette = {
  noun: "#2563eb",
  verb: "#dc2626",
  adjective: "#159447",
  adverb: "#9333ea",
  pronoun: "#c2410c",
  preposition: "#0f766e",
  conjunction: "#a16207",
  phrase: "#7c3aed",
  other: "#475569",
};

async function init() {
  try {
    const response = await fetch("data.json");
    if (!response.ok) throw new Error("Could not load data.json");
    const data = await response.json();
    const all = [];
    (data.texts || []).forEach((text) => {
      (text.sentences || []).forEach((sentence) =>
        all.push({ ...sentence, textTitle: text.title || "Untitled text" }),
      );
    });
    if (!all.length) throw new Error("No sentences were found in data.json");
    state.sentences = all;
    $("totalCount").textContent = `${all.length} sentences`;
    renderList();
    renderSentence(true);
  } catch (error) {
    $("textTitle").textContent = "Unable to load data.json";
    $("englishSentence").textContent = error.message;
  }
}

function current() {
  return state.sentences[state.index];
}
function itemParts(sentence) {
  return (sentence.parts || []).filter(
    (p) => p.kind === "word" || p.kind === "phrase",
  );
}

/* Break the sentence into visual rows. Annotated words and phrases remain
   indivisible; ordinary text is split into whitespace-preserving chunks. */
function buildRowGroups(sentence) {
  const host = $("englishSentence");
  const available = Math.max(
    220,
    host.clientWidth || host.getBoundingClientRect().width || 800,
  );
  const style = getComputedStyle(host);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const tokens = [];
  let itemIndex = 0;
  (sentence.parts || [{ text: sentence.english, kind: "plain" }]).forEach(
    (part) => {
      if (part.kind === "word" || part.kind === "phrase") {
        tokens.push({ text: part.text, itemIndex, part });
        itemIndex++;
      } else {
        (part.text.match(/\s+|[^\s]+/g) || []).forEach((text) =>
          tokens.push({ text, itemIndex: null, part }),
        );
      }
    },
  );

  const rows = [];
  let row = { tokens: [], items: [], width: 0 };
  tokens.forEach((token) => {
    const textWidth =
      ctx.measureText(token.text).width + (token.itemIndex === null ? 0 : 10);
    const isOnlySpace = /^\s+$/.test(token.text);
    if (
      !isOnlySpace &&
      row.tokens.length &&
      row.width + textWidth > available
    ) {
      rows.push(row);
      row = { tokens: [], items: [], width: 0 };
    }
    row.tokens.push(token);
    row.width += textWidth;
    if (token.itemIndex !== null) row.items.push(token.itemIndex);
  });
  if (row.tokens.length) rows.push(row);
  return rows;
}

function shuffleWithinRows() {
  state.meaningOrder = itemParts(current()).map((_, i) => i);
  state.rowGroups.forEach((row) => {
    const shuffled = [...row.items];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    row.items.forEach((item, position) => {
      state.meaningOrder[item] = shuffled[position];
    });
  });
}

function renderSentence(rebuildRows = true) {
  const s = current();
  state.selectedEnglish = null;
  state.selectedChinese = null;
  state.checked = false;
  state.answers = {};
  state.usedEnglish = new Set();
  state.usedChinese = new Set();

  $("feedback").textContent = "";
  $("feedback").className = "feedback";
  $("counter").textContent =
    `Sentence ${state.index + 1} of ${state.sentences.length}`;
  $("textTitle").textContent = s.textTitle;
  $("englishSentence").innerHTML = "";

  if (rebuildRows || !state.rowGroups.length)
    state.rowGroups = buildRowGroups(s);
  state.itemToRow = new Map();
  state.rowGroups.forEach((row, rowIndex) =>
    row.items.forEach((item) => state.itemToRow.set(item, rowIndex)),
  );

  const parts = itemParts(s);
  if (
    !Array.isArray(state.meaningOrder) ||
    state.meaningOrder.length !== parts.length
  ) {
    state.meaningOrder = parts.map((_, i) => i);
  }

  state.rowGroups.forEach((row, rowIndex) => {
    const rowBox = document.createElement("div");
    rowBox.className = "match-row";
    rowBox.dataset.row = String(rowIndex);

    const englishLine = document.createElement("div");
    englishLine.className = "english-row";
    row.tokens.forEach((token) => {
      if (token.itemIndex !== null) {
        const span = document.createElement("span");
        const part = token.part;
        span.className = `part pos-${part.kind === "phrase" ? "phrase" : part.pos || "other"}`;
        span.dataset.item = String(token.itemIndex);
        span.textContent = token.text;
        span.addEventListener("click", () => selectEnglish(token.itemIndex));
        englishLine.appendChild(span);
      } else {
        englishLine.appendChild(document.createTextNode(token.text));
      }
    });

    const meaningLine = document.createElement("div");
    meaningLine.className = "meaning-row";
    row.items.forEach((itemIndex) => {
      const originalIndex = state.meaningOrder[itemIndex];
      const part = parts[originalIndex];
      const span = document.createElement("span");
      span.className = `meaning pos-${part.kind === "phrase" ? "phrase" : part.pos || "other"}`;
      span.dataset.item = String(originalIndex);
      span.textContent = part.meaning || part.text;
      span.addEventListener("click", () => selectChinese(originalIndex));
      meaningLine.appendChild(span);
    });

    rowBox.append(englishLine, meaningLine);
    $("englishSentence").appendChild(rowBox);
  });

  $("normalTranslation").textContent = s.translation || "";
  document.body.classList.toggle("practice", state.mode === "practice");
  $("normalTranslation").style.display =
    state.mode === "practice" ? "none" : "";
  $("removeBtn").classList.toggle("active", state.mode === "practice");
  $("linedBtn").classList.toggle("active", state.mode === "lined");
  $("hint").textContent =
    state.mode === "lined"
      ? "Each English row is followed by its matching Chinese meanings. Lines connect the corresponding items."
      : "Match the English items with the shuffled Chinese meanings directly below each row. You can only match items within the same row.";
  updateModeVisibility();
  renderList();
  requestAnimationFrame(drawLines);
}

function updateModeVisibility() {
  document.querySelectorAll(".part, .meaning").forEach((el) => {
    if (state.mode === "practice") el.style.color = "#334155";
    else el.style.color = "";
  });
}

function drawLines() {
  const svg = $("connectorSvg");
  const area = $("studyCard");
  if (!svg || !area || !current()) return;
  const rect = area.getBoundingClientRect();
  svg.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);
  svg.innerHTML = "";

  const parts = itemParts(current());
  const connections =
    state.mode === "lined"
      ? parts.map((part, i) => [i, i, part])
      : Object.entries(state.answers).map(([enIndex, zhIndex]) => [
          Number(enIndex),
          zhIndex,
          parts[Number(enIndex)],
        ]);

  connections.forEach(([enIndex, zhIndex, part]) => {
    const english = document.querySelector(`.part[data-item="${enIndex}"]`);
    const chinese = document.querySelector(`.meaning[data-item="${zhIndex}"]`);
    if (!english || !chinese) return;
    const a = english.getBoundingClientRect();
    const b = chinese.getBoundingClientRect();
    const x1 = a.left + a.width / 2 - rect.left;
    const y1 = a.bottom - rect.top + 2;
    const x2 = b.left + b.width / 2 - rect.left;
    const y2 = b.top - rect.top - 2;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const mid = (y1 + y2) / 2;
    const bend = (enIndex % 2 ? 1 : -1) * Math.min(12, 4 + (enIndex % 5) * 1.5);
    path.setAttribute(
      "d",
      `M ${x1} ${y1} C ${x1 + bend} ${mid}, ${x2 - bend} ${mid}, ${x2} ${y2}`,
    );
    path.setAttribute("class", "connector");
    path.setAttribute(
      "stroke",
      state.mode === "lined"
        ? palette[part.pos] ||
            (part.kind === "phrase" ? palette.phrase : palette.other)
        : "#d49b18",
    );
    path.setAttribute("stroke-width", state.mode === "lined" ? "3.2" : "4");
    svg.appendChild(path);
  });
}

function refreshPairs() {
  document
    .querySelectorAll(".part, .meaning")
    .forEach((el) =>
      el.classList.remove("paired", "selected", "correct", "wrong"),
    );
  Object.entries(state.answers).forEach(([enIndex, zhIndex]) => {
    document
      .querySelector(`.part[data-item="${enIndex}"]`)
      ?.classList.add("paired");
    document
      .querySelector(`.meaning[data-item="${zhIndex}"]`)
      ?.classList.add("paired");
  });
  if (state.selectedEnglish !== null)
    document
      .querySelector(`.part[data-item="${state.selectedEnglish}"]`)
      ?.classList.add("selected");
  if (state.selectedChinese !== null)
    document
      .querySelector(`.meaning[data-item="${state.selectedChinese}"]`)
      ?.classList.add("selected");
  state.usedEnglish = new Set(Object.keys(state.answers).map(Number));
  state.usedChinese = new Set(Object.values(state.answers));
  requestAnimationFrame(drawLines);
}

function selectEnglish(i) {
  if (state.mode !== "practice") return;
  if (state.selectedChinese !== null) {
    if (state.itemToRow.get(i) === state.itemToRow.get(state.selectedChinese)) {
      state.selectedEnglish = i;
      tryPair();
      return;
    }
    state.selectedChinese = null;
  }
  state.selectedEnglish = i;
  refreshPairs();
}

function selectChinese(i) {
  if (state.mode !== "practice") return;
  if (state.selectedEnglish !== null) {
    if (state.itemToRow.get(i) === state.itemToRow.get(state.selectedEnglish)) {
      state.selectedChinese = i;
      tryPair();
      return;
    }
    state.selectedEnglish = null;
  }
  state.selectedChinese = i;
  refreshPairs();
}

function tryPair() {
  if (state.selectedEnglish === null || state.selectedChinese === null) return;
  const en = state.selectedEnglish;
  const zh = state.selectedChinese;
  if (state.itemToRow.get(en) !== state.itemToRow.get(zh)) return;

  delete state.answers[String(en)];
  const oldEnglish = Object.keys(state.answers).find(
    (key) => state.answers[key] === zh,
  );
  if (oldEnglish !== undefined) delete state.answers[oldEnglish];
  state.answers[String(en)] = zh;

  state.selectedEnglish = null;
  state.selectedChinese = null;
  refreshPairs();
  $("feedback").textContent = "Pair connected.";
  $("feedback").className = "feedback";
}

function setMode(mode) {
  state.mode = mode;
  state.answers = {};
  state.selectedEnglish = null;
  state.selectedChinese = null;
  state.usedEnglish = new Set();
  state.usedChinese = new Set();
  if (mode === "practice") {
    if (!state.rowGroups.length) state.rowGroups = buildRowGroups(current());
    shuffleWithinRows();
  } else {
    state.meaningOrder = itemParts(current()).map((_, i) => i);
  }
  renderSentence(false);
}

function checkAnswers() {
  if (state.mode !== "practice") {
    $("feedback").textContent = "Click Remove all to enter matching practice.";
    $("feedback").className = "feedback";
    return;
  }
  const parts = itemParts(current());
  const complete = parts.every((_, i) => state.answers[i] !== undefined);
  const uniqueChinese =
    new Set(Object.values(state.answers)).size === parts.length;
  const withinRows = Object.entries(state.answers).every(
    ([en, zh]) => state.itemToRow.get(Number(en)) === state.itemToRow.get(zh),
  );
  if (
    !complete ||
    !uniqueChinese ||
    !withinRows ||
    state.usedEnglish.size !== parts.length ||
    state.usedChinese.size !== parts.length
  ) {
    $("feedback").textContent =
      "Please match every English item with a different Chinese meaning in the same row before checking.";
    $("feedback").className = "feedback bad";
    return;
  }
  let correct = 0;
  parts.forEach((part, i) => {
    const ok = state.answers[i] === i;
    if (ok) correct++;
    document
      .querySelector(`.part[data-item="${i}"]`)
      ?.classList.toggle("correct", ok);
    document
      .querySelector(`.part[data-item="${i}"]`)
      ?.classList.toggle("wrong", !ok);
    document
      .querySelector(`.meaning[data-item="${state.answers[i]}"]`)
      ?.classList.toggle("correct", ok);
    document
      .querySelector(`.meaning[data-item="${state.answers[i]}"]`)
      ?.classList.toggle("wrong", !ok);
  });
  $("feedback").textContent = `${correct} / ${parts.length} correct`;
  $("feedback").className =
    `feedback ${correct === parts.length ? "good" : "bad"}`;
  requestAnimationFrame(drawLines);
}

function renderList() {
  $("sentenceList").innerHTML = "";
  state.sentences.forEach((s, i) => {
    const button = document.createElement("button");
    button.className = `sentence-row ${i === state.index ? "active" : ""}`;
    const number = document.createElement("span");
    number.className = "number";
    number.textContent = String(i + 1).padStart(2, "0");
    const excerpt = document.createElement("span");
    const words = s.english.trim().split(/\s+/);
    excerpt.textContent =
      words.slice(0, 20).join(" ") + (words.length > 20 ? "…" : "");
    button.append(number, excerpt);
    button.addEventListener("click", () => {
      state.index = i;
      state.rowGroups = [];
      state.meaningOrder = [];
      renderSentence(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    $("sentenceList").appendChild(button);
  });
}

$("previousBtn").addEventListener("click", () => {
  state.index =
    (state.index - 1 + state.sentences.length) % state.sentences.length;
  state.rowGroups = [];
  state.meaningOrder = [];
  renderSentence(true);
});
$("nextBtn").addEventListener("click", () => {
  state.index = (state.index + 1) % state.sentences.length;
  state.rowGroups = [];
  state.meaningOrder = [];
  renderSentence(true);
});
$("locateBtn").addEventListener("click", () => {
  const row = $("sentenceList").children[state.index];
  row?.scrollIntoView({ behavior: "smooth", block: "center" });
  row?.focus({ preventScroll: true });
});
$("removeBtn").addEventListener("click", () => setMode("practice"));
$("linedBtn").addEventListener("click", () => setMode("lined"));
$("checkBtn").addEventListener("click", checkAnswers);
window.addEventListener("resize", () => {
  if (!state.sentences.length) return;
  clearTimeout(window.__rowResizeTimer);
  window.__rowResizeTimer = setTimeout(() => {
    state.rowGroups = [];
    // Reflow rows without changing the current Chinese meaning order.
    // Meanings are shuffled only when the user clicks "Remove all".
    renderSentence(true);
  }, 120);
});
init();
