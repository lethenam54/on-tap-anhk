(function () {
  "use strict";

  const STORAGE_WRONG_KEY = "anhk_quiz_wrong_ids_v1";
  const STORAGE_SESSION_KEY = "anhk_quiz_session_v1";
  const STORAGE_THEME_KEY = "anhk_quiz_theme_v1";
  const STORAGE_FONT_KEY = "anhk_quiz_font_v1";
  const STORAGE_AUTONEXT_KEY = "anhk_quiz_autonext_v1";

  const LETTERS = ["A", "B", "C", "D", "E", "F"];
  const FONT_LEVELS = ["sm", "md", "lg"];
  const REVIEW_PAGE_SIZE = 30;
  const AUTO_NEXT_DELAY_MS = 800;

  const TOPICS = window.QUIZ_TOPICS || [];
  const TRANSLATIONS = window.QUIZ_TRANSLATIONS || {};
  const QUESTION_MAP = new Map();
  TOPICS.forEach((topic) => {
    topic.questions.forEach((q) => {
      QUESTION_MAP.set(q.id, { ...q, topicId: topic.id, topicTitle: topic.title });
    });
  });

  // State
  const state = {
    mode: "practice", // "practice" | "exam"
    count: 20, // 10 | 20 | "all"
    shuffleQuestions: true,
    autoNext: loadBool(STORAGE_AUTONEXT_KEY, true),
    theme: getInitialTheme(),
    fontSize: getInitialFont(),
    selectedTopicIds: new Set(),
    collapsedGroups: new Set(TOPICS.map((t) => t.group)),
    wrongIds: loadWrongIds(),
    // Active quiz session
    session: null,
    paletteButtons: [],
    paletteCurrentIdx: -1,
    autoNextTimer: null,
    searchDebounceTimer: null,
    // Review pagination state
    reviewFilter: "all",
    reviewFilteredItems: [],
    reviewRenderedCount: 0,
    // Modal state
    modalResolve: null,
    modalPreviousFocus: null
  };

  // DOM refs
  const el = {
    themeColorMeta: document.getElementById("themeColorMeta"),
    brandHome: document.getElementById("brandHome"),
    totalStatsText: document.getElementById("totalStatsText"),
    btnFontDec: document.getElementById("btnFontDec"),
    btnFontInc: document.getElementById("btnFontInc"),
    btnThemeToggle: document.getElementById("btnThemeToggle"),
    btnExitQuiz: document.getElementById("btnExitQuiz"),

    setupScreen: document.getElementById("setupScreen"),
    resumeBanner: document.getElementById("resumeBanner"),
    resumeProgressBadge: document.getElementById("resumeProgressBadge"),
    resumeTitleText: document.getElementById("resumeTitleText"),
    resumeSubText: document.getElementById("resumeSubText"),
    btnResumeSaved: document.getElementById("btnResumeSaved"),
    btnDiscardSaved: document.getElementById("btnDiscardSaved"),
    wrongBanner: document.getElementById("wrongBanner"),
    wrongCountBadge: document.getElementById("wrongCountBadge"),
    btnPracticeWrong: document.getElementById("btnPracticeWrong"),
    btnClearWrong: document.getElementById("btnClearWrong"),

    chkShuffleQuestions: document.getElementById("chkShuffleQuestions"),
    chkAutoNext: document.getElementById("chkAutoNext"),
    autoNextWrapper: document.getElementById("autoNextWrapper"),
    selectedSummary: document.getElementById("selectedSummary"),
    btnSelectAll: document.getElementById("btnSelectAll"),
    btnDeselectAll: document.getElementById("btnDeselectAll"),
    topicSearch: document.getElementById("topicSearch"),
    topicGroupsContainer: document.getElementById("topicGroupsContainer"),
    startBarSummary: document.getElementById("startBarSummary"),
    startBarDetail: document.getElementById("startBarDetail"),
    btnStartQuiz: document.getElementById("btnStartQuiz"),

    quizScreen: document.getElementById("quizScreen"),
    quizModeBadge: document.getElementById("quizModeBadge"),
    quizCounter: document.getElementById("quizCounter"),
    quizProgressFill: document.getElementById("quizProgressFill"),
    quizAnsweredCount: document.getElementById("quizAnsweredCount"),
    btnTogglePalette: document.getElementById("btnTogglePalette"),
    questionPalette: document.getElementById("questionPalette"),
    btnClosePalette: document.getElementById("btnClosePalette"),
    paletteGrid: document.getElementById("paletteGrid"),
    questionCard: document.getElementById("questionCard"),
    questionTopic: document.getElementById("questionTopic"),
    questionIdTag: document.getElementById("questionIdTag"),
    questionText: document.getElementById("questionText"),
    optionsList: document.getElementById("optionsList"),
    instantFeedback: document.getElementById("instantFeedback"),
    btnPrevQuestion: document.getElementById("btnPrevQuestion"),
    btnNextQuestion: document.getElementById("btnNextQuestion"),
    btnSubmitQuiz: document.getElementById("btnSubmitQuiz"),

    resultScreen: document.getElementById("resultScreen"),
    confettiLayer: document.getElementById("confettiLayer"),
    scoreRingFill: document.getElementById("scoreRingFill"),
    resultSubtitle: document.getElementById("resultSubtitle"),
    resultScore: document.getElementById("resultScore"),
    resultPercent: document.getElementById("resultPercent"),
    statCorrect: document.getElementById("statCorrect"),
    statWrong: document.getElementById("statWrong"),
    statSkipped: document.getElementById("statSkipped"),
    btnRetrySame: document.getElementById("btnRetrySame"),
    btnRetryWrongFromResult: document.getElementById("btnRetryWrongFromResult"),
    btnBackToSetup: document.getElementById("btnBackToSetup"),
    reviewCountMeta: document.getElementById("reviewCountMeta"),
    reviewList: document.getElementById("reviewList"),
    reviewLoadMoreWrap: document.getElementById("reviewLoadMoreWrap"),
    btnLoadMoreReview: document.getElementById("btnLoadMoreReview"),
    btnScrollTop: document.getElementById("btnScrollTop"),

    confirmModal: document.getElementById("confirmModal"),
    modalTitle: document.getElementById("modalTitle"),
    modalMessage: document.getElementById("modalMessage"),
    modalBtnCancel: document.getElementById("modalBtnCancel"),
    modalBtnExtra: document.getElementById("modalBtnExtra"),
    modalBtnConfirm: document.getElementById("modalBtnConfirm")
  };

  // Storage helpers
  function loadBool(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      if (val === "true") return true;
      if (val === "false") return false;
      return fallback;
    } catch {
      return fallback;
    }
  }

  function saveString(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota errors
    }
  }

  function getInitialTheme() {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === "dark" || saved === "light") return saved;
      if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
        return "dark";
      }
    } catch {}
    return "light";
  }

  function getInitialFont() {
    try {
      const saved = localStorage.getItem(STORAGE_FONT_KEY);
      if (FONT_LEVELS.includes(saved)) return saved;
    } catch {}
    return "md";
  }

  function loadWrongIds() {
    try {
      const raw = localStorage.getItem(STORAGE_WRONG_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return new Set();
      return new Set(parsed.filter((id) => QUESTION_MAP.has(id)));
    } catch {
      return new Set();
    }
  }

  function saveWrongIds() {
    saveString(STORAGE_WRONG_KEY, JSON.stringify([...state.wrongIds]));
  }

  // Saved in-progress session helpers
  function saveActiveSession() {
    const s = state.session;
    if (!s || !s.questions || !s.questions.length) return;
    try {
      const payload = {
        mode: s.mode,
        sourceLabel: s.sourceLabel,
        isWrongPractice: Boolean(s.isWrongPractice),
        currentIndex: s.currentIndex,
        savedAt: Date.now(),
        questions: s.questions.map((q) => ({
          id: q.id,
          order: q.optionOrder,
          selectedIndex: q.selectedIndex
        }))
      };
      localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }

  function loadSavedSession() {
    try {
      const raw = localStorage.getItem(STORAGE_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.questions) || !parsed.questions.length) return null;

      const rebuiltQuestions = [];
      const rebuiltRawPool = [];

      for (const item of parsed.questions) {
        const rawQ = QUESTION_MAP.get(item.id);
        if (!rawQ) continue;
        rebuiltRawPool.push(rawQ);
        const trans = TRANSLATIONS[rawQ.id];
        const validOrder =
          Array.isArray(item.order) &&
          item.order.length === rawQ.o.length &&
          item.order.every((i) => typeof i === "number" && i >= 0 && i < rawQ.o.length);
        const order = validOrder ? item.order : rawQ.o.map((_, i) => i);

        const options = order.map((origIdx) => rawQ.o[origIdx]);
        const optionsVi = trans && Array.isArray(trans.o) ? order.map((origIdx) => trans.o[origIdx] || "") : null;
        const correctIndex = order.indexOf(rawQ.a);
        const selectedIndex =
          typeof item.selectedIndex === "number" && item.selectedIndex >= 0 && item.selectedIndex < options.length
            ? item.selectedIndex
            : null;

        rebuiltQuestions.push({
          id: rawQ.id,
          topicTitle: rawQ.topicTitle,
          q: rawQ.q,
          qVi: trans ? trans.q : null,
          options,
          optionsVi,
          optionOrder: order,
          correctIndex,
          selectedIndex
        });
      }

      if (!rebuiltQuestions.length) return null;

      const safeIndex = Math.max(0, Math.min(Number(parsed.currentIndex) || 0, rebuiltQuestions.length - 1));
      return {
        mode: parsed.mode === "exam" ? "exam" : "practice",
        sourceLabel: parsed.sourceLabel || "Bài đang làm",
        isWrongPractice: Boolean(parsed.isWrongPractice),
        rawPool: rebuiltRawPool,
        questions: rebuiltQuestions,
        currentIndex: safeIndex
      };
    } catch {
      return null;
    }
  }

  function clearSavedSession() {
    try {
      localStorage.removeItem(STORAGE_SESSION_KEY);
    } catch {}
  }

  function renderResumeBanner() {
    const saved = loadSavedSession();
    if (!saved) {
      el.resumeBanner.classList.add("hidden");
      return;
    }
    const answered = saved.questions.filter((q) => q.selectedIndex !== null).length;
    const currentNum = saved.currentIndex + 1;
    const total = saved.questions.length;
    const modeLabel = saved.mode === "practice" ? "Ôn tập" : "Thi thử";

    el.resumeProgressBadge.textContent = `Câu ${currentNum} / ${total}`;
    el.resumeTitleText.textContent = `Đang làm dở: ${saved.sourceLabel}`;
    el.resumeSubText.textContent = `Chế độ ${modeLabel} • Đã trả lời ${answered}/${total} câu.`;
    el.resumeBanner.classList.remove("hidden");
  }

  function resumeSavedSession(savedSession) {
    if (!savedSession) return;
    clearAutoNextTimer();
    state.session = savedSession;
    buildPalette();
    savedSession.questions.forEach((_, idx) => updatePaletteButtonState(idx));
    setPaletteOpen(false);
    showScreen("quiz");
    renderCurrentQuestion();
  }

  // Theme & Font helpers
  function applyTheme(theme) {
    state.theme = theme;
    const isDark = theme === "dark";
    if (isDark) {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    if (el.themeColorMeta) {
      el.themeColorMeta.setAttribute("content", isDark ? "#0f172a" : "#ffffff");
    }
    el.btnThemeToggle.textContent = isDark ? "☀" : "🌙";
    el.btnThemeToggle.setAttribute("aria-pressed", String(isDark));
    el.btnThemeToggle.setAttribute("title", isDark ? "Chuyển sang chế độ Sáng" : "Chuyển sang chế độ Tối");
    saveString(STORAGE_THEME_KEY, theme);
  }

  function applyFontSize(size) {
    state.fontSize = size;
    if (size === "md") {
      document.documentElement.removeAttribute("data-font");
    } else {
      document.documentElement.setAttribute("data-font", size);
    }
    const idx = FONT_LEVELS.indexOf(size);
    el.btnFontDec.disabled = idx <= 0;
    el.btnFontInc.disabled = idx >= FONT_LEVELS.length - 1;
    saveString(STORAGE_FONT_KEY, size);
  }

  function clearAutoNextTimer() {
    if (state.autoNextTimer !== null) {
      clearTimeout(state.autoNextTimer);
      state.autoNextTimer = null;
    }
  }

  // Custom Modal (replaces window.confirm)
  function isModalOpen() {
    return !el.confirmModal.classList.contains("hidden");
  }

  function closeModal(result) {
    if (!isModalOpen()) return;
    el.confirmModal.classList.add("hidden");
    const resolver = state.modalResolve;
    state.modalResolve = null;
    if (state.modalPreviousFocus && typeof state.modalPreviousFocus.focus === "function") {
      state.modalPreviousFocus.focus();
    }
    state.modalPreviousFocus = null;
    if (resolver) resolver(result);
  }

  function showModal({ title, message, confirmText = "Đồng ý", cancelText = "Hủy", confirmVariant = "primary", extraText = "", extraVariant = "secondary" }) {
    return new Promise((resolve) => {
      state.modalPreviousFocus = document.activeElement;
      state.modalResolve = resolve;

      el.modalTitle.textContent = title;
      el.modalMessage.textContent = message;
      el.modalBtnCancel.textContent = cancelText;
      el.modalBtnConfirm.textContent = confirmText;

      el.modalBtnConfirm.className = `btn btn-${confirmVariant}`;

      if (extraText) {
        el.modalBtnExtra.textContent = extraText;
        el.modalBtnExtra.className = `btn btn-${extraVariant}`;
      } else {
        el.modalBtnExtra.className = "btn btn-secondary hidden";
      }

      el.confirmModal.classList.remove("hidden");
      el.modalBtnConfirm.focus();
    });
  }

  // Fisher-Yates shuffle
  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // Detect if options reference letter labels
  function shouldPreserveOptionOrder(options) {
    const refPatterns = [
      /\b(đáp án\s+)?[A-E](\s*,\s*[A-E])*(\s+(và|and|or|hoặc)\s+[A-E])\b/i,
      /\bcả\s+[A-E]\b/i,
      /\bcả\s+(hai|ba|bốn|2|3|4)\s+(văn bản|đáp án|phương án)\b/i,
      /tất cả các (loại|đáp án|phương án) trên/i,
      /không có đáp án nào đúng/i
    ];
    return options.some((opt) => refPatterns.some((re) => re.test(opt)));
  }

  function prepareQuestion(rawQ) {
    const preserveOrder = shouldPreserveOptionOrder(rawQ.o);
    const trans = TRANSLATIONS[rawQ.id];
    const origIndices = rawQ.o.map((_, idx) => idx);
    const optionOrder = preserveOrder ? origIndices : shuffleArray(origIndices);
    const options = optionOrder.map((origIdx) => rawQ.o[origIdx]);
    const optionsVi = trans && Array.isArray(trans.o) ? optionOrder.map((origIdx) => trans.o[origIdx] || "") : null;
    const correctIndex = optionOrder.indexOf(rawQ.a);

    return {
      id: rawQ.id,
      topicTitle: rawQ.topicTitle,
      q: rawQ.q,
      qVi: trans ? trans.q : null,
      options,
      optionsVi,
      optionOrder,
      correctIndex,
      selectedIndex: null,
      preservedOrder: preserveOrder
    };
  }

  // UI helpers
  function showScreen(name) {
    clearAutoNextTimer();
    el.setupScreen.classList.toggle("hidden", name !== "setup");
    el.quizScreen.classList.toggle("hidden", name !== "quiz");
    el.resultScreen.classList.toggle("hidden", name !== "result");
    el.btnExitQuiz.classList.toggle("hidden", name === "setup");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function setPaletteOpen(open) {
    el.questionPalette.classList.toggle("hidden", !open);
    el.btnTogglePalette.setAttribute("aria-expanded", String(open));
  }

  function renderWrongBanner() {
    const count = state.wrongIds.size;
    if (count > 0) {
      el.wrongBanner.classList.remove("hidden");
      el.wrongCountBadge.textContent = `${count} câu`;
    } else {
      el.wrongBanner.classList.add("hidden");
    }
  }

  function syncAutoNextToggleAvailability() {
    const isPractice = state.mode === "practice";
    el.chkAutoNext.disabled = !isPractice;
    el.autoNextWrapper.classList.toggle("disabled", !isPractice);
  }

  function renderTopicGroups(filterText = "") {
    const keyword = filterText.trim().toLowerCase();
    const groupsMap = new Map();

    TOPICS.forEach((topic) => {
      if (keyword && !topic.title.toLowerCase().includes(keyword) && !topic.group.toLowerCase().includes(keyword)) {
        return;
      }
      if (!groupsMap.has(topic.group)) {
        groupsMap.set(topic.group, []);
      }
      groupsMap.get(topic.group).push(topic);
    });

    el.topicGroupsContainer.innerHTML = "";

    if (groupsMap.size === 0) {
      el.topicGroupsContainer.innerHTML = `<p class="muted" style="padding: 12px 0;">Không tìm thấy chủ đề phù hợp.</p>`;
      return;
    }

    const fragment = document.createDocumentFragment();

    groupsMap.forEach((groupTopics, groupName) => {
      const groupTotalQ = groupTopics.reduce((sum, t) => sum + t.questions.length, 0);
      const selectedInGroup = groupTopics.filter((t) => state.selectedTopicIds.has(t.id)).length;
      const allGroupSelected = selectedInGroup === groupTopics.length;
      const isCollapsed = !keyword && state.collapsedGroups.has(groupName);

      const groupEl = document.createElement("div");
      groupEl.className = `topic-group${isCollapsed ? " collapsed" : ""}`;

      const header = document.createElement("div");
      header.className = "topic-group-header";

      const collapseBtn = document.createElement("button");
      collapseBtn.type = "button";
      collapseBtn.className = "topic-group-toggle";
      collapseBtn.setAttribute("aria-expanded", String(!isCollapsed));

      const metaSpan = document.createElement("span");
      metaSpan.className = "topic-group-meta";
      metaSpan.textContent = `(${selectedInGroup}/${groupTopics.length} bài • ${groupTotalQ} câu)`;

      collapseBtn.innerHTML = `<span class="topic-chevron" aria-hidden="true">▼</span><span class="topic-group-title">${escapeHtml(groupName)}</span>`;
      collapseBtn.appendChild(metaSpan);

      collapseBtn.addEventListener("click", () => {
        const nowCollapsed = groupEl.classList.toggle("collapsed");
        collapseBtn.setAttribute("aria-expanded", String(!nowCollapsed));
        if (nowCollapsed) {
          state.collapsedGroups.add(groupName);
        } else {
          state.collapsedGroups.delete(groupName);
        }
      });

      const toggleGroupBtn = document.createElement("button");
      toggleGroupBtn.type = "button";
      toggleGroupBtn.className = "link-btn";
      toggleGroupBtn.textContent = allGroupSelected ? "Bỏ chọn nhóm" : "Chọn cả nhóm";

      const listEl = document.createElement("div");
      listEl.className = "topic-list";
      const groupCheckboxes = [];

      function syncGroupHeader() {
        const countNow = groupTopics.filter((t) => state.selectedTopicIds.has(t.id)).length;
        metaSpan.textContent = `(${countNow}/${groupTopics.length} bài • ${groupTotalQ} câu)`;
        toggleGroupBtn.textContent = countNow === groupTopics.length ? "Bỏ chọn nhóm" : "Chọn cả nhóm";
      }

      toggleGroupBtn.addEventListener("click", () => {
        const currentlyAll = groupTopics.every((t) => state.selectedTopicIds.has(t.id));
        groupTopics.forEach((t, idx) => {
          const nextChecked = !currentlyAll;
          if (nextChecked) {
            state.selectedTopicIds.add(t.id);
          } else {
            state.selectedTopicIds.delete(t.id);
          }
          const pair = groupCheckboxes[idx];
          if (pair) {
            pair.cb.checked = nextChecked;
            pair.item.classList.toggle("checked", nextChecked);
          }
        });
        syncGroupHeader();
        updateSelectionSummary();
      });

      header.appendChild(collapseBtn);
      header.appendChild(toggleGroupBtn);
      groupEl.appendChild(header);

      groupTopics.forEach((topic) => {
        const checked = state.selectedTopicIds.has(topic.id);
        const item = document.createElement("label");
        item.className = `topic-item${checked ? " checked" : ""}`;

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = checked;
        cb.addEventListener("change", () => {
          if (cb.checked) {
            state.selectedTopicIds.add(topic.id);
          } else {
            state.selectedTopicIds.delete(topic.id);
          }
          item.classList.toggle("checked", cb.checked);
          syncGroupHeader();
          updateSelectionSummary();
        });

        const titleSpan = document.createElement("span");
        titleSpan.className = "topic-item-title";
        titleSpan.textContent = topic.title;

        const countSpan = document.createElement("span");
        countSpan.className = "topic-item-count";
        countSpan.textContent = `${topic.questions.length} câu`;

        item.appendChild(cb);
        item.appendChild(titleSpan);
        item.appendChild(countSpan);
        listEl.appendChild(item);
        groupCheckboxes.push({ cb, item });
      });

      groupEl.appendChild(listEl);
      fragment.appendChild(groupEl);
    });

    el.topicGroupsContainer.appendChild(fragment);
  }

  function getSelectedPool() {
    const pool = [];
    TOPICS.forEach((topic) => {
      if (state.selectedTopicIds.has(topic.id)) {
        topic.questions.forEach((q) => {
          pool.push({ ...q, topicTitle: topic.title });
        });
      }
    });
    return pool;
  }

  function updateSelectionSummary() {
    const selectedTopicsCount = state.selectedTopicIds.size;
    const poolSize = getSelectedPool().length;

    if (selectedTopicsCount === 0) {
      el.selectedSummary.textContent = "Chưa chọn chủ đề nào";
      el.startBarSummary.textContent = "Chưa chọn chủ đề";
      el.btnStartQuiz.disabled = true;
    } else {
      el.selectedSummary.textContent = `Đã chọn ${selectedTopicsCount}/${TOPICS.length} chủ đề (${poolSize} câu hỏi)`;
      const effectiveCount = state.count === "all" ? poolSize : Math.min(state.count, poolSize);
      el.startBarSummary.textContent = `Sẽ làm ${effectiveCount} / ${poolSize} câu`;
      el.btnStartQuiz.disabled = false;
    }

    const modeLabel = state.mode === "practice" ? "Ôn tập" : "Thi thử";
    const countLabel = state.count === "all" ? "Làm hết" : `${state.count} câu`;
    el.startBarDetail.textContent = `Chế độ: ${modeLabel} • ${countLabel}`;
  }

  // Optimized Palette: built once per quiz session, updated in O(1)
  function buildPalette() {
    const s = state.session;
    el.paletteGrid.innerHTML = "";
    state.paletteButtons = [];
    state.paletteCurrentIdx = -1;
    if (!s) return;

    const fragment = document.createDocumentFragment();
    s.questions.forEach((_, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pal-btn";
      btn.textContent = idx + 1;
      btn.setAttribute("aria-label", `Chuyển đến câu ${idx + 1}`);
      btn.addEventListener("click", () => {
        goToQuestion(idx, false);
      });
      state.paletteButtons.push(btn);
      fragment.appendChild(btn);
    });
    el.paletteGrid.appendChild(fragment);
  }

  function updatePaletteButtonState(idx) {
    const s = state.session;
    const btn = state.paletteButtons[idx];
    if (!s || !btn) return;
    const q = s.questions[idx];

    btn.classList.remove("answered", "correct", "wrong");
    if (q.selectedIndex !== null) {
      if (s.mode === "practice") {
        btn.classList.add(q.selectedIndex === q.correctIndex ? "correct" : "wrong");
      } else {
        btn.classList.add("answered");
      }
    }
  }

  function syncPaletteCurrent(newIdx) {
    if (state.paletteCurrentIdx !== -1 && state.paletteButtons[state.paletteCurrentIdx]) {
      const prevBtn = state.paletteButtons[state.paletteCurrentIdx];
      prevBtn.classList.remove("current");
      prevBtn.removeAttribute("aria-current");
    }
    if (state.paletteButtons[newIdx]) {
      const currBtn = state.paletteButtons[newIdx];
      currBtn.classList.add("current");
      currBtn.setAttribute("aria-current", "step");
    }
    state.paletteCurrentIdx = newIdx;
  }

  // Start quiz
  function startQuizFromPool(rawPool, sourceLabel, isWrongPractice = false) {
    if (!rawPool.length) return;
    clearAutoNextTimer();

    let selected = state.shuffleQuestions ? shuffleArray(rawPool) : rawPool.slice();
    if (!isWrongPractice && state.count !== "all") {
      selected = selected.slice(0, Math.min(state.count, selected.length));
    }

    const questions = selected.map(prepareQuestion);

    state.session = {
      mode: state.mode,
      sourceLabel,
      isWrongPractice,
      rawPool: rawPool.slice(),
      questions,
      currentIndex: 0
    };

    buildPalette();
    setPaletteOpen(false);
    saveActiveSession();
    showScreen("quiz");
    renderCurrentQuestion();
  }

  function goToQuestion(targetIdx) {
    const s = state.session;
    if (!s || targetIdx < 0 || targetIdx >= s.questions.length) return;
    clearAutoNextTimer();
    s.currentIndex = targetIdx;
    saveActiveSession();
    renderCurrentQuestion({ animateCard: true });

    // Chỉ cuộn nhẹ nếu phần đầu thẻ câu hỏi bị khuất lên trên thanh tiêu đề (không nhảy lên đầu trang)
    if (el.questionCard) {
      const rect = el.questionCard.getBoundingClientRect();
      if (rect.top < 64) {
        window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - 74), behavior: "auto" });
      }
    }
  }

  function renderCurrentQuestion({ animateCard = false, justAnsweredIdx = -1 } = {}) {
    const s = state.session;
    if (!s) return;

    if (animateCard && el.questionCard) {
      el.questionCard.classList.remove("animate-in");
      void el.questionCard.offsetWidth;
      el.questionCard.classList.add("animate-in");
    }

    const total = s.questions.length;
    const idx = s.currentIndex;
    const q = s.questions[idx];
    const answeredCount = s.questions.filter((item) => item.selectedIndex !== null).length;

    el.quizModeBadge.textContent = s.mode === "practice" ? "Chế độ Ôn tập" : "Chế độ Thi thử";
    el.quizCounter.textContent = `Câu ${idx + 1} / ${total}`;
    el.quizProgressFill.style.width = `${((idx + 1) / total) * 100}%`;
    el.quizAnsweredCount.textContent = `Đã trả lời: ${answeredCount} / ${total}`;

    el.questionTopic.textContent = q.topicTitle;
    el.questionIdTag.textContent = `#${q.id}`;
    el.questionText.textContent = `Câu ${idx + 1}. ${q.q}`;

    // Render options
    el.optionsList.innerHTML = "";
    const locked = s.mode === "practice" && q.selectedIndex !== null;
    const optFragment = document.createDocumentFragment();

    q.options.forEach((optText, optIdx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(q.selectedIndex === optIdx));
      btn.disabled = locked;

      if (s.mode === "practice" && q.selectedIndex !== null) {
        if (optIdx === q.correctIndex) {
          btn.classList.add("correct");
          if (justAnsweredIdx === optIdx) btn.classList.add("anim-correct");
        } else if (optIdx === q.selectedIndex && optIdx !== q.correctIndex) {
          btn.classList.add("wrong");
          if (justAnsweredIdx === optIdx) btn.classList.add("anim-wrong");
        }
      } else if (q.selectedIndex === optIdx) {
        btn.classList.add("selected");
      }

      btn.innerHTML = `<span class="option-letter">${LETTERS[optIdx]}</span><span class="option-text">${escapeHtml(optText)}</span>`;
      btn.addEventListener("click", () => handleSelectOption(optIdx));
      optFragment.appendChild(btn);
    });
    el.optionsList.appendChild(optFragment);

    // Instant feedback in practice mode
    if (s.mode === "practice" && q.selectedIndex !== null) {
      el.instantFeedback.classList.remove("hidden", "correct", "wrong");
      const isCorrect = q.selectedIndex === q.correctIndex;
      let statusHtml = "";

      if (isCorrect) {
        el.instantFeedback.classList.add("correct");
        statusHtml =
          state.autoNext && idx < total - 1
            ? "<strong>Chính xác!</strong> Đang chuyển sang câu tiếp theo..."
            : "<strong>Chính xác!</strong>";
      } else {
        el.instantFeedback.classList.add("wrong");
        statusHtml = `<strong>Chưa đúng.</strong> Đáp án đúng là <strong>${LETTERS[q.correctIndex]}.</strong> ${escapeHtml(q.options[q.correctIndex])}`;
      }

      if (q.qVi) {
        const correctVi = q.optionsVi ? q.optionsVi[q.correctIndex] : "";
        const wrongChosenVi = !isCorrect && q.optionsVi ? q.optionsVi[q.selectedIndex] : "";
        statusHtml += `
          <div class="feedback-translation">
            <div class="feedback-translation-title">Dịch nghĩa tiếng Việt</div>
            <p><strong>Câu hỏi:</strong> ${escapeHtml(q.qVi)}</p>
            ${correctVi ? `<p><strong>Đáp án đúng (${LETTERS[q.correctIndex]}):</strong> ${escapeHtml(correctVi)}</p>` : ""}
            ${wrongChosenVi ? `<p><strong>Bạn chọn (${LETTERS[q.selectedIndex]}):</strong> ${escapeHtml(wrongChosenVi)}</p>` : ""}
          </div>
        `;
      }

      el.instantFeedback.innerHTML = statusHtml;
    } else {
      el.instantFeedback.classList.add("hidden");
    }

    // Navigation buttons
    el.btnPrevQuestion.disabled = idx === 0;
    const isLast = idx === total - 1;
    el.btnNextQuestion.classList.toggle("hidden", isLast);
    el.btnSubmitQuiz.classList.toggle("hidden", !isLast && s.mode === "practice");

    if (s.mode === "exam") {
      el.btnSubmitQuiz.classList.remove("hidden");
      el.btnSubmitQuiz.textContent = isLast ? "Nộp bài" : `Nộp bài (${answeredCount}/${total})`;
    } else {
      el.btnSubmitQuiz.textContent = "Xem kết quả";
    }

    // O(1) palette highlight update
    syncPaletteCurrent(idx);
  }

  function handleSelectOption(optIdx) {
    const s = state.session;
    if (!s) return;
    const idx = s.currentIndex;
    const q = s.questions[idx];

    if (s.mode === "practice" && q.selectedIndex !== null) {
      return;
    }

    clearAutoNextTimer();
    q.selectedIndex = optIdx;

    if (s.mode === "practice") {
      const isCorrect = optIdx === q.correctIndex;
      if (isCorrect) {
        state.wrongIds.delete(q.id);
        if (navigator.vibrate) navigator.vibrate(12);
      } else {
        state.wrongIds.add(q.id);
        if (navigator.vibrate) navigator.vibrate([25, 35, 25]);
      }
      saveWrongIds();

      updatePaletteButtonState(idx);
      saveActiveSession();
      renderCurrentQuestion({ justAnsweredIdx: optIdx });

      // Auto-advance only when correct and not on the last question
      if (state.autoNext && isCorrect && idx < s.questions.length - 1) {
        state.autoNextTimer = setTimeout(() => {
          state.autoNextTimer = null;
          if (state.session && state.session.currentIndex === idx) {
            goToQuestion(idx + 1);
          }
        }, AUTO_NEXT_DELAY_MS);
      }
    } else {
      updatePaletteButtonState(idx);
      saveActiveSession();
      renderCurrentQuestion({ justAnsweredIdx: optIdx });
    }
  }

  async function finishQuiz() {
    const s = state.session;
    if (!s) return;
    clearAutoNextTimer();

    const firstUnansweredIdx = s.questions.findIndex((q) => q.selectedIndex === null);
    if (firstUnansweredIdx !== -1) {
      const unanswered = s.questions.filter((q) => q.selectedIndex === null).length;
      const action = await showModal({
        title: "Còn câu chưa trả lời",
        message: `Bạn còn ${unanswered} câu chưa chọn đáp án. Bạn muốn nộp bài ngay hay quay lại làm tiếp?`,
        confirmText: "Nộp bài ngay",
        cancelText: "Ở lại",
        extraText: `Tới câu ${firstUnansweredIdx + 1}`,
        confirmVariant: "success"
      });
      if (action === "extra") {
        goToQuestion(firstUnansweredIdx, true);
        return;
      }
      if (action !== "confirm") return;
    }

    // Update wrongIds and clear saved in-progress session
    clearSavedSession();
    s.questions.forEach((q) => {
      if (q.selectedIndex === null) return;
      if (q.selectedIndex === q.correctIndex) {
        state.wrongIds.delete(q.id);
      } else {
        state.wrongIds.add(q.id);
      }
    });
    saveWrongIds();

    const total = s.questions.length;
    const correct = s.questions.filter((q) => q.selectedIndex === q.correctIndex).length;
    const skipped = s.questions.filter((q) => q.selectedIndex === null).length;
    const wrong = total - correct - skipped;
    const percent = total ? Math.round((correct / total) * 100) : 0;

    el.resultSubtitle.textContent = s.sourceLabel;
    el.resultScore.textContent = `${correct} / ${total}`;
    el.resultPercent.textContent = `${percent}% chính xác`;
    el.statCorrect.textContent = correct;
    el.statWrong.textContent = wrong;
    el.statSkipped.textContent = skipped;

    const wrongQuestionsInSession = s.questions.filter((q) => q.selectedIndex !== q.correctIndex);
    el.btnRetryWrongFromResult.classList.toggle("hidden", wrongQuestionsInSession.length === 0);

    state.reviewFilter = "all";
    document.querySelectorAll(".filter-btn").forEach((b) => {
      const active = b.dataset.filter === "all";
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });

    resetAndRenderReviewList();
    showScreen("result");
    animateScoreRing(percent);
    if (percent >= 80 && total > 0) {
      triggerConfetti();
    }
  }

  function animateScoreRing(percent) {
    if (!el.scoreRingFill) return;
    const circumference = 2 * Math.PI * 52; // ~326.73
    el.scoreRingFill.classList.remove("is-high", "is-mid", "is-low");
    el.scoreRingFill.classList.add(percent >= 80 ? "is-high" : percent >= 50 ? "is-mid" : "is-low");
    el.scoreRingFill.style.strokeDashoffset = String(circumference);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const offset = circumference * (1 - percent / 100);
        el.scoreRingFill.style.strokeDashoffset = String(offset);
      });
    });
  }

  function triggerConfetti() {
    if (!el.confettiLayer) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    el.confettiLayer.innerHTML = "";
    const colors = ["#1558a6", "#38bdf8", "#22c55e", "#f59e0b", "#ec4899"];
    const fragment = document.createDocumentFragment();

    for (let i = 0; i < 28; i++) {
      const piece = document.createElement("span");
      piece.className = "confetti-piece";
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = `${Math.random() * 0.45}s`;
      piece.style.setProperty("--dur", `${1.3 + Math.random() * 0.9}s`);
      piece.style.setProperty("--drift", `${(Math.random() - 0.5) * 90}px`);
      piece.style.setProperty("--rot", `${(Math.random() > 0.5 ? 1 : -1) * (240 + Math.random() * 360)}deg`);
      fragment.appendChild(piece);
    }

    el.confettiLayer.appendChild(fragment);
    setTimeout(() => {
      if (el.confettiLayer) el.confettiLayer.innerHTML = "";
    }, 2600);
  }

  // Incremental review list rendering
  function resetAndRenderReviewList() {
    const s = state.session;
    if (!s) return;

    state.reviewFilteredItems = s.questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => {
        if (state.reviewFilter === "correct") return q.selectedIndex === q.correctIndex;
        if (state.reviewFilter === "wrong") return q.selectedIndex !== q.correctIndex;
        return true;
      });

    state.reviewRenderedCount = 0;
    el.reviewList.innerHTML = "";

    if (state.reviewFilteredItems.length === 0) {
      el.reviewCountMeta.textContent = "0 câu hỏi";
      el.reviewList.innerHTML = `<p class="muted">Không có câu hỏi nào trong mục lọc này.</p>`;
      el.reviewLoadMoreWrap.classList.add("hidden");
      return;
    }

    appendNextReviewChunk();
  }

  function appendNextReviewChunk() {
    const items = state.reviewFilteredItems;
    const start = state.reviewRenderedCount;
    const end = Math.min(start + REVIEW_PAGE_SIZE, items.length);
    const fragment = document.createDocumentFragment();

    for (let i = start; i < end; i++) {
      const { q, idx } = items[i];
      const isCorrect = q.selectedIndex === q.correctIndex;
      const isSkipped = q.selectedIndex === null;

      const card = document.createElement("div");
      card.className = `review-item ${isCorrect ? "is-correct" : isSkipped ? "is-skipped" : "is-wrong"}`;

      const statusText = isCorrect ? "Đúng" : isSkipped ? "Chưa làm" : "Sai";
      const statusColor = isCorrect ? "color: var(--success)" : isSkipped ? "color: var(--warning-text)" : "color: var(--danger)";

      let optionsHtml = "";
      q.options.forEach((optText, optIdx) => {
        let cls = "review-opt";
        let tag = "";
        if (optIdx === q.correctIndex) {
          cls += " opt-correct";
          tag = " ✓ (Đáp án đúng)";
        } else if (optIdx === q.selectedIndex && optIdx !== q.correctIndex) {
          cls += " opt-wrong";
          tag = " ✕ (Bạn chọn)";
        }
        const viOpt = q.optionsVi && q.optionsVi[optIdx] ? `<span class="review-opt-vi">→ ${escapeHtml(q.optionsVi[optIdx])}</span>` : "";
        optionsHtml += `<div class="${cls}"><strong>${LETTERS[optIdx]}.</strong> ${escapeHtml(optText)}${tag}${viOpt}</div>`;
      });

      const qViHtml = q.qVi ? `<div class="review-q-vi">Dịch: ${escapeHtml(q.qVi)}</div>` : "";

      card.innerHTML = `
        <div class="review-item-head">
          <span class="muted">${escapeHtml(q.topicTitle)} • #${escapeHtml(q.id)}</span>
          <strong style="${statusColor}">${statusText}</strong>
        </div>
        <div class="review-q">Câu ${idx + 1}. ${escapeHtml(q.q)}</div>
        ${qViHtml}
        <div class="review-options">${optionsHtml}</div>
      `;

      fragment.appendChild(card);
    }

    el.reviewList.appendChild(fragment);
    state.reviewRenderedCount = end;

    const remaining = items.length - end;
    el.reviewCountMeta.textContent = `Hiển thị ${end} / ${items.length} câu`;

    if (remaining > 0) {
      el.btnLoadMoreReview.textContent = `Xem thêm ${Math.min(REVIEW_PAGE_SIZE, remaining)} câu (còn ${remaining} câu)`;
      el.reviewLoadMoreWrap.classList.remove("hidden");
    } else {
      el.reviewLoadMoreWrap.classList.add("hidden");
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function returnToSetup() {
    clearAutoNextTimer();
    state.session = null;
    state.paletteButtons = [];
    state.paletteCurrentIdx = -1;
    renderResumeBanner();
    renderWrongBanner();
    updateSelectionSummary();
    showScreen("setup");
  }

  async function confirmExitToSetup() {
    if (!el.quizScreen.classList.contains("hidden") && state.session) {
      const s = state.session;
      const answered = s.questions.filter((q) => q.selectedIndex !== null).length;
      const action = await showModal({
        title: "Tạm dừng bài làm?",
        message: `Bạn đang ở Câu ${s.currentIndex + 1} / ${s.questions.length} (đã trả lời ${answered} câu). Bạn muốn lưu tạm để lần sau làm tiếp hay hủy bài này?`,
        confirmText: "Lưu tạm & thoát",
        cancelText: "Làm tiếp",
        extraText: "Hủy bài này",
        confirmVariant: "primary",
        extraVariant: "danger"
      });
      if (action === "confirm") {
        saveActiveSession();
        returnToSetup();
        return;
      }
      if (action === "extra") {
        clearSavedSession();
        returnToSetup();
        return;
      }
      return;
    }
    returnToSetup();
  }

  // Event bindings
  function initEvents() {
    // Theme & font controls
    el.btnThemeToggle.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });

    el.btnFontDec.addEventListener("click", () => {
      const idx = FONT_LEVELS.indexOf(state.fontSize);
      if (idx > 0) applyFontSize(FONT_LEVELS[idx - 1]);
    });

    el.btnFontInc.addEventListener("click", () => {
      const idx = FONT_LEVELS.indexOf(state.fontSize);
      if (idx < FONT_LEVELS.length - 1) applyFontSize(FONT_LEVELS[idx + 1]);
    });

    // Modal controls
    el.modalBtnCancel.addEventListener("click", () => closeModal("cancel"));
    el.modalBtnConfirm.addEventListener("click", () => closeModal("confirm"));
    el.modalBtnExtra.addEventListener("click", () => closeModal("extra"));
    el.confirmModal.addEventListener("click", (e) => {
      if (e.target === el.confirmModal) closeModal("cancel");
    });

    // Mode buttons
    document.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.mode = btn.dataset.mode;
        document.querySelectorAll(".seg-btn").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-checked", String(active));
        });
        syncAutoNextToggleAvailability();
        updateSelectionSummary();
      });
    });

    // Count buttons
    document.querySelectorAll(".pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = btn.dataset.count;
        state.count = val === "all" ? "all" : Number(val);
        document.querySelectorAll(".pill-btn").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-checked", String(active));
        });
        updateSelectionSummary();
      });
    });

    el.chkShuffleQuestions.addEventListener("change", () => {
      state.shuffleQuestions = el.chkShuffleQuestions.checked;
    });

    el.chkAutoNext.addEventListener("change", () => {
      state.autoNext = el.chkAutoNext.checked;
      saveString(STORAGE_AUTONEXT_KEY, String(state.autoNext));
    });

    el.btnSelectAll.addEventListener("click", () => {
      TOPICS.forEach((t) => state.selectedTopicIds.add(t.id));
      renderTopicGroups(el.topicSearch.value);
      updateSelectionSummary();
    });

    el.btnDeselectAll.addEventListener("click", () => {
      state.selectedTopicIds.clear();
      renderTopicGroups(el.topicSearch.value);
      updateSelectionSummary();
    });

    el.topicSearch.addEventListener("input", () => {
      clearTimeout(state.searchDebounceTimer);
      state.searchDebounceTimer = setTimeout(() => {
        renderTopicGroups(el.topicSearch.value);
      }, 120);
    });

    // Mobile swipe gesture on question card
    if (el.questionCard) {
      let touchStartX = 0;
      let touchStartY = 0;
      el.questionCard.addEventListener(
        "touchstart",
        (e) => {
          if (e.touches.length !== 1) return;
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
        },
        { passive: true }
      );
      el.questionCard.addEventListener(
        "touchend",
        (e) => {
          if (!state.session || e.changedTouches.length !== 1) return;
          const dx = e.changedTouches[0].clientX - touchStartX;
          const dy = e.changedTouches[0].clientY - touchStartY;
          if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            if (dx < 0 && state.session.currentIndex < state.session.questions.length - 1) {
              goToQuestion(state.session.currentIndex + 1, true);
            } else if (dx > 0 && state.session.currentIndex > 0) {
              goToQuestion(state.session.currentIndex - 1, true);
            }
          }
        },
        { passive: true }
      );
    }

    // Scroll-to-top button (passive scroll listener)
    let scrollTicking = false;
    window.addEventListener(
      "scroll",
      () => {
        if (scrollTicking) return;
        scrollTicking = true;
        requestAnimationFrame(() => {
          if (el.btnScrollTop) {
            el.btnScrollTop.classList.toggle("hidden", window.scrollY < 360);
          }
          scrollTicking = false;
        });
      },
      { passive: true }
    );

    if (el.btnScrollTop) {
      el.btnScrollTop.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    el.btnStartQuiz.addEventListener("click", () => {
      const pool = getSelectedPool();
      if (!pool.length) return;
      const label =
        state.selectedTopicIds.size === 1
          ? TOPICS.find((t) => state.selectedTopicIds.has(t.id)).title
          : `${state.selectedTopicIds.size} chủ đề đã chọn`;
      startQuizFromPool(pool, label, false);
    });

    el.btnPracticeWrong.addEventListener("click", () => {
      const pool = [...state.wrongIds]
        .map((id) => QUESTION_MAP.get(id))
        .filter(Boolean);
      if (!pool.length) return;
      startQuizFromPool(pool, `Ôn lại ${pool.length} câu đã làm sai`, true);
    });

    el.btnResumeSaved.addEventListener("click", () => {
      const saved = loadSavedSession();
      if (saved) resumeSavedSession(saved);
    });

    el.btnDiscardSaved.addEventListener("click", async () => {
      const action = await showModal({
        title: "Xóa bài đang làm dở?",
        message: "Tiến độ bài làm đã lưu tạm sẽ bị xóa. Bạn có chắc chắn không?",
        confirmText: "Xóa bài cũ",
        cancelText: "Giữ lại",
        confirmVariant: "danger"
      });
      if (action === "confirm") {
        clearSavedSession();
        renderResumeBanner();
      }
    });

    el.btnClearWrong.addEventListener("click", async () => {
      const action = await showModal({
        title: "Xóa lịch sử câu sai?",
        message: `Toàn bộ ${state.wrongIds.size} câu làm sai đang lưu trên thiết bị này sẽ bị xóa. Bạn có chắc chắn không?`,
        confirmText: "Xóa lịch sử",
        cancelText: "Hủy",
        confirmVariant: "danger"
      });
      if (action === "confirm") {
        state.wrongIds.clear();
        saveWrongIds();
        renderWrongBanner();
      }
    });

    // Quiz screen controls
    el.btnExitQuiz.addEventListener("click", confirmExitToSetup);
    el.brandHome.addEventListener("click", confirmExitToSetup);
    el.brandHome.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        confirmExitToSetup();
      }
    });

    el.btnTogglePalette.addEventListener("click", () => {
      setPaletteOpen(el.questionPalette.classList.contains("hidden"));
    });

    el.btnClosePalette.addEventListener("click", () => {
      setPaletteOpen(false);
    });

    el.btnPrevQuestion.addEventListener("click", () => {
      if (!state.session || state.session.currentIndex <= 0) return;
      goToQuestion(state.session.currentIndex - 1, true);
    });

    el.btnNextQuestion.addEventListener("click", () => {
      if (!state.session || state.session.currentIndex >= state.session.questions.length - 1) return;
      goToQuestion(state.session.currentIndex + 1, true);
    });

    el.btnSubmitQuiz.addEventListener("click", finishQuiz);

    // Result screen controls
    el.btnBackToSetup.addEventListener("click", returnToSetup);

    el.btnRetrySame.addEventListener("click", () => {
      if (!state.session) return;
      startQuizFromPool(state.session.rawPool, state.session.sourceLabel, state.session.isWrongPractice);
    });

    el.btnRetryWrongFromResult.addEventListener("click", () => {
      if (!state.session) return;
      const wrongRaw = state.session.questions
        .filter((q) => q.selectedIndex !== q.correctIndex)
        .map((q) => QUESTION_MAP.get(q.id))
        .filter(Boolean);
      if (!wrongRaw.length) return;
      startQuizFromPool(wrongRaw, `Ôn lại ${wrongRaw.length} câu chưa đúng`, true);
    });

    el.btnLoadMoreReview.addEventListener("click", appendNextReviewChunk);

    document.querySelectorAll(".filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.reviewFilter = btn.dataset.filter;
        document.querySelectorAll(".filter-btn").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        resetAndRenderReviewList();
      });
    });

    // Global keyboard shortcuts & Accessibility
    document.addEventListener("keydown", (e) => {
      if (isModalOpen()) {
        if (e.key === "Escape") {
          e.preventDefault();
          closeModal("cancel");
        }
        return;
      }

      if (el.quizScreen.classList.contains("hidden") || !state.session) return;

      const tag = e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (e.key === "Escape" && !el.questionPalette.classList.contains("hidden")) {
        e.preventDefault();
        setPaletteOpen(false);
        return;
      }

      const key = e.key.toUpperCase();
      const letterIdx = LETTERS.indexOf(key);
      const numIdx = ["1", "2", "3", "4", "5"].indexOf(key);
      const chosenIdx = letterIdx !== -1 ? letterIdx : numIdx;
      const s = state.session;
      const q = s.questions[s.currentIndex];

      if (chosenIdx !== -1 && chosenIdx < q.options.length) {
        e.preventDefault();
        handleSelectOption(chosenIdx);
        return;
      }

      if (e.key === "ArrowRight") {
        if (s.currentIndex < s.questions.length - 1) {
          e.preventDefault();
          goToQuestion(s.currentIndex + 1, true);
        }
        return;
      }

      if (e.key === "ArrowLeft") {
        if (s.currentIndex > 0) {
          e.preventDefault();
          goToQuestion(s.currentIndex - 1, true);
        }
        return;
      }

      // Enter / Space to quickly advance to next question (avoid hijacking focused buttons)
      if ((e.key === "Enter" || e.key === " ") && tag !== "BUTTON") {
        e.preventDefault();
        if (s.currentIndex < s.questions.length - 1) {
          goToQuestion(s.currentIndex + 1, true);
        } else if (s.mode === "practice" && q.selectedIndex !== null) {
          finishQuiz();
        }
      }
    });
  }

  // Init
  async function init() {
    applyTheme(state.theme);
    applyFontSize(state.fontSize);
    el.chkAutoNext.checked = state.autoNext;
    syncAutoNextToggleAvailability();

    const totalQuestions = TOPICS.reduce((sum, t) => sum + t.questions.length, 0);
    el.totalStatsText.textContent = `${TOPICS.length} chủ đề • ${totalQuestions} câu hỏi`;

    renderResumeBanner();
    renderWrongBanner();
    renderTopicGroups();
    updateSelectionSummary();
    initEvents();

    // Kiểm tra bài đang làm dở và hiện popup hỏi tiếp tục
    const saved = loadSavedSession();
    if (saved) {
      const currentNum = saved.currentIndex + 1;
      const total = saved.questions.length;
      const answered = saved.questions.filter((q) => q.selectedIndex !== null).length;
      const modeLabel = saved.mode === "practice" ? "Ôn tập" : "Thi thử";
      const action = await showModal({
        title: "Tiếp tục bài đang làm?",
        message: `Bạn đang làm dở "${saved.sourceLabel}" (${modeLabel}) ở Câu ${currentNum} / ${total} (đã trả lời ${answered} câu). Bạn có muốn làm tiếp không?`,
        confirmText: `Làm tiếp câu ${currentNum}`,
        cancelText: "Để sau",
        extraText: "Xóa bài cũ",
        confirmVariant: "primary",
        extraVariant: "danger"
      });
      if (action === "confirm") {
        resumeSavedSession(saved);
      } else if (action === "extra") {
        clearSavedSession();
        renderResumeBanner();
      }
    }
  }

  init();
})();
