(() => {
  const $ = (id) => document.getElementById(id);
  let adventure;
  let game = { sceneId: null, money: 0, ethics: 0, visited: 0, ended: false };
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sceneById = (id) => adventure.scenes.find((scene) => scene.id === id);
  function restart() { game = { sceneId: adventure.start_scene, money: 0, ethics: 0, visited: 0, ended: false }; render(); }
  function finishChoice(choice) {
    game.money += Number(choice.money_change) || 0;
    game.ethics += Number(choice.ethics_change) || 0;
    game.visited += 1;
    if (choice.next_scene && sceneById(choice.next_scene)) game.sceneId = choice.next_scene;
    else game.ended = true;
    render();
  }
  function render() {
    $("gameTitle").textContent = "ETHICAL DEBT";
    $("moneyDisplay").textContent = `$${game.money.toLocaleString()}`;
    const card = $("storyCard");
    if (game.ended) {
      const score = game.ethics;
      const reflection = score >= 3
        ? "You consistently considered the people affected by your decisions. Did those choices also help the venture succeed?"
        : score <= -2
          ? "Several decisions favored short-term profit over other responsibilities. Who carried the cost, and was the payoff worth it?"
          : "Your choices involved competing priorities. Which tradeoffs felt justified, and what information would have changed your mind?";
      card.innerHTML = `<div class="ending"><div class="ending-medal">✦</div><div class="chapter">Adventure complete</div><h2>${game.money >= 350 ? "A profitable venture" : "A difficult quarter"}</h2><p>You finished with</p><div class="final-money">$${game.money.toLocaleString()}</div><div class="reveal">Hidden ethics score: ${score > 0 ? "+" : ""}${score}</div><div class="debrief"><b>Reflection</b><br>${reflection}<br><br><b>Discussion:</b> Which choice was hardest? Did the money rewards affect what you chose?</div><div class="player-tools"><button class="button primary" id="playAgain">Play again</button></div></div>`;
      $("playAgain").addEventListener("click", restart);
      $("progressDisplay").textContent = "A story about decisions and consequences";
      return;
    }
    const scene = sceneById(game.sceneId);
    if (!scene) {
      card.innerHTML = '<div class="ending"><div class="chapter">Adventure unavailable</div><h2>This story path is incomplete.</h2><p>Please let the instructor know that the selected path needs a destination.</p><div class="player-tools"><button class="button primary" id="playAgain">Restart story</button></div></div>';
      $("playAgain").addEventListener("click", restart);
      return;
    }
    $("progressDisplay").textContent = `Decision ${game.visited + 1} · Your choices shape what happens next`;
    card.innerHTML = `<div class="chapter">Decision ${game.visited + 1}</div><h1 class="story-title">${esc(scene.title || "Untitled scene")}</h1><div class="story-text">${esc(scene.text || "")}</div><div class="choice-prompt">What do you do?</div><div id="playerChoices"></div>`;
    const list = $("playerChoices");
    if (!scene.choices || !scene.choices.length) {
      const button = document.createElement("button"); button.className = "button primary"; button.textContent = "Finish story";
      button.addEventListener("click", () => { game.ended = true; render(); }); list.appendChild(button); return;
    }
    scene.choices.forEach((choice) => {
      const button = document.createElement("button"); button.className = "player-choice";
      const delta = Number(choice.money_change) || 0;
      button.innerHTML = `<span class="choice-text">${esc(choice.text || "Continue")}</span><span class="choice-gain">${delta >= 0 ? "+" : "−"}$${Math.abs(delta).toLocaleString()} <span aria-hidden="true">→</span></span>`;
      button.addEventListener("click", () => finishChoice(choice)); list.appendChild(button);
    });
  }
  $("restartBtn").addEventListener("click", () => { if (adventure) restart(); });
  fetch("/api/adventure").then((response) => response.json()).then((data) => { adventure = data; restart(); }).catch(() => { $("storyCard").innerHTML = '<div class="ending"><h2>Could not load the adventure.</h2><p>Refresh the page to try again.</p></div>'; });
})();
