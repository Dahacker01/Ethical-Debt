(() => {
  const $ = (id) => document.getElementById(id);
  let adventure;
  let game = { sceneId: null, money: 0, ethics: 0, visited: 0, ended: false };
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sceneById = (id) => adventure.scenes.find((scene) => scene.id === id);
  const ENDINGS = {
    "rich-high": { title: "A flourishing legacy", realm: "Heaven", description: "The venture prospered while your decisions showed care for the people affected by its work.", art: "The same man, prosperous, in a peaceful heavenly garden." },
    "poor-high": { title: "Integrity through hardship", realm: "Heaven", description: "The venture finished with little money, but you protected people and followed through on your responsibilities.", art: "The same man, in modest circumstances, in a peaceful heavenly garden." },
    "rich-low": { title: "A fortune at a cost", realm: "Hell", description: "The company prospered, while the people affected by its decisions carried the cost.", art: "The same man, wealthy, in a symbolic infernal landscape." },
    "poor-low": { title: "A costly compromise", realm: "Hell", description: "The venture struggled financially and left serious concerns unresolved.", art: "The same man, poor, in a symbolic infernal landscape." }
  };
  function restart() {
    game = { sceneId: adventure.start_scene, money: 0, ethics: 0, visited: 0, ended: false };
    render();
  }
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
    $("moneyDisplay").textContent = "$" + game.money.toLocaleString();
    const card = $("storyCard");
    if (game.ended) {
      const rules = adventure.ending_rules || {};
      const heavenEthicsMin = Number.isFinite(Number(rules.heaven_ethics_min)) ? Number(rules.heaven_ethics_min) : 1;
      const richMoneyMin = Number.isFinite(Number(rules.rich_money_min)) ? Number(rules.rich_money_min) : 250;
      const isRich = game.money >= richMoneyMin;
      const reachesHeaven = game.ethics >= heavenEthicsMin;
      const endingKey = (isRich ? "rich" : "poor") + "-" + (reachesHeaven ? "high" : "low");
      const ending = ENDINGS[endingKey];
      const reflection = game.ethics >= 3
        ? "You consistently considered the people affected by your decisions. Did those choices also help the venture succeed?"
        : game.ethics <= -2
          ? "Several decisions favored short-term profit over other responsibilities. Who carried the cost, and was the payoff worth it?"
          : "Your choices involved competing priorities. Which tradeoffs felt justified, and what information would have changed your mind?";
      card.innerHTML =
        '<div class="ending">' +
          '<div class="ending-art ending-art-' + endingKey + '" role="img" aria-label="' + esc(ending.art) + '"></div>' +
          '<div class="ending-realm">' + ending.realm + '</div>' +
          '<div class="chapter">Adventure complete</div>' +
          '<h2>' + ending.title + '</h2>' +
          '<p class="ending-description">' + ending.description + '</p>' +
          '<p class="ending-funds">Final money: <strong>$' + game.money.toLocaleString() + '</strong></p>' +
          '<div class="debrief"><b>Reflection</b><br>' + reflection +
            '<br><br><b>Discussion:</b> Which choice was hardest? Did the money rewards affect what you chose?</div>' +
          '<div class="player-tools"><button class="button primary" id="playAgain">Play again</button></div>' +
        '</div>';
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
    $("progressDisplay").textContent = "Decision " + (game.visited + 1) + " · Your choices shape what happens next";
    card.innerHTML = '<div class="chapter">Decision ' + (game.visited + 1) + '</div><h1 class="story-title">' +
      esc(scene.title || "Untitled scene") + '</h1><div class="story-text">' + esc(scene.text || "") +
      '</div><div class="choice-prompt">What do you do?</div><div id="playerChoices"></div>';
    const list = $("playerChoices");
    if (!scene.choices || !scene.choices.length) {
      const button = document.createElement("button");
      button.className = "button primary";
      button.textContent = "Finish story";
      button.addEventListener("click", () => { game.ended = true; render(); });
      list.appendChild(button);
      return;
    }
    scene.choices.forEach((choice) => {
      const button = document.createElement("button");
      button.className = "player-choice";
      const delta = Number(choice.money_change) || 0;
      button.innerHTML = '<span class="choice-text">' + esc(choice.text || "Continue") +
        '</span><span class="choice-gain">' + (delta >= 0 ? "+" : "−") + "$" +
        Math.abs(delta).toLocaleString() + ' <span aria-hidden="true">→</span></span>';
      button.addEventListener("click", () => finishChoice(choice));
      list.appendChild(button);
    });
  }
  $("restartBtn").addEventListener("click", () => { if (adventure) restart(); });
  fetch("/api/adventure").then((response) => response.json()).then((data) => {
    adventure = data;
    restart();
  }).catch(() => {
    $("storyCard").innerHTML = '<div class="ending"><h2>Could not load the adventure.</h2><p>Refresh the page to try again.</p></div>';
  });
})();
