from __future__ import annotations

import json
import math
import os
import tempfile
from pathlib import Path

from flask import Flask, jsonify, render_template, request


BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
ADVENTURE_PATH = DATA_DIR / "adventure.json"

app = Flask(__name__)

DEFAULT_ADVENTURE = {
    "title": "The New Venture",
    "start_scene": "opportunity",
    "ending_rules": {"heaven_ethics_min": 1, "rich_money_min": 250},
    "scenes": [
        {
            "id": "opportunity",
            "title": "A New Opportunity",
            "text": "Your small company has landed its first major client. The contract could make the business profitable, but the client wants a quick decision on where to source materials.",
            "x": 55,
            "y": 208,
            "choices": [
                {"text": "Choose the lowest-cost supplier", "money_change": 240, "ethics_change": -2, "next_scene": "supplier"},
                {"text": "Choose a verified supplier", "money_change": 90, "ethics_change": 2, "next_scene": "verified"},
            ],
        },
        {
            "id": "supplier",
            "title": "Questions About the Supplier",
            "text": "A worker at the supplier's factory contacts you with concerns about unsafe conditions. Your client has not asked where the materials came from.",
            "x": 365,
            "y": 70,
            "choices": [
                {"text": "Ignore the message and keep the contract", "money_change": 160, "ethics_change": -2, "next_scene": "closing"},
                {"text": "Pause orders and investigate", "money_change": -35, "ethics_change": 2, "next_scene": "verified"},
            ],
        },
        {
            "id": "verified",
            "title": "A More Responsible Route",
            "text": "The verified supplier costs more and needs extra time. You can explain the delay, change the order, or take the short-term loss and walk away.",
            "x": 365,
            "y": 345,
            "choices": [
                {"text": "Explain the delay and keep working", "money_change": 80, "ethics_change": 2, "next_scene": "closing"},
                {"text": "Walk away from the contract", "money_change": -70, "ethics_change": 1, "next_scene": "closing"},
            ],
        },
        {
            "id": "closing",
            "title": "The Quarter’s End",
            "text": "The quarter is over. Your decisions have shaped the company’s finances, its relationships, and the way it treats the people affected by its work.",
            "x": 735,
            "y": 210,
            "choices": [
                {"text": "See how the venture turned out", "money_change": 0, "ethics_change": 0, "next_scene": None}
            ],
        },
    ],
}


def ensure_adventure_file() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not ADVENTURE_PATH.exists():
        ADVENTURE_PATH.write_text(json.dumps(DEFAULT_ADVENTURE, indent=2), encoding="utf-8")


def validate_adventure(data: object) -> list[str]:
    errors: list[str] = []
    if not isinstance(data, dict):
        return ["The adventure must be a JSON object."]
    if not isinstance(data.get("title"), str) or not data["title"].strip():
        errors.append("Add an adventure title.")
    scenes = data.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        return errors + ["Add at least one scene."]

    ids: set[str] = set()
    for index, scene in enumerate(scenes, start=1):
        if not isinstance(scene, dict):
            errors.append(f"Scene {index} must be an object.")
            continue
        scene_id = scene.get("id")
        if not isinstance(scene_id, str) or not scene_id.strip():
            errors.append(f"Scene {index} needs an id.")
        elif scene_id in ids:
            errors.append(f'Scene id "{scene_id}" is used more than once.')
        else:
            ids.add(scene_id)
        if not isinstance(scene.get("choices"), list):
            errors.append(f'Scene "{scene_id or index}" needs a choices array.')

    rules = data.get("ending_rules")
    if rules is not None:
        if not isinstance(rules, dict):
            errors.append("Ending rules must be an object.")
        else:
            for key in ("heaven_ethics_min", "rich_money_min"):
                value = rules.get(key)
                if key in rules and (isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value)):
                    errors.append(f'Ending rule "{key}" must be a finite number.')

    start_scene = data.get("start_scene")
    if start_scene and start_scene not in ids:
        errors.append(f'Starting scene "{start_scene}" was not found.')
    for scene in scenes:
        if not isinstance(scene, dict) or not isinstance(scene.get("choices"), list):
            continue
        for choice_index, choice in enumerate(scene["choices"], start=1):
            if not isinstance(choice, dict):
                errors.append(f'Choice {choice_index} in "{scene.get("id", "?")}" must be an object.')
                continue
            target = choice.get("next_scene")
            if target and target not in ids:
                errors.append(f'Choice {choice_index} in "{scene.get("id", "?")}" links to missing scene "{target}".')
    return errors


def read_adventure() -> dict:
    ensure_adventure_file()
    try:
        data = json.loads(ADVENTURE_PATH.read_text(encoding="utf-8"))
        if not validate_adventure(data):
            return data
    except (OSError, json.JSONDecodeError):
        pass
    return DEFAULT_ADVENTURE


def save_adventure(data: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    fd, temporary_path = tempfile.mkstemp(prefix="adventure-", suffix=".json", dir=DATA_DIR)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(data, handle, indent=2, ensure_ascii=False)
            handle.write("\n")
        os.replace(temporary_path, ADVENTURE_PATH)
    finally:
        if os.path.exists(temporary_path):
            os.unlink(temporary_path)


@app.get("/")
def home():
    return render_template("player.html")


@app.get("/play")
def play():
    return render_template("player.html")


@app.get("/admin")
def admin():
    return render_template("admin.html")


@app.get("/api/adventure")
def get_adventure():
    return jsonify(read_adventure())


@app.put("/admin/api/adventure")
def put_adventure():
    data = request.get_json(silent=True)
    errors = validate_adventure(data)
    if errors:
        return jsonify({"errors": errors}), 400
    if not data.get("start_scene"):
        data["start_scene"] = data["scenes"][0]["id"]
    rules = data.get("ending_rules") if isinstance(data.get("ending_rules"), dict) else {}
    data["ending_rules"] = {
        "heaven_ethics_min": rules.get("heaven_ethics_min", 1),
        "rich_money_min": rules.get("rich_money_min", 250),
    }
    save_adventure(data)
    return jsonify({"ok": True, "title": data["title"], "scene_count": len(data["scenes"])})


if __name__ == "__main__":
    ensure_adventure_file()
    app.run(host="127.0.0.1", port=5000, debug=False)

