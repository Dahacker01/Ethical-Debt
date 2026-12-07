# Ethical Debt

A first version of a text-based choose-your-own-adventure app for an ethics class. It has a map-first admin editor and a separate player page.

## Run it

1. Install Python 3.10 or later.
2. From this folder, install the dependency:

   ```bash
   python -m pip install -r requirements.txt
   ```

3. Start the app:

   ```bash
   python app.py
   ```

4. Open the admin editor at `http://127.0.0.1:5000/admin`.
5. Open the player experience at `http://127.0.0.1:5000/play`.

For production deployment with Docker Compose, see [DEPLOYMENT.md](DEPLOYMENT.md).

The player page intentionally has no link to the admin editor. To host it for other players on a local network, change the `host` value in `app.py` from `127.0.0.1` to `0.0.0.0` and run it on a trusted network.

## Admin editor

- Add and delete scenes, drag scenes to arrange the map, edit story text, and add or remove choices. Scene drops that overlap another scene are rejected, and the scene picker can select a scene hidden beneath an older overlapping scene.
- Set the starting scene for the adventure.
- Set money changes, hidden ethics changes, and each choice's destination.
- Import a JSON adventure to add its scenes to the current map, or export the current adventure as JSON. Imported scenes are placed to the right of the existing map; connect them to the story using a choice's destination menu.
- Changes save to `data/adventure.json` while the server is running.

## Adventure JSON format

Each scene needs a unique `id`, `title`, `text`, and `choices` array. Each choice has `text`, `money_change`, `ethics_change`, and `next_scene`. Use `null` for `next_scene` to end the adventure. Set `start_scene` to the id of the first scene. The admin page can export a complete example file.

## Notes

This is an initial classroom prototype. Admin authentication is intentionally not included, as requested. Anyone who can reach `/admin` can edit the adventure, so host it only where that is acceptable.
