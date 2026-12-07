(() => {
  const $ = (id) => document.getElementById(id);
  let adventure = null;
  let selectedId = null;
  let saveTimer;
  let pendingImport = null;
  let dragState = null;
  let suppressSceneClick = false;
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sceneById = (id) => adventure.scenes.find((scene) => scene.id === id);

  function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
  }
  function setSaveStatus(text, saving = false) {
    $("saveStatus").textContent = text;
    $("saveStatus").classList.toggle("saving", saving);
  }
  async function saveSoon() {
    setSaveStatus("Unsaved changes", true);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        const response = await fetch("/admin/api/adventure", {
          method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(adventure)
        });
        const result = await response.json();
        if (!response.ok) throw new Error((result.errors || ["Could not save the adventure."]).join(" "));
        setSaveStatus("Saved");
      } catch (error) {
        setSaveStatus("Save failed", true);
        toast(error.message || "Could not save the adventure.");
      }
    }, 350);
  }
  function updateMeta() {
    $("adventureTitleDisplay").textContent = adventure.title || "Untitled adventure";
    $("sceneCount").textContent = `${adventure.scenes.length} ${adventure.scenes.length === 1 ? "scene" : "scenes"}`;
    const start = sceneById(adventure.start_scene);
    $("startSceneLabel").textContent = `Start: ${start ? start.title : "Not set"}`;
  }
  function fitCanvas() {
    const inner = $("mapInner");
    const svg = $("edges");
    let width = 1100;
    let height = 620;
    adventure.scenes.forEach((scene) => {
      const node = [...document.querySelectorAll(".scene-node")].find((item) => item.dataset.id === scene.id);
      width = Math.max(width, (Number(scene.x) || 0) + (node?.offsetWidth || 230) + 100);
      height = Math.max(height, (Number(scene.y) || 0) + (node?.offsetHeight || 155) + 80);
    });
    inner.style.width = `${width}px`;
    inner.style.height = `${height}px`;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  }
  function findOpenPosition() {
    const scenes = adventure.scenes;
    const columnStep = 280;
    const rowStep = 185;
    const maxX = Math.max(850, ...scenes.map((scene) => Number(scene.x) || 0));
    const columns = Math.max(4, Math.ceil((maxX + 280) / columnStep));
    for (let row = 0; row < 100; row++) {
      for (let column = 0; column < columns; column++) {
        const x = 45 + column * columnStep;
        const y = 40 + row * rowStep;
        const overlaps = scenes.some((scene) => {
          const sx = Number(scene.x) || 0;
          const sy = Number(scene.y) || 0;
          return x < sx + 246 && x + 246 > sx && y < sy + 172 && y + 172 > sy;
        });
        if (!overlaps) return { x, y };
      }
    }
    return { x: 45, y: 40 + scenes.length * rowStep };
  }
  function nodeOverlapsAnother(node) {
    const rect = node.getBoundingClientRect();
    const gap = 8;
    return [...document.querySelectorAll(".scene-node")].some((other) => {
      if (other === node) return false;
      const otherRect = other.getBoundingClientRect();
      return rect.left < otherRect.right + gap && rect.right + gap > otherRect.left &&
        rect.top < otherRect.bottom + gap && rect.bottom + gap > otherRect.top;
    });
  }
  function attachDrag(node, scene) {
    node.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      selectedId = scene.id;
      document.querySelectorAll(".scene-node").forEach((item) => {
        item.classList.toggle("selected", item === node);
      });
      renderInspector();
      dragState = {
        node, scene, pointerId: event.pointerId,
        startX: event.clientX, startY: event.clientY,
        startScrollLeft: $("mapBoard").scrollLeft,
        startScrollTop: $("mapBoard").scrollTop,
        originX: Number(scene.x) || 0,
        originY: Number(scene.y) || 0,
        moved: false,
      };
      node.classList.add("dragging");
      node.setPointerCapture(event.pointerId);
    });
    node.addEventListener("pointermove", (event) => {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      const dx = event.clientX - dragState.startX;
      const dy = event.clientY - dragState.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragState.moved = true;
      if (!dragState.moved) return;
      const board = $("mapBoard");
      scene.x = Math.max(0, dragState.originX + dx + board.scrollLeft - dragState.startScrollLeft);
      scene.y = Math.max(0, dragState.originY + dy + board.scrollTop - dragState.startScrollTop);
      node.style.left = `${scene.x}px`;
      node.style.top = `${scene.y}px`;
      fitCanvas();
      drawEdges();
    });
    node.addEventListener("pointerup", (event) => {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      const state = dragState;
      dragState = null;
      node.classList.remove("dragging");
      if (!state.moved) return;
      suppressSceneClick = true;
      setTimeout(() => { suppressSceneClick = false; }, 0);
      if (nodeOverlapsAnother(node)) {
        scene.x = state.originX;
        scene.y = state.originY;
        node.style.left = `${scene.x}px`;
        node.style.top = `${scene.y}px`;
        toast("Scenes can’t overlap. Drop this scene in open space.");
      } else {
        saveSoon();
      }
      fitCanvas();
      drawEdges();
    });
    node.addEventListener("pointercancel", () => {
      if (!dragState || dragState.node !== node) return;
      scene.x = dragState.originX;
      scene.y = dragState.originY;
      dragState = null;
      node.classList.remove("dragging");
      node.style.left = `${scene.x}px`;
      node.style.top = `${scene.y}px`;
      fitCanvas();
      drawEdges();
    });
  }
  function renderMap() {
    updateMeta();
    const nodes = $("nodes");
    nodes.innerHTML = "";
    adventure.scenes.forEach((scene) => {
      const node = document.createElement("article");
      node.className = `scene-node${scene.id === selectedId ? " selected" : ""}`;
      node.dataset.id = scene.id;
      node.style.left = `${scene.x ?? 60}px`;
      node.style.top = `${scene.y ?? 70}px`;
      if (scene.id === selectedId) node.style.zIndex = "5";
      const isStart = scene.id === adventure.start_scene;
      node.innerHTML = `<div class="node-top"><div class="node-type"><span class="mini-dot"></span>${isStart ? "Start scene" : "Story scene"}</div>${isStart ? '<span class="start-badge">START</span>' : '<span class="node-kebab">···</span>'}</div><div class="node-body"><h3 class="node-title">${esc(scene.title || "Untitled scene")}</h3><div class="node-copy">${esc(scene.text || "Add the scene text…")}</div><div class="node-choices">${(scene.choices || []).slice(0, 2).map((choice) => `<span class="choice-chip">${esc(choice.text || "New choice")}</span>`).join("")}${(scene.choices || []).length > 2 ? `<span class="choice-chip">+${scene.choices.length - 2} more</span>` : ""}</div></div>`;
      attachDrag(node, scene);
      node.addEventListener("click", () => {
        if (suppressSceneClick) return;
        selectedId = scene.id;
        renderMap();
        renderInspector();
      });
      nodes.appendChild(node);
    });
    const picker = $("scenePicker");
    picker.innerHTML = `<option value="">Jump to scene…</option>${adventure.scenes.map((scene) => `<option value="${esc(scene.id)}">${esc(scene.title || scene.id)}</option>`).join("")}`;
    picker.value = selectedId || "";
    fitCanvas();
    requestAnimationFrame(drawEdges);
  }
  function drawEdges() {
    const svg = $("edges");
    svg.innerHTML = '<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#a8b9ac"></path></marker></defs>';
    adventure.scenes.forEach((source) => (source.choices || []).forEach((choice, index) => {
      const target = sceneById(choice.next_scene);
      if (!target) return;
      const sx = (source.x ?? 60) + 230;
      const sy = (source.y ?? 70) + (index === 0 ? 49 : 93);
      const tx = target.x ?? 60;
      const ty = (target.y ?? 70) + 66;
      const curve = Math.max(45, Math.min(125, (tx - sx) * .48));
      const d = `M ${sx} ${sy} C ${sx + curve} ${sy}, ${tx - curve} ${ty}, ${tx - 6} ${ty}`;
      svg.insertAdjacentHTML("beforeend", `<path class="edge" marker-end="url(#arrow)" d="${d}"></path>`);
    }));
  }
  function scrollToScene(sceneId) {
    const node = [...document.querySelectorAll(".scene-node")].find((item) => item.dataset.id === sceneId);
    node?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function nextOptions(value) {
    return `<option value="">End story</option>${adventure.scenes.map((scene) => `<option value="${esc(scene.id)}"${scene.id === value ? " selected" : ""}>${esc(scene.title || scene.id)}</option>`).join("")}`;
  }
  function renderInspector() {
    const scene = selectedId ? sceneById(selectedId) : null;
    const body = $("inspectorBody"), foot = $("inspectorFoot");
    if (!scene) {
      body.innerHTML = '<div class="empty-inspector"><div><div class="empty-icon">⌖</div>Select a scene on the map to edit its text, choices, and outcomes.</div></div>';
      foot.innerHTML = "";
      return;
    }
    body.innerHTML = `<div class="field"><label for="sceneTitle">Scene title</label><input id="sceneTitle" maxlength="80" value="${esc(scene.title)}"></div><div class="field"><label for="sceneText">Story text</label><textarea id="sceneText" placeholder="Describe what is happening…">${esc(scene.text)}</textarea></div><div class="section-row"><strong>Choices & consequences</strong><button class="button icon" id="addChoiceBtn" title="Add choice">＋</button></div><div id="choiceList"></div>`;
    const list = $("choiceList");
    (scene.choices || []).forEach((choice, index) => {
      const card = document.createElement("div");
      card.className = "choice-card";
      card.innerHTML = `<div class="choice-card-head"><span>Choice ${index + 1}</span><button class="remove-choice" data-index="${index}" title="Remove choice">×</button></div><div class="field"><label class="choice-label">What the player chooses</label><input class="choice-text-input" data-index="${index}" value="${esc(choice.text)}"></div><div class="two-col"><div class="field score-field"><label class="choice-label">Money change</label><span class="score-prefix">$</span><input type="number" class="money-input" data-index="${index}" value="${Number(choice.money_change) || 0}"></div><div class="field score-field ethics-field"><label class="choice-label">Hidden ethics</label><span class="score-prefix ethics-prefix">±</span><input type="number" class="ethics-input" data-index="${index}" value="${Number(choice.ethics_change) || 0}"></div></div><div class="field"><label class="choice-label">Continue to</label><select class="next-input" data-index="${index}">${nextOptions(choice.next_scene)}</select></div>`;
      list.appendChild(card);
    });
    $("sceneTitle").addEventListener("input", (event) => { scene.title = event.target.value; renderMap(); updateMeta(); saveSoon(); });
    $("sceneText").addEventListener("input", (event) => { scene.text = event.target.value; renderMap(); saveSoon(); });
    document.querySelectorAll(".choice-text-input").forEach((element) => element.addEventListener("input", (event) => { scene.choices[Number(event.target.dataset.index)].text = event.target.value; renderMap(); saveSoon(); }));
    document.querySelectorAll(".money-input").forEach((element) => element.addEventListener("input", (event) => { scene.choices[Number(event.target.dataset.index)].money_change = Number(event.target.value) || 0; saveSoon(); }));
    document.querySelectorAll(".ethics-input").forEach((element) => element.addEventListener("input", (event) => { scene.choices[Number(event.target.dataset.index)].ethics_change = Number(event.target.value) || 0; saveSoon(); }));
    document.querySelectorAll(".next-input").forEach((element) => element.addEventListener("change", (event) => { scene.choices[Number(event.target.dataset.index)].next_scene = event.target.value || null; renderMap(); saveSoon(); }));
    document.querySelectorAll(".remove-choice").forEach((element) => element.addEventListener("click", (event) => { scene.choices.splice(Number(event.currentTarget.dataset.index), 1); renderInspector(); renderMap(); saveSoon(); }));
    $("addChoiceBtn").addEventListener("click", () => { scene.choices.push({ text: "New choice", money_change: 0, ethics_change: 0, next_scene: null }); renderInspector(); renderMap(); saveSoon(); });
    foot.innerHTML = `<button class="button subtle" id="setStartBtn">${scene.id === adventure.start_scene ? "✓ Starting scene" : "Set as start"}</button><button class="button danger" id="deleteSceneBtn">Delete scene</button>`;
    $("setStartBtn").addEventListener("click", () => { adventure.start_scene = scene.id; renderMap(); renderInspector(); saveSoon(); toast("Starting scene updated"); });
    $("deleteSceneBtn").addEventListener("click", () => {
      if (adventure.scenes.length <= 1) return toast("Keep at least one scene in the adventure.");
      adventure.scenes = adventure.scenes.filter((item) => item.id !== scene.id);
      adventure.scenes.forEach((item) => item.choices.forEach((choice) => { if (choice.next_scene === scene.id) choice.next_scene = null; }));
      if (adventure.start_scene === scene.id) adventure.start_scene = adventure.scenes[0].id;
      selectedId = adventure.scenes[0].id; renderMap(); renderInspector(); saveSoon(); toast("Scene deleted");
    });
  }
  function renderSettings() {
    const rules = adventure.ending_rules;
    const ethicsInput = $("heavenEthicsMin");
    const moneyInput = $("richMoneyMin");
    ethicsInput.value = rules.heaven_ethics_min;
    moneyInput.value = rules.rich_money_min;
    const updateRule = (input, key) => {
      const raw = input.value.trim();
      if (!raw) return;
      const value = Number(raw);
      if (!Number.isFinite(value)) return;
      adventure.ending_rules[key] = value;
      saveSoon();
    };
    ethicsInput.addEventListener("input", () => updateRule(ethicsInput, "heaven_ethics_min"));
    moneyInput.addEventListener("input", () => updateRule(moneyInput, "rich_money_min"));
    [ethicsInput, moneyInput].forEach((input) => input.addEventListener("blur", () => {
      const key = input.id === "heavenEthicsMin" ? "heaven_ethics_min" : "rich_money_min";
      if (!input.value.trim() || !Number.isFinite(Number(input.value))) input.value = adventure.ending_rules[key];
    }));
  }

  function addScene() {
    let number = 1, id;
    do { id = `scene_${number++}`; } while (sceneById(id));
    const position = findOpenPosition();
    adventure.scenes.push({ id, title: "New scene", text: "Write what happens in this scene.", ...position, choices: [{ text: "Continue", money_change: 0, ethics_change: 0, next_scene: null }] });
    selectedId = id; renderMap(); renderInspector(); scrollToScene(id); saveSoon();
  }
  function validate(data) {
    const errors = [];
    if (!data || typeof data !== "object") return ["The file must contain a JSON object."];
    if (typeof data.title !== "string" || !data.title.trim()) errors.push("Add an adventure title.");
    if (!Array.isArray(data.scenes) || !data.scenes.length) return errors.concat("Add at least one scene.");
    const ids = new Set();
    data.scenes.forEach((scene, index) => {
      if (!scene || typeof scene !== "object") { errors.push(`Scene ${index + 1} must be an object.`); return; }
      if (!scene.id) errors.push(`Scene ${index + 1} needs an id.`);
      else if (ids.has(scene.id)) errors.push(`Scene id "${scene.id}" is duplicated.`);
      else ids.add(scene.id);
      if (!Array.isArray(scene.choices)) errors.push(`Scene "${scene.id || index + 1}" needs a choices array.`);
    });
    if (data.start_scene && !ids.has(data.start_scene)) errors.push(`Starting scene "${data.start_scene}" was not found.`);
    data.scenes.forEach((scene) => (scene.choices || []).forEach((choice, index) => { if (choice.next_scene && !ids.has(choice.next_scene)) errors.push(`Choice ${index + 1} in "${scene.id}" links to missing scene "${choice.next_scene}".`); }));
    return errors;
  }
  function normalize(data) {
    const scenes = data.scenes.map((scene, index) => ({
      id: String(scene.id), title: String(scene.title || "Untitled scene"), text: String(scene.text || ""),
      x: Number.isFinite(Number(scene.x)) ? Number(scene.x) : 60 + (index % 3) * 300,
      y: Number.isFinite(Number(scene.y)) ? Number(scene.y) : 70 + Math.floor(index / 3) * 215,
      choices: (scene.choices || []).map((choice) => ({ text: String(choice.text || "Continue"), money_change: Number(choice.money_change) || 0, ethics_change: Number(choice.ethics_change) || 0, next_scene: choice.next_scene || null }))
    }));
    const rules = data.ending_rules || {};
    return {
      title: data.title.trim(),
      start_scene: data.start_scene || scenes[0].id,
      ending_rules: {
        heaven_ethics_min: Number.isFinite(Number(rules.heaven_ethics_min)) ? Number(rules.heaven_ethics_min) : 1,
        rich_money_min: Number.isFinite(Number(rules.rich_money_min)) ? Number(rules.rich_money_min) : 250,
      },
      scenes
    };
  }
  $("addSceneBtn").addEventListener("click", addScene);
  $("closeInspector").addEventListener("click", () => { selectedId = null; renderMap(); renderInspector(); });
  $("scenePicker").addEventListener("change", (event) => {
    selectedId = event.target.value || null;
    renderMap();
    renderInspector();
    if (selectedId) scrollToScene(selectedId);
  });
  $("mapBoard").addEventListener("scroll", drawEdges);
  $("importBtn").addEventListener("click", () => $("fileInput").click());
  $("fileInput").addEventListener("change", async (event) => {
    const file = event.target.files[0]; event.target.value = ""; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const errors = validate(data);
      if (errors.length) return toast(errors.slice(0, 2).join(" "));
      pendingImport = normalize(data);
      $("modalText").textContent = `“${pendingImport.title}” contains ${pendingImport.scenes.length} scenes. They will be added to the current map. Connect them to the existing story using a choice’s “Continue to” menu.`;
      $("modalBackdrop").classList.add("open");
    } catch { toast("That file could not be read as JSON."); }
  });
  $("cancelImport").addEventListener("click", () => { pendingImport = null; $("modalBackdrop").classList.remove("open"); });
  $("confirmImport").addEventListener("click", () => {
    if (!pendingImport) return;
    const imported = pendingImport;
    const usedIds = new Set(adventure.scenes.map((scene) => scene.id));
    const idMap = new Map();
    imported.scenes.forEach((scene) => {
      const baseId = scene.id;
      let newId = baseId;
      let suffix = 2;
      while (usedIds.has(newId)) newId = `${baseId}_import${suffix++}`;
      usedIds.add(newId);
      idMap.set(baseId, newId);
    });
    const currentRightEdge = Math.max(0, ...adventure.scenes.map((scene) => (Number(scene.x) || 0) + 230));
    const importLeftEdge = Math.min(0, ...imported.scenes.map((scene) => Number(scene.x) || 0));
    const xOffset = currentRightEdge + 80 - importLeftEdge;
    const addedScenes = imported.scenes.map((scene) => ({
      ...scene,
      id: idMap.get(scene.id),
      x: (Number(scene.x) || 0) + xOffset,
      choices: scene.choices.map((choice) => ({
        ...choice,
        next_scene: choice.next_scene ? idMap.get(choice.next_scene) : null,
      })),
    }));
    adventure.scenes.push(...addedScenes);
    selectedId = idMap.get(imported.start_scene) || addedScenes[0].id;
    pendingImport = null;
    $("modalBackdrop").classList.remove("open"); renderMap(); renderInspector(); scrollToScene(selectedId);
    saveSoon(); toast("Imported scenes added to the map");
  });
  $("exportBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(adventure, null, 2)], { type: "application/json" });
    const link = document.createElement("a"); link.href = URL.createObjectURL(blob);
    link.download = `${(adventure.title || "adventure").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
    link.click(); URL.revokeObjectURL(link.href);
  });
  fetch("/api/adventure").then((response) => response.json()).then((data) => {
    adventure = normalize(data); selectedId = adventure.start_scene; setSaveStatus("Saved"); renderSettings(); renderMap(); renderInspector();
  }).catch(() => { toast("Could not load the adventure. Refresh the page to try again."); setSaveStatus("Load failed", true); });
})();

