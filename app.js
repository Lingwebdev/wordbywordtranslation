const state = {
  sentences: [], index: 0, mode: "lined", selectedEnglish: null,
  selectedChinese: null, answers: {}, checked: false, meaningOrder: [], usedEnglish: new Set(), usedChinese: new Set()
};

const $ = (id) => document.getElementById(id);
const palette = {
  noun: "#2563eb", verb: "#dc2626", adjective: "#159447", adverb: "#9333ea",
  pronoun: "#c2410c", preposition: "#0f766e", conjunction: "#a16207",
  phrase: "#7c3aed", other: "#475569"
};
let currentTextTitle = "";

async function init() {
  try {
    const response = await fetch("data.json");
    if (!response.ok) throw new Error("Could not load data.json");
    const data = await response.json();
    const texts = data.texts || [];
    const all = [];
    texts.forEach(text => {
      (text.sentences || []).forEach(sentence => all.push({...sentence, textTitle: text.title || "Untitled text"}));
    });
    if (!all.length) throw new Error("No sentences were found in data.json");
    state.sentences = all;
    $("totalCount").textContent = `${all.length} sentences`;
    renderList();
    renderSentence();
  } catch (error) {
    $("textTitle").textContent = "Unable to load data.json";
    $("englishSentence").textContent = error.message;
  }
}

function current() { return state.sentences[state.index]; }
function itemParts(sentence) {
  return (sentence.parts || []).filter(p => p.kind === "word" || p.kind === "phrase");
}
function renderSentence() {
  const s = current();
  state.selectedEnglish = null; state.selectedChinese = null; state.checked = false;
  state.answers = {};
  state.usedEnglish = new Set();
  state.usedChinese = new Set();
  if (!Array.isArray(state.meaningOrder) || state.meaningOrder.length !== itemParts(s).length) {
    state.meaningOrder = itemParts(s).map((_, i) => i);
  }
  $("feedback").textContent = ""; $("feedback").className = "feedback";
  $("counter").textContent = `Sentence ${state.index + 1} of ${state.sentences.length}`;
  $("textTitle").textContent = s.textTitle;
  $("englishSentence").innerHTML = "";
  (s.parts || [{text:s.english, kind:"plain"}]).forEach((part, idx) => {
    if (part.kind === "word" || part.kind === "phrase") {
      const span = document.createElement("span");
      span.className = `part pos-${part.kind === "phrase" ? "phrase" : (part.pos || "other")}`;
      span.dataset.item = String(itemParts(s).indexOf(part));
      span.textContent = part.text;
      span.addEventListener("click", () => selectEnglish(Number(span.dataset.item)));
      $("englishSentence").appendChild(span);
    } else {
      $("englishSentence").appendChild(document.createTextNode(part.text));
    }
  });
  $("meaningList").innerHTML = "";
  const parts = itemParts(s);
  if (state.meaningOrder.length !== parts.length) state.meaningOrder = parts.map((_, i) => i);
  state.meaningOrder.forEach((originalIndex) => {
    const part = parts[originalIndex];
    const span = document.createElement("span");
    span.className = `meaning pos-${part.kind === "phrase" ? "phrase" : (part.pos || "other")}`;
    span.dataset.item = String(originalIndex);
    span.textContent = part.meaning;
    span.addEventListener("click", () => selectChinese(originalIndex));
    $("meaningList").appendChild(span);
  });
  $("normalTranslation").textContent = s.translation || "";
  document.body.classList.toggle("practice", state.mode === "practice");
  $("normalTranslation").style.display = state.mode === "lined" ? "" : "none";
  $("removeBtn").classList.toggle("active", state.mode === "practice");
  $("linedBtn").classList.toggle("active", state.mode === "lined");
  $("hint").textContent = state.mode === "lined"
    ? "In lined mode, each colored English item is connected to its Chinese meaning."
    : "Choose an English item, then choose its matching Chinese meaning. Repeat for every pair, then press Check.";
  updateModeVisibility();
  renderList();
  requestAnimationFrame(drawLines);
}
function updateModeVisibility() {
  const practice = state.mode === "practice";
  $("connectorSvg").style.display = "block";
  $("normalTranslation").style.display = practice ? "none" : "";
  if (practice) {
    document.querySelectorAll(".part, .meaning").forEach(el => {
      el.style.color = "#334155";
    });
  }
}
function drawLines() {
  const svg = $("connectorSvg"), area = $("studyCard") || document.querySelector(".study-card");
  const rect = area.getBoundingClientRect();
  svg.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);
  svg.innerHTML = "";
  const parts = itemParts(current());
  const connections = state.mode === "lined"
    ? parts.map((part, i) => [i, i, part])
    : Object.entries(state.answers).map(([enIndex, zhIndex]) => [Number(enIndex), zhIndex, parts[Number(enIndex)]]);
  connections.forEach(([i, targetIndex, part]) => {
    const english = document.querySelector(`.part[data-item="${i}"]`);
    const chinese = document.querySelector(`.meaning[data-item="${targetIndex}"]`);
    if (!english || !chinese) return;
    const a = english.getBoundingClientRect(), b = chinese.getBoundingClientRect();
    const x1 = a.left + a.width/2 - rect.left, y1 = a.bottom - rect.top + 2;
    const x2 = b.left + b.width/2 - rect.left, y2 = b.top - rect.top - 2;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const mid = (y1+y2)/2;
    const curveOffset = (i % 2 === 0 ? -1 : 1) * Math.min(18, 5 + i * 1.5);
    path.setAttribute("d", `M ${x1} ${y1} C ${x1 + curveOffset} ${mid}, ${x2 - curveOffset} ${mid}, ${x2} ${y2}`);
    path.setAttribute("class", "connector");
    path.setAttribute("stroke", state.mode === "lined" ? (palette[part.pos] || palette.other) : "#d49b18");
    path.setAttribute("stroke-width", state.mode === "lined" ? "3.5" : "4");
    svg.appendChild(path);
  });
}
function refreshPairs() {
  document.querySelectorAll(".part, .meaning").forEach(el => el.classList.remove("paired", "selected"));
  Object.entries(state.answers).forEach(([enIndex, zhIndex]) => {
    document.querySelector(`.part[data-item="${enIndex}"]`)?.classList.add("paired");
    document.querySelector(`.meaning[data-item="${zhIndex}"]`)?.classList.add("paired");
  });
  // Restore the current selections after clearing and rebuilding pair highlights.
  if (state.selectedEnglish !== null) {
    document.querySelector(`.part[data-item="${state.selectedEnglish}"]`)?.classList.add("selected");
  }
  if (state.selectedChinese !== null) {
    document.querySelector(`.meaning[data-item="${state.selectedChinese}"]`)?.classList.add("selected");
  }
  state.usedEnglish = new Set(Object.keys(state.answers).map(Number));
  state.usedChinese = new Set(Object.values(state.answers));
  requestAnimationFrame(drawLines);
}
function selectEnglish(i) {
  if (state.mode !== "practice") return;

  // Keep an existing pair visible while its endpoint is selected. The old
  // pair is replaced only after the user chooses an item on the other side.
  if (state.selectedChinese !== null) {
    state.selectedEnglish = i;
    tryPair();
    return;
  }

  // Selecting another English item simply moves the active highlight.
  state.selectedEnglish = i;
  refreshPairs();
}
function selectChinese(i) {
  if (state.mode !== "practice") return;

  // If an English item is active, complete/replace that pair.
  if (state.selectedEnglish !== null) {
    state.selectedChinese = i;
    tryPair();
    return;
  }

  // Chinese can be selected first too. Selecting another Chinese item moves
  // the highlight without disturbing any existing connection.
  state.selectedChinese = i;
  refreshPairs();
}
function tryPair() {
  if (state.selectedEnglish === null || state.selectedChinese === null) return;

  const englishKey = String(state.selectedEnglish);
  const chineseIndex = state.selectedChinese;

  // Remove any old pair connected to either chosen endpoint, then establish
  // the new one-to-one connection.
  delete state.answers[englishKey];
  const previousEnglish = Object.keys(state.answers).find(
    key => state.answers[key] === chineseIndex
  );
  if (previousEnglish !== undefined) delete state.answers[previousEnglish];
  state.answers[englishKey] = chineseIndex;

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
  const count = itemParts(current()).length;
  state.meaningOrder = Array.from({length: count}, (_, i) => i);
  if (mode === "practice") {
    for (let i = state.meaningOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [state.meaningOrder[i], state.meaningOrder[j]] = [state.meaningOrder[j], state.meaningOrder[i]];
    }
  }
  renderSentence();
}
function checkAnswers() {
  if (state.mode !== "practice") {
    $("feedback").textContent = "Click Remove all to enter matching practice.";
    $("feedback").className = "feedback";
    return;
  }
  const parts = itemParts(current());
  const complete = parts.every((_, i) => state.answers[i] !== undefined);
  const uniqueChinese = new Set(Object.values(state.answers)).size === parts.length;
  if (!complete || !uniqueChinese || state.usedEnglish.size !== parts.length || state.usedChinese.size !== parts.length) {
    $("feedback").textContent = "Please connect every English item to one different Chinese meaning before checking.";
    $("feedback").className = "feedback bad";
    return;
  }
  let correct = 0;
  parts.forEach((part, i) => {
    const ok = state.answers[i] === i;
    if (ok) correct++;
    const en = document.querySelector(`.part[data-item="${i}"]`);
    const zh = document.querySelector(`.meaning[data-item="${state.answers[i]}"]`);
    en.classList.toggle("correct", ok); en.classList.toggle("wrong", !ok);
    zh.classList.toggle("correct", ok); zh.classList.toggle("wrong", !ok);
  });
  $("feedback").textContent = `${correct} / ${parts.length} correct`;
  $("feedback").className = `feedback ${correct === parts.length ? "good" : "bad"}`;
  requestAnimationFrame(drawLines);
}
function renderList() {
  $("sentenceList").innerHTML = "";
  state.sentences.forEach((s, i) => {
    const button = document.createElement("button");
    button.className = `sentence-row ${i === state.index ? "active" : ""}`;
    const number = document.createElement("span"); number.className = "number"; number.textContent = String(i+1).padStart(2,"0");
    const excerpt = document.createElement("span");
    excerpt.textContent = s.english.trim().split(/\s+/).slice(0,20).join(" ") + (s.english.trim().split(/\s+/).length > 20 ? "…" : "");
    button.append(number, excerpt);
    button.addEventListener("click", () => { state.index = i; state.meaningOrder = null; renderSentence(); window.scrollTo({top:0, behavior:"smooth"}); });
    $("sentenceList").appendChild(button);
  });
}
$("previousBtn").addEventListener("click", () => { state.index = (state.index - 1 + state.sentences.length) % state.sentences.length; state.meaningOrder = null; renderSentence(); });
$("nextBtn").addEventListener("click", () => { state.index = (state.index + 1) % state.sentences.length; state.meaningOrder = null; renderSentence(); });
$("locateBtn").addEventListener("click", () => {
  const row = $("sentenceList").children[state.index];
  row?.scrollIntoView({behavior:"smooth", block:"center"});
  row?.focus({preventScroll:true});
});
$("removeBtn").addEventListener("click", () => setMode("practice"));
$("linedBtn").addEventListener("click", () => setMode("lined"));
$("checkBtn").addEventListener("click", checkAnswers);
window.addEventListener("resize", () => requestAnimationFrame(drawLines));
init();
