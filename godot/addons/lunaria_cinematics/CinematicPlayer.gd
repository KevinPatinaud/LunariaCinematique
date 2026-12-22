class_name LunariaCinematicPlayer
extends Control
## Small Godot 4.x reader for Lunaria cinematic.schemaVersion in [1, 2, 3].
## Add this Control above gameplay (typically under a CanvasLayer).
## Connect finished/failed/stopped to YOUR game's state machine.
## V1.4.2 accepts role=enemy. Actors remain cinematic images, not gameplay AI.

signal started(cinematic_id: String)
signal skipped(cinematic_id: String)
signal paused_changed(value: bool)
signal finished(cinematic_id: String)
signal stopped(cinematic_id: String)
signal failed(message: String)
signal shot_started(shot_id: String)

@export_dir var library_root: String = "res://LunariaArtLibrary"
@export var dialogue_font: Font
@export var pause_gameplay: bool = false
@export var allow_external_library: bool = false
@export var input_enabled: bool = true
@export var reduced_motion: bool = false
@export var show_advance_hint: bool = false
@export_range(0.5, 4.0) var playback_speed: float = 1.0
@export_range(0.0, 1.0) var volume: float = 1.0
var _manual_mode: bool = false
var auto_advance: bool:
	get:
		return not _manual_mode
	set(value):
		_manual_mode = not value
var manual_advance_only: bool:
	get:
		return _manual_mode
	set(value):
		_manual_mode = value
var hide_bubbles: bool = false
var last_error: String = ""
const SharedPresentation = preload("CinematicPresentation.gd")
var _shared = SharedPresentation.new()
@export_range(0.0,1.0) var sound_volume: float = 1.0
const Assets = preload("CinematicAssets.gd")
const Gif = preload("CinematicGif.gd")
var _assets = Assets.new()
var _visual_actors: Dictionary = {}

const LOGICAL: Vector2 = Vector2(1600, 900)
const Validator = preload("CinematicValidator.gd")
const Layout = preload("CinematicLayout.gd")
const ThoughtPaper = preload("ThoughtPaper.png")
const Motion = preload("CinematicMotion.gd")
const TextAnimation = preload("CinematicText.gd")
const BubbleEntry = preload("CinematicBubbleEntry.gd")
const EPS: float = 0.000000001
const FRAME_SPECS: Dictionary = {
	"simple": {"x":58.0,"y":170.0,"width":1420.0,"height":600.0,"left":190.0,"right":190.0,"top":120.0,"bottom":180.0,"bottomX":320.0,"bottomWidth":260.0,"scale":0.35},
	"ornate": {"x":36.0,"y":131.0,"width":1482.0,"height":605.0,"left":235.0,"right":245.0,"top":155.0,"bottom":155.0,"bottomX":340.0,"bottomWidth":260.0,"scale":0.35},
	"thought": {"x":18.0,"y":85.0,"width":2135.0,"height":566.0,"left":340.0,"right":315.0,"top":100.0,"bottom":390.0,"bottomX":358.0,"bottomWidth":1480.0,"scale":0.235}
}
var _document: Dictionary = {}
var _schema: Dictionary = {}
var _shot_index: int = 0
var _elapsed: float = 0.0
var _exit_elapsed: float = -1.0
var _exit_duration: float = 0.0
var _crossfade_duration: float = 0.0
var _suppress_entry_fade: bool = false
var _crossfade_group: CanvasGroup
var _crossfade_frame: Node2D
var _dialogue_index: int = 0
var _dialogue_elapsed: float = 0.0
var _text_completed_at: float = -1.0
var _playing: bool = false
var _paused: bool = false
var _previous_tree_pause: bool = false
var _owns_pause: bool = false
var _textures: Dictionary = {}
var _gif_backgrounds: Dictionary[String, Gif] = {}
# Draw commands are deferred: these Resources must survive the _draw call.
var _style_boxes: Dictionary = {}
const FilmAudio = preload("CinematicAudio.gd")
var _film_audio = FilmAudio.new()
# Only the campaign owner consumes this short-lived musical handoff.
var segment_music: Dictionary = {}
var _audio_clock: float = 0.0
var _last_tick_usec: int = 0

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	mouse_filter = Control.MOUSE_FILTER_STOP
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	clip_contents = true
	_crossfade_group = CanvasGroup.new()
	_crossfade_frame = Node2D.new()
	_crossfade_group.add_child(_crossfade_frame)
	_crossfade_group.hide()
	add_child(_crossfade_group)
	_crossfade_frame.draw.connect(_draw_crossfade_frame)
	resized.connect(_crossfade_frame.queue_redraw)
	var schema_path: String = get_script().resource_path.get_base_dir().path_join("cinematic.schema.json")
	if FileAccess.file_exists(schema_path):
		var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(schema_path))
		if parsed is Dictionary:
			_schema = parsed
	hide()
	set_process(false)

func play_file(json_path: String, start_shot: int = 0, segment: Dictionary = {}) -> bool:
	var file: FileAccess = FileAccess.open(json_path, FileAccess.READ)
	if file == null:
		return _failure("Impossible d’ouvrir la cinématique : " + json_path)
	if file.get_length() > 5 * 1024 * 1024:
		file.close()
		return _failure("Cinématique trop volumineuse (5 Mio maximum).")
	var parser: JSON = JSON.new()
	var text: String = file.get_as_text().trim_prefix("\ufeff")
	if parser.parse(text) != OK:
		file.close()
		return _failure("JSON invalide, ligne %d : %s" % [parser.get_error_line(), parser.get_error_message()])
	file.close()
	return play_data(parser.data, start_shot, segment)

func play_data(value: Variant, start_shot: int = 0, segment: Dictionary = {}) -> bool:
	if not is_node_ready():
		return _failure("Add CinematicPlayer to the scene before calling play_data().")
	if _schema.is_empty():
		return _failure("cinematic.schema.json is missing. Include *.json in Godot export filters.")
	var errors: Array[String] = Validator.validate(value, _schema)
	if not errors.is_empty():
		return _failure("Cinématique invalide :\n" + "\n".join(errors))
	if start_shot < 0 or start_shot >= value["shots"].size():
		return _failure("Le plan de départ n'existe pas.")
	if not _assets.configure(library_root, allow_external_library):
		return _failure(_assets.error)
	last_error = ""
	_visual_actors.clear()
	# Stop any previous sequence before replacing its data.
	if _playing:
		stop()
	_document = value.duplicate(true)
	segment_music.clear()
	if not segment.is_empty():
		if not _select_segment(segment) or start_shot >= _document.shots.size():
			return _failure("Coupure de cinématique invalide. Vérifie les deux parties dans le Studio.")
	_audio_clock = 0.0
	_film_audio.configure(self, _assets, _document)
	if not _shared.configure(self,_document,library_root): return _failure(_shared.error)
	_shared.set_volumes(volume,sound_volume)
	Layout.prepare(_document)
	for quiet_shot: Dictionary in _document["shots"]:
		for quiet_bubble: Dictionary in quiet_shot["bubbles"]:
			if quiet_bubble.has("textAnimation"):
				quiet_bubble["_authored_text_effect"] = str(quiet_bubble["textAnimation"].get("effect", "none"))
				if reduced_motion:
					quiet_bubble["textAnimation"]["effect"] = "none"
	for text_shot: Dictionary in _document["shots"]:
		for bubble: Dictionary in text_shot["bubbles"]:
			bubble["_text_units"] = TextAnimation.units_for_lines(bubble["lines"])
	for shot: Dictionary in _document["shots"]:
		for ref: String in _shot_refs(shot):
			if not _assets.exists(ref):
				return _failure("Ressource introuvable : " + ref)
	for track: Dictionary in _document.get("musicTracks", []):
		if not _assets.exists(str(track.asset)): return _failure("Ressource introuvable : " + str(track.asset))
	_previous_tree_pause = get_tree().paused
	_owns_pause = pause_gameplay
	if _owns_pause:
		get_tree().paused = true
	_playing = true
	_paused = false
	show()
	set_process(true)
	if not _enter_shot(start_shot): return false
	started.emit(str(_document["id"]))
	return _playing

# Slice the validated private copy so restart, history, fades and seeking
# share exactly the same bounds. The source film is still used for replay.
func _select_segment(segment: Dictionary) -> bool:
	var shots: Array = _document.shots
	var indices := {}
	for i in shots.size(): indices[shots[i].id] = i
	var cut := int(indices.get(segment.get("after", ""), -1)) + 1
	if cut <= 0 or cut >= shots.size(): return false
	var second := bool(segment.get("second", false))
	var positions: Dictionary = segment.get("positions", {})
	var tracks: Array = []
	for track: Dictionary in _document.get("musicTracks", []):
		var start: int = indices[track.startShotId]
		var end: int = indices[track.endShotId]
		if (second and end < cut) or (not second and start >= cut): continue
		if start < cut and end >= cut:
			if second:
				var position := float(positions.get(track.id, 0.0))
				if position < 0.0: continue
				track.startShotId = shots[cut].id
				track.startTrigger = "shot_start"
				track.startDelay = 0.0
				track["_offset"] = position
				track.fadeIn = 0.4
			else:
				track.endShotId = shots[cut - 1].id
				track["_continues"] = true
		tracks.append(track)
	_document.musicTracks = tracks
	_document.shots = shots.slice(cut) if second else shots.slice(0, cut)
	return true

func _capture_segment_music() -> void:
	segment_music.clear()
	for track: Dictionary in _document.get("musicTracks", []):
		if not track.get("_continues", false): continue
		var voice: Dictionary = _film_audio.voices.get(track.id, {})
		if _film_audio.completed.has(track.id) or voice.has("handoff_clock"):
			segment_music[track.id] = {"position": -1.0}
		elif not voice.is_empty():
			var source: AudioStreamPlayer = voice.player
			segment_music[track.id] = {"stream": source.stream, "position": source.get_playback_position(),
				"db": source.volume_db, "loop": track.loop}

func resolve_asset(ref: String) -> String:
	# This convenience method also works before play_data().
	if not _assets.configure(library_root, allow_external_library): return ""
	return _assets.resolve(ref)

func is_paused() -> bool:
	return _paused

func state() -> Dictionary:
	if not _playing: return {"playing":false, "error":last_error}
	var shot: Dictionary = _current_shot()
	return {"playing":true, "id":_document["id"], "title":_document["title"],
		"paused":_paused, "shot_index":_shot_index, "shot_count":_document["shots"].size(),
		"shot_name":shot["name"], "shot_id":shot["id"], "elapsed":_elapsed,
		"exit_elapsed":_exit_elapsed,
		"duration":shot["duration"], "dialogue_index":_dialogue_index,
		"dialogue_count":shot["bubbles"].size(), "dialogue_elapsed":_dialogue_elapsed,
		"dialogue_active":_elapsed + EPS >= float(shot["dialogueStart"]) and _dialogue_index < shot["bubbles"].size()}

func plans() -> Array[Dictionary]:
	var result: Array[Dictionary] = []
	for shot: Dictionary in _document.get("shots", []):
		result.append({"id":shot["id"], "name":shot["name"], "duration":shot["duration"]})
	return result

func seek_shot(index: int) -> bool:
	if not _playing or index < 0 or index >= _document["shots"].size(): return false
	_film_audio.stop()
	_audio_clock = 0.0
	return _enter_shot(index)

func restart() -> bool:
	if not _playing or _document.is_empty():
		return false
	return seek_shot(0)

func can_step_back() -> bool:
	if not _playing or _document.is_empty():
		return false
	return _shot_index > 0 or _dialogue_index > 0 or _exit_elapsed >= 0.0 or _elapsed > 0.5

func step_back() -> bool:
	if not can_step_back():
		return false
	_crossfade_group.hide()
	_crossfade_duration = 0.0
	var shot: Dictionary = _current_shot()
	var bubbles: Array = shot["bubbles"]
	if _dialogue_index > 0:
		_dialogue_index = mini(_dialogue_index - 1, maxi(0, bubbles.size() - 1))
		_exit_elapsed = -1.0
		_exit_duration = 0.0
		_elapsed = maxf(float(shot["dialogueStart"]), minf(_elapsed, float(shot["duration"])))
		_dialogue_elapsed = 0.0
		_text_completed_at = 0.0
		_last_tick_usec = Time.get_ticks_usec()
		_sync_audio()
		queue_redraw()
		return true
	if _exit_elapsed >= 0.0 and not bubbles.is_empty():
		_dialogue_index = bubbles.size() - 1
		_exit_elapsed = -1.0
		_exit_duration = 0.0
		_elapsed = maxf(float(shot["dialogueStart"]), minf(_elapsed, float(shot["duration"])))
		_dialogue_elapsed = 0.0
		_text_completed_at = 0.0
		_last_tick_usec = Time.get_ticks_usec()
		_sync_audio()
		queue_redraw()
		return true
	if _shot_index > 0:
		var target_index: int = _shot_index - 1
		if not seek_shot(target_index):
			return false
		var prev_shot: Dictionary = _current_shot()
		var prev_bubbles: Array = prev_shot["bubbles"]
		if not prev_bubbles.is_empty():
			var target_elapsed: float = maxf(0.0, float(prev_shot["dialogueStart"]))
			_elapsed = target_elapsed
			_audio_clock = target_elapsed
			_shared.advance(prev_shot, 0.0, _elapsed, reduced_motion)
			_dialogue_index = prev_bubbles.size() - 1
			_dialogue_elapsed = 0.0
			_text_completed_at = 0.0
			_sync_audio()
			queue_redraw()
		return true
	return seek_shot(0)

func set_advance_mode(mode: String) -> void:
	_manual_mode = mode == "manual"
	if _playing and not _paused and _exit_elapsed < 0.0:
		var shot: Dictionary = _current_shot()
		if not _manual_mode and _elapsed + EPS >= float(shot["dialogueStart"]) and _dialogue_index < shot["bubbles"].size():
			var bubble: Dictionary = shot["bubbles"][_dialogue_index]
			if _dialogue_elapsed + EPS >= TextAnimation.auto_duration(bubble, _text_completed_at):
				_finish_bubble()
		_settle()
		_sync_audio()
	queue_redraw()

func advance_mode() -> String:
	return "manual" if _manual_mode else "auto"

func set_playback_speed(value: float) -> void:
	playback_speed = clampf(value, 0.5, 4.0)

func set_hide_bubbles(value: bool) -> void:
	if hide_bubbles == value:
		return
	hide_bubbles = value
	if is_instance_valid(_crossfade_frame):
		_crossfade_frame.queue_redraw()
	queue_redraw()

func is_waiting_for_advance() -> bool:
	return _manual_mode and _can_advance_dialogue()

func _can_advance_dialogue() -> bool:
	if not _playing or _paused or _exit_elapsed >= 0.0 or _document.is_empty():
		return false
	var shot: Dictionary = _current_shot()
	if _elapsed + EPS < float(shot["dialogueStart"]):
		return false
	if _dialogue_index >= shot["bubbles"].size():
		return false
	var bubble: Dictionary = shot["bubbles"][_dialogue_index]
	return not _manual_mode or not TextAnimation.needs_completion(bubble, _dialogue_elapsed, _text_completed_at)

func active_bubble_screen_rect() -> Rect2:
	if not _playing or _document.is_empty() or hide_bubbles or _exit_elapsed >= 0.0:
		return Rect2()
	var shot: Dictionary = _current_shot()
	if _elapsed + EPS < float(shot["dialogueStart"]) or _dialogue_index >= shot["bubbles"].size():
		return Rect2()
	var factor: float = minf(size.x / LOGICAL.x, size.y / LOGICAL.y)
	if factor <= 0.0:
		return Rect2()
	var origin: Vector2 = (size - LOGICAL * factor) / 2.0
	var bubble: Dictionary = shot["bubbles"][_dialogue_index]
	var rect := Rect2(Vector2(float(bubble["x"]), float(bubble["y"])) * LOGICAL, Vector2(float(bubble["width"]), float(bubble["height"])) * LOGICAL)
	var entry: Dictionary = BubbleEntry.pose(bubble, _dialogue_elapsed, reduced_motion or _text_completed_at >= 0.0)
	var entry_scale: float = float(entry["scale"])
	var entry_offset := Vector2(float(entry["dx"]), float(entry["dy"]))
	var center: Vector2 = rect.get_center()
	var screen_center: Vector2 = origin + (center + entry_offset) * factor
	var screen_size: Vector2 = rect.size * factor * entry_scale
	return Rect2(screen_center - screen_size * 0.5, screen_size)

func is_point_in_active_bubble(local_point: Vector2) -> bool:
	if not _playing or _document.is_empty() or hide_bubbles or _exit_elapsed >= 0.0:
		return false
	var shot: Dictionary = _current_shot()
	if _elapsed + EPS < float(shot["dialogueStart"]) or _dialogue_index >= shot["bubbles"].size():
		return false
	var factor: float = minf(size.x / LOGICAL.x, size.y / LOGICAL.y)
	if factor <= 0.0:
		return false
	var origin: Vector2 = (size - LOGICAL * factor) / 2.0
	var bubble: Dictionary = shot["bubbles"][_dialogue_index]
	var rect := Rect2(Vector2(float(bubble["x"]), float(bubble["y"])) * LOGICAL, Vector2(float(bubble["width"]), float(bubble["height"])) * LOGICAL)
	var entry: Dictionary = BubbleEntry.pose(bubble, _dialogue_elapsed, reduced_motion or _text_completed_at >= 0.0)
	var entry_scale: float = float(entry["scale"])
	var denom: float = factor * entry_scale
	if denom <= EPS:
		return false
	var entry_rotation: float = deg_to_rad(float(entry["rotation"]))
	var center: Vector2 = rect.get_center()
	var entry_offset := Vector2(float(entry["dx"]), float(entry["dy"]))
	var screen_center: Vector2 = origin + (center + entry_offset) * factor
	var unrotated: Vector2 = ((local_point - screen_center) / denom).rotated(-entry_rotation)
	return rect.has_point(center + unrotated)

func advance_at_point(local_point: Vector2) -> bool:
	if hide_bubbles or not _can_advance_dialogue():
		return false
	if _manual_mode and not is_point_in_active_bubble(local_point):
		return false
	return _advance_dialogue()

func dialogue_history() -> Array[Dictionary]:
	var result: Array[Dictionary] = []
	if not _playing or _document.is_empty():
		return result
	var shots: Array = _document.get("shots", [])
	for s_idx: int in range(mini(_shot_index + 1, shots.size())):
		var shot: Dictionary = shots[s_idx]
		var bubbles: Array = shot.get("bubbles", [])
		if bubbles.is_empty():
			continue
		var max_bubble: int = bubbles.size() - 1
		if s_idx == _shot_index:
			if _elapsed + EPS < float(shot["dialogueStart"]):
				break
			if _dialogue_index < bubbles.size():
				max_bubble = _dialogue_index
		var shot_actors: Array = shot.get("actors", [])
		var actors_by_id: Dictionary = {}
		for actor: Dictionary in shot_actors:
			actors_by_id[str(actor.get("id", ""))] = actor
		for b_idx: int in range(max_bubble + 1):
			var bubble: Dictionary = bubbles[b_idx]
			var text: String = str(bubble.get("text", "")).strip_edges()
			if text.is_empty():
				continue
			var kind: String = str(bubble.get("kind", "speech"))
			var speaker: String = _resolve_speaker_label(bubble, actors_by_id, shot_actors)
			result.append({
				"shot_index": s_idx,
				"shot_name": str(shot.get("name", "")),
				"bubble_index": b_idx,
				"speaker": speaker,
				"kind": kind,
				"text": text,
				"current": s_idx == _shot_index and b_idx == _dialogue_index and _dialogue_index < bubbles.size(),
			})
	return result

static func _resolve_speaker_label(bubble: Dictionary, actors_by_id: Dictionary, shot_actors: Array) -> String:
	var kind: String = str(bubble.get("kind", "speech"))
	if kind == "narration":
		return "Narration"
	var speaker_id: String = str(bubble.get("speakerId", ""))
	if not speaker_id.is_empty() and actors_by_id.has(speaker_id):
		var actor: Dictionary = actors_by_id[speaker_id]
		var inferred: String = _infer_actor_display_name(actor)
		if not inferred.is_empty():
			return inferred
	var named_characters: Array[String] = []
	for actor: Dictionary in shot_actors:
		if str(actor.get("role", "character")) == "prop":
			continue
		var inferred: String = _infer_actor_display_name(actor)
		if not inferred.is_empty() and not named_characters.has(inferred):
			named_characters.append(inferred)
	if named_characters.size() == 1:
		return named_characters[0]
	return "Pensée" if kind == "thought" else ""

static func _infer_actor_display_name(actor: Dictionary) -> String:
	var species_map := {
		"radish": "Radis", "radis": "Radis",
		"rose": "Rose", "fee_rose": "Rose",
		"hazel": "Noisetier", "noisetier": "Noisetier",
		"lavender": "Lavande", "lavande": "Lavande",
		"ivy": "Lierre", "lierre": "Lierre",
		"dandelion": "Pissenlit", "pissenlit": "Pissenlit",
		"nettle": "Ortie", "ortie": "Ortie",
		"linden": "Tilleul", "tilleul": "Tilleul",
		"bramble": "Ronce", "ronce": "Ronce",
		"sprout": "Pousse", "pousse": "Pousse", "pousses": "Pousse",
		"compactor": "Compresseur", "compresseur": "Compresseur",
	}
	var animation: Variant = actor.get("animation")
	if animation is Dictionary:
		var species_id: String = str(animation.get("speciesId", "")).to_lower().strip_edges()
		if species_map.has(species_id):
			return str(species_map[species_id])
	var asset_path: String = str(actor.get("asset", "")).to_lower()
	if asset_path.contains("02_characters/"):
		var after: String = asset_path.get_slice("02_characters/", 1)
		var folder: String = after.get_slice("/", 0).strip_edges()
		if species_map.has(folder):
			return str(species_map[folder])
	for key: String in species_map.keys():
		if asset_path.contains("/" + key + "/") or asset_path.contains("/" + key + "_") or asset_path.contains("/" + key + "."):
			return str(species_map[key])
	var raw_name: String = str(actor.get("name", "")).strip_edges()
	var lower_name: String = raw_name.to_lower()
	for key: String in species_map.keys():
		if lower_name == key or lower_name.begins_with(key + " ") or lower_name.contains(" " + key):
			return str(species_map[key])
	if not raw_name.is_empty() and not lower_name.begins_with("chatgpt") and not lower_name.contains("image ") and not lower_name.contains("_v0") and not lower_name.contains("· v"):
		return raw_name
	return ""

func skip() -> void:
	if not _playing: return
	var cinematic_id: String = str(_document["id"])
	_capture_segment_music()
	_shutdown()
	skipped.emit(cinematic_id)

func set_volume(value: float) -> void:
	volume = clampf(value, 0.0, 1.0)
	_shared.set_volumes(volume,sound_volume)
	_sync_audio()

func set_volumes(music_level: float, sound_level: float) -> void:
	volume = clampf(music_level, 0.0, 1.0)
	sound_volume = clampf(sound_level, 0.0, 1.0)
	_shared.set_volumes(volume, sound_volume)
	_sync_audio()

func set_reduced_motion(value: bool) -> void:
	if reduced_motion == value:
		return
	reduced_motion = value
	_visual_actors.clear()
	if not _document.is_empty():
		for shot: Dictionary in _document.get("shots", []):
			for bubble: Dictionary in shot.get("bubbles", []):
				if bubble.has("textAnimation"):
					var authored: String = str(bubble.get("_authored_text_effect", bubble["textAnimation"].get("effect", "none")))
					bubble["_authored_text_effect"] = authored
					bubble["textAnimation"]["effect"] = "none" if reduced_motion else authored
	if is_instance_valid(_crossfade_frame):
		_crossfade_frame.queue_redraw()
	queue_redraw()

func _automatic(_bubble: Dictionary) -> bool:
	return not _manual_mode

func _motion_actor(actor: Dictionary, shot_id: String) -> Dictionary:
	if not reduced_motion: return actor
	var key: Array = [shot_id, actor["id"]]
	if not _visual_actors.has(key):
		var quiet: Dictionary = actor.duplicate(true)
		quiet["motion"] = {"preset":"none"}
		if quiet["entry"]["preset"] in ["pop", "zoom"]: quiet["entry"]["preset"] = "fade"
		_visual_actors[key] = quiet
	return _visual_actors[key]

func stop() -> void:
	if not _playing: return
	var cinematic_id: String = str(_document.get("id", ""))
	_shutdown()
	stopped.emit(cinematic_id)

func pause() -> void:
	if not _playing or _paused: return
	_paused = true
	_shared.set_paused(true)
	paused_changed.emit(true)
	_film_audio.set_paused(true)

func resume() -> void:
	if not _playing or not _paused: return
	_paused = false
	_shared.set_paused(false)
	_last_tick_usec = Time.get_ticks_usec()
	paused_changed.emit(false)
	_film_audio.set_paused(false)

func is_playing() -> bool:
	return _playing

func advance() -> void:
	if is_waiting_for_advance():
		_advance_dialogue()

func _advance_dialogue() -> bool:
	_sync_audio()
	if not _playing: return false
	_finish_bubble()
	_settle()
	_sync_audio()
	queue_redraw()
	return true

func _finish_bubble() -> void:
	# A tap expires only the current bubble, leaving the shot and audio clocks intact.
	_dialogue_index += 1
	_dialogue_elapsed = 0.0
	_text_completed_at = -1.0

func _failure(message: String) -> bool:
	last_error = message
	_shutdown()
	push_error(message)
	failed.emit(message)
	return false

func _shutdown() -> void:
	if is_instance_valid(_crossfade_group):
		_crossfade_group.hide()
	_shared.shutdown()
	_playing = false
	_paused = false
	set_process(false)
	hide()
	_film_audio.stop()
	_textures.clear()
	_keep_gif_backgrounds([])
	_visual_actors.clear()
	queue_redraw()
	if _owns_pause and is_inside_tree():
		get_tree().paused = _previous_tree_pause
	_owns_pause = false

func _exit_tree() -> void:
	_shared.shutdown()
	_film_audio.stop()
	_keep_gif_backgrounds([])
	if _owns_pause and is_inside_tree():
		get_tree().paused = _previous_tree_pause

func _current_shot() -> Dictionary:
	return _document["shots"][_shot_index]

func _keep_gif_backgrounds(shot_ids: Array[String]) -> void:
	for id: String in _gif_backgrounds.keys():
		if not shot_ids.has(id):
			_gif_backgrounds[id].wait_preload()
			_gif_backgrounds.erase(id)

func _shot_refs(shot: Dictionary) -> Array[String]:
	var refs: Array[String] = []
	if shot["background"]["asset"] != null:
		refs.append(shot["background"]["asset"])
	for actor: Dictionary in shot["actors"]:
		refs.append(actor["asset"])
	for bubble: Dictionary in shot["bubbles"]:
		if bubble["frameAsset"] != null:
			refs.append(bubble["frameAsset"])
	if shot["audio"] != null:
		refs.append(shot["audio"]["asset"])
	for cue: Dictionary in shot.get("sounds", []): refs.append(str(cue.asset))
	for ref: String in _shared.references(shot):
		if not refs.has(ref): refs.append(ref)
	return refs

func _enter_shot(index: int, suppress_entry_fade: bool = false) -> bool:
	_crossfade_group.hide()
	_crossfade_duration = 0.0
	_suppress_entry_fade = suppress_entry_fade
	_shot_index = index
	_elapsed = 0.0
	_exit_elapsed = -1.0
	_exit_duration = 0.0
	_dialogue_index = 0
	_dialogue_elapsed = 0.0
	_text_completed_at = -1.0
	var old_textures: Dictionary = _textures
	_textures = {}
	var shot: Dictionary = _current_shot()
	_shared.enter_shot(str(shot.id))
	# Current and next shot only. Prepare the next GIF's pixels off the main thread.
	var end := mini(index + 2, _document["shots"].size())
	var kept_shots: Array[String] = []
	for next_index: int in range(index, end):
		kept_shots.append(str(_document["shots"][next_index].id))
	_keep_gif_backgrounds(kept_shots)
	for next_index: int in range(index, end):
		var upcoming: Dictionary = _document["shots"][next_index]
		var background := str(upcoming["background"]["asset"])
		if background.get_extension().to_lower() == "gif":
			var clip: Gif = _gif_backgrounds.get(str(upcoming.id))
			if clip == null:
				clip = _assets.gif(background)
				if clip == null:
					return _failure(_assets.error)
				_gif_backgrounds[str(upcoming.id)] = clip
				if next_index != index:
					clip.preload_first_frame()
			if next_index == index and clip.texture_at(0.0) == null:
				return _failure("Décor GIF illisible : " + background)
		for ref: String in _shot_refs(upcoming):
			if ref == background and _gif_backgrounds.has(str(upcoming.id)):
				continue
			if ref.get_extension().to_lower() in ["wav","ogg","mp3"]:
				continue
			if _textures.has(ref):
				continue
			if old_textures.has(ref):
				_textures[ref] = old_textures[ref]
				continue
			var texture: Texture2D = _assets.texture(ref)
			if texture == null:
				return _failure(_assets.error)
			_textures[ref] = texture
	_sync_audio()
	if not _playing: return false
	_last_tick_usec = Time.get_ticks_usec() # Asset decoding is not cinematic time.
	shot_started.emit(str(shot["id"]))
	queue_redraw()
	return true

func _sync_audio() -> void:
	if not _playing: return
	_film_audio.update(_shot_index, _elapsed, _dialogue_index, _dialogue_elapsed, _exit_elapsed, _audio_clock, volume, sound_volume, _paused)
	if not _film_audio.error.is_empty(): _failure(_film_audio.error)

func _process(_delta: float) -> void:
	var now: int = Time.get_ticks_usec()
	var seconds: float = float(now - _last_tick_usec) / 1000000.0 if _last_tick_usec > 0 else 0.0
	_last_tick_usec = now
	advance_time(seconds * clampf(playback_speed, 0.5, 4.0))

func advance_time(delta: float) -> void:
	# One deterministic clock for camera, sprites and dialogues. Also usable by tests.
	if not _playing or _paused or not is_finite(delta) or delta <= 0.0:
		return
	var remaining: float = delta
	var guard: int = 0
	while _playing and not _paused and remaining > EPS and guard < 52000:
		guard += 1
		var shot: Dictionary = _current_shot()
		if _exit_elapsed >= 0.0:
			var exit_duration: float = _exit_duration
			var exit_step: float = minf(remaining, maxf(0.0, exit_duration - _exit_elapsed))
			_elapsed += exit_step
			_audio_clock += exit_step
			_exit_elapsed += exit_step
			_update_crossfade()
			_sync_audio()
			if not _playing: return
			_shared.advance(shot, _elapsed - exit_step, _elapsed, reduced_motion)
			remaining -= exit_step
			if _exit_elapsed + EPS >= exit_duration:
				_finish_current_shot()
			elif exit_step < EPS:
				break
			continue
		var bubble: Dictionary = shot["bubbles"][_dialogue_index] if _dialogue_index < shot["bubbles"].size() else {}
		var step: float = remaining
		if not bubble.is_empty() and _elapsed < float(shot["dialogueStart"]) - EPS:
			step = minf(step, float(shot["dialogueStart"]) - _elapsed)
		elif not bubble.is_empty() and _automatic(bubble):
			step = minf(step, maxf(0.0, TextAnimation.auto_duration(bubble, _text_completed_at) - _dialogue_elapsed))
		if bubble.is_empty():
			step = minf(step, maxf(0.0, float(shot["duration"]) - _elapsed))
		var active_before: bool = _elapsed + EPS >= float(shot["dialogueStart"])
		_elapsed += step
		_audio_clock += step
		_shared.advance(shot,_elapsed-step,_elapsed,reduced_motion)
		if not bubble.is_empty() and active_before:
			_dialogue_elapsed += step
		_sync_audio()
		if not _playing: return
		remaining -= step
		var event: bool = false
		if not bubble.is_empty() and _automatic(bubble) and _elapsed + EPS >= float(shot["dialogueStart"]) and _dialogue_elapsed + EPS >= TextAnimation.auto_duration(bubble, _text_completed_at):
			_finish_bubble()
			event = true
		var previous_shot: int = _shot_index
		var previous_exit: float = _exit_elapsed
		_settle()
		_sync_audio()
		if previous_shot != _shot_index or previous_exit != _exit_elapsed or not _playing:
			event = true
		if step < EPS and not event:
			break
	queue_redraw()

func _settle() -> void:
	var shot: Dictionary = _current_shot()
	if _elapsed + EPS < float(shot["duration"]) or _dialogue_index < shot["bubbles"].size():
		return
	_start_exit()

func _start_exit() -> void:
	_crossfade_duration = FilmAudio.crossfade_duration(_document, _shot_index)
	_exit_duration = FilmAudio.exit_duration(_document, _shot_index, _elapsed, _film_audio.opened)
	if _exit_duration > 0.0:
		_exit_elapsed = 0.0
		_update_crossfade()
		_sync_audio()
		queue_redraw()
	else:
		_finish_current_shot()

func _update_crossfade() -> void:
	if _crossfade_duration <= 0.0:
		return
	_crossfade_group.self_modulate.a = clampf(_exit_elapsed / _crossfade_duration, 0.0, 1.0)
	if not _crossfade_group.visible:
		_crossfade_group.show()
		_crossfade_frame.queue_redraw()

func _draw_crossfade_frame() -> void:
	if _playing and _crossfade_duration > 0.0:
		_draw_shot(_crossfade_frame, _document.shots[_shot_index + 1], true)

func _finish_current_shot() -> void:
	if _shot_index + 1 < _document["shots"].size():
		_enter_shot(_shot_index + 1, _crossfade_duration > 0.0)
	else:
		var cinematic_id: String = str(_document["id"])
		_capture_segment_music()
		_shutdown()
		finished.emit(cinematic_id)

func _gui_input(event: InputEvent) -> void:
	# Do not advance twice when Godot synthesizes a mouse click from a touch.
	if event.device == InputEvent.DEVICE_ID_EMULATION:
		return
	if not _playing or not input_enabled:
		return
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		advance_at_point(event.position)
		accept_event()
	elif event is InputEventScreenTouch and event.index == 0 and event.pressed and not event.canceled:
		advance_at_point(event.position)
		accept_event()

func _unhandled_key_input(event: InputEvent) -> void:
	if input_enabled and _playing and _manual_mode and event.is_action_pressed("ui_accept") and not event.is_echo():
		advance()
		get_viewport().set_input_as_handled()

static func _smooth(value: float) -> float:
	var t: float = clampf(value, 0.0, 1.0)
	return t * t * (3.0 - 2.0 * t)

func _camera(shot: Dictionary, elapsed: float) -> Dictionary:
	if reduced_motion: return {"zoom":1.0, "offset":Vector2.ZERO}
	var t: float = _smooth(elapsed / float(shot["duration"]))
	var amount: float = float(shot["camera"]["intensity"]) * 0.18
	var zoom: float = 1.0
	var offset: Vector2 = Vector2.ZERO
	match str(shot["camera"]["preset"]):
		"zoom_in": zoom += amount * t
		"zoom_out": zoom += amount * (1.0 - t)
		"pan_left":
			zoom += amount
			offset.x = (1.0 - 2.0 * t) * amount * 800.0
		"pan_right":
			zoom += amount
			offset.x = (2.0 * t - 1.0) * amount * 800.0
		"pan_up":
			zoom += amount
			offset.y = (1.0 - 2.0 * t) * amount * 450.0
		"pan_down":
			zoom += amount
			offset.y = (2.0 * t - 1.0) * amount * 450.0
	return {"zoom": zoom, "offset": LOGICAL * (1.0 - zoom) / 2.0 + offset}

func _is_extended_background(ref: Variant, dimensions: Vector2) -> bool:
	var ratio: float = dimensions.x / maxf(1.0, dimensions.y)
	if ref == null:
		return false
	if str(ref).get_extension().to_lower() == "gif":
		return ratio >= 2.0
	return ratio > 2.0 and (str(ref).contains("_wide_v01.") or absf(ratio / (20.0 / 9.0) - 1.0) < 0.01)

func _background_bounds(shot: Dictionary, visible_bounds: Rect2) -> Rect2:
	var ref: Variant = shot["background"]["asset"]
	var clip: Gif = _gif_backgrounds.get(str(shot.id))
	if clip == null and (ref == null or not _textures.has(ref)):
		return Rect2(Vector2.ZERO, LOGICAL)
	var dimensions: Vector2 = Vector2(clip.dimensions) if clip != null else _textures[ref].get_size()
	if not _is_extended_background(ref, dimensions) or visible_bounds.size.x <= LOGICAL.x:
		return Rect2(Vector2.ZERO, LOGICAL)
	# The retained 16:9 core keeps authored 1600x900 coordinates aligned.
	# Reveal the available generated sides on wider devices, at any resolution.
	var core_width: float = dimensions.y * (16.0 / 9.0)
	var maximum_width: float = LOGICAL.x * dimensions.x / core_width
	var target_width: float = minf(visible_bounds.size.x, maximum_width)
	return Rect2(Vector2((LOGICAL.x - target_width) * 0.5, 0.0), Vector2(target_width, LOGICAL.y))

func _draw_background(canvas: CanvasItem, shot: Dictionary, bounds: Rect2, elapsed: float) -> void:
	var ref: Variant = shot["background"]["asset"]
	var clip: Gif = _gif_backgrounds.get(str(shot.id))
	var texture: Texture2D = _textures.get(ref)
	if clip != null:
		texture = clip.texture_at(0.0 if reduced_motion else elapsed)
		if texture == null:
			_failure.call_deferred("Décor GIF illisible : " + str(ref))
	if texture == null:
		return
	var dimensions: Vector2 = texture.get_size()
	if _is_extended_background(ref, dimensions):
		# Crop from the symmetric centre. At 16:9 this selects the untouched
		# original image; at 20:9 it reveals both generated extensions.
		var core_width: float = dimensions.y * (16.0 / 9.0)
		var scale: float = LOGICAL.x / core_width
		var source_width: float = core_width + maxf(0.0, bounds.size.x - LOGICAL.x) / scale
		var source_height: float = bounds.size.y / scale
		var source := Rect2((dimensions - Vector2(source_width, source_height)) * 0.5, Vector2(source_width, source_height))
		canvas.draw_texture_rect_region(texture, bounds, source)
		return
	# The background shares the authored 1600x900 frame with actors and dialogue.
	# Fitting it to the device separately would shift scenery relative to actors.
	if shot["background"]["fit"] == "contain":
		var ratio: float = minf(bounds.size.x / dimensions.x, bounds.size.y / dimensions.y)
		var target: Vector2 = dimensions * ratio
		canvas.draw_texture_rect(texture, Rect2(bounds.position + (bounds.size - target) / 2.0, target), false)
	else:
		var ratio: float = maxf(bounds.size.x / dimensions.x, bounds.size.y / dimensions.y)
		var visible_size: Vector2 = bounds.size / ratio
		canvas.draw_texture_rect_region(texture, bounds, Rect2((dimensions - visible_size) / 2.0, visible_size))

func _draw_frame(canvas: CanvasItem, style: String, texture: Texture2D, rect: Rect2, opacity: float) -> void:
	var s: Dictionary = FRAME_SPECS[style]
	var factor: float = minf(s["scale"], minf(rect.size.x / (s["left"] + s["right"] + 100.0), rect.size.y / (s["top"] + s["bottom"] + 100.0)))
	var dx: Array = [0.0, s["left"] * factor, rect.size.x - s["right"] * factor, rect.size.x]
	var dy: Array = [0.0, s["top"] * factor, rect.size.y - s["bottom"] * factor, rect.size.y]
	var sx: Array = [s["x"], s["x"] + s["left"], s["x"] + s["width"] - s["right"], s["x"] + s["width"]]
	var sy: Array = [s["y"], s["y"] + s["top"], s["y"] + s["height"] - s["bottom"], s["y"] + s["height"]]
	for row: int in range(3):
		for col: int in range(3):
			var source_x: float = float(s["bottomX"]) if row == 2 and col == 1 else float(sx[col])
			var source_width: float = float(s["bottomWidth"]) if row == 2 and col == 1 else float(sx[col + 1] - sx[col])
			var dimensions := Vector2(dx[col + 1] - dx[col], dy[row + 1] - dy[row])
			var source_dimensions := Vector2(source_width, sy[row + 1] - sy[row])
			var bleed := Vector2(0.35, 0.35)
			if style == "thought":
				bleed = Vector2(2.0 if col < 2 else 0.0, 2.0 if row < 2 else 0.0)
				source_dimensions *= Vector2.ONE + bleed / dimensions
			var target := Rect2(rect.position + Vector2(dx[col], dy[row]), dimensions + bleed)
			var source := Rect2(Vector2(source_x, sy[row]), source_dimensions)
			canvas.draw_texture_rect_region(texture, target, source, Color(1.0, 1.0, 1.0, opacity))

func _bubble_target(bubble: Dictionary, shot: Dictionary, camera: Dictionary, elapsed: float) -> Vector2:
	if bubble["tail"]["mode"] == "auto":
		for actor: Dictionary in shot["actors"]:
			if actor["id"] == bubble["speakerId"]:
				var visual_actor: Dictionary = _motion_actor(actor, shot.id)
				var head: Vector2 = Motion.anchor(visual_actor, elapsed)
				if actor.has("animation") and _shared.enabled: head = Motion.transform(visual_actor, elapsed) * _shared.point(visual_actor, elapsed, "head", reduced_motion)
				return head * float(camera["zoom"]) + camera["offset"]
	return Vector2(float(bubble["tail"]["x"]), float(bubble["tail"]["y"])) * LOGICAL

func _draw_tail(canvas: CanvasItem, rect: Rect2, target: Vector2, fill: Color, border: Color) -> void:
	if rect.has_point(target):
		return
	var delta: Vector2 = target - rect.get_center()
	var points: PackedVector2Array
	if absf(delta.x / rect.size.x) > absf(delta.y / rect.size.y):
		var bx: float = rect.end.x - 3.0 if delta.x > 0 else rect.position.x + 3.0
		var by: float = clampf(rect.get_center().y + delta.y * absf(rect.size.x * 0.5 / delta.x), rect.position.y + 28.0, rect.end.y - 28.0)
		points = PackedVector2Array([Vector2(bx, by - 14.0), target, Vector2(bx, by + 14.0)])
	else:
		var by: float = rect.end.y - 3.0 if delta.y > 0 else rect.position.y + 3.0
		var bx: float = clampf(rect.get_center().x + delta.x * absf(rect.size.y * 0.5 / delta.y), rect.position.x + 34.0, rect.end.x - 34.0)
		points = PackedVector2Array([Vector2(bx - 17.0, by), target, Vector2(bx + 17.0, by)])
	canvas.draw_colored_polygon(points, fill)
	points.append(points[0])
	canvas.draw_polyline(points, border, 4.0, true)

func _draw_thought_trail(canvas: CanvasItem, rect: Rect2, target: Vector2, opacity: float) -> void:
	var center := rect.get_center()
	var delta := target - center
	var relative_distance := 2.0 * maxf(absf(delta.x / rect.size.x), absf(delta.y / rect.size.y))
	if relative_distance <= 1.0:
		return
	var distance := delta.length()
	var edge_distance := distance / relative_distance
	var trail_length := minf(96.0, distance - edge_distance)
	if trail_length < 18.0:
		return
	var radius_scale := minf(1.0, trail_length / 72.0)
	var fill := Color("f5eedc")
	var border := Color("b9914e")
	fill.a = opacity
	border.a = opacity
	for dot: Vector2 in [Vector2(0.18, 10.0), Vector2(0.46, 6.5), Vector2(0.71, 4.0)]:
		var dot_center := center + delta * (edge_distance + trail_length * dot.x) / distance
		var radius := dot.y * radius_scale
		canvas.draw_circle(dot_center, radius, fill, true, -1.0, true)
		canvas.draw_arc(dot_center, radius, 0.0, TAU, 32, border, minf(1.5, radius / 2.0), true)

func _draw_bubble(canvas: CanvasItem, bubble: Dictionary, shot: Dictionary, camera: Dictionary, elapsed: float, dialogue_elapsed: float, text_completed: bool) -> void:
	var rect: Rect2 = Rect2(Vector2(float(bubble["x"]), float(bubble["y"])) * LOGICAL, Vector2(float(bubble["width"]), float(bubble["height"])) * LOGICAL)
	var factor: float = minf(size.x / LOGICAL.x, size.y / LOGICAL.y)
	var origin: Vector2 = (size - LOGICAL * factor) / 2.0
	var entry: Dictionary = BubbleEntry.pose(bubble, dialogue_elapsed, reduced_motion or text_completed)
	var entry_scale: float = float(entry["scale"])
	var entry_rotation: float = deg_to_rad(float(entry["rotation"]))
	var center: Vector2 = rect.get_center()
	var entry_offset: Vector2 = Vector2(float(entry["dx"]), float(entry["dy"]))
	canvas.draw_set_transform(origin + (center + entry_offset - (center * entry_scale).rotated(entry_rotation)) * factor, entry_rotation, Vector2.ONE * factor * entry_scale)
	var opacity := 1.0 if text_completed else TextAnimation.bubble_opacity(bubble, dialogue_elapsed, _automatic(bubble))
	var plain: bool = bubble["style"] == "plain"
	var fill: Color = Color("fffdf6") if plain else Color("f0e1bf")
	var border: Color = Color("353b33") if plain else Color("ad8b4b")
	fill.a = opacity
	border.a = opacity
	var textured: bool = bubble["style"] in ["simple", "ornate"] and _textures.has(bubble["frameAsset"])
	var kind: String = bubble["kind"]
	var paper: bool = kind == "thought" and bubble["style"] == "parchment"
	if float(entry["burst"]) > 0.0:
		_draw_burst_rays(canvas, rect, float(entry["burst"]))
	if kind != "narration" and bubble["tail"]["mode"] != "none":
		var target := _bubble_target(bubble, shot, camera, elapsed)
		if kind == "thought":
			_draw_thought_trail(canvas, rect, target, opacity)
		else:
			_draw_tail(canvas, rect, target, fill, border)
	if textured:
		_draw_frame(canvas, str(bubble["style"]), _textures[bubble["frameAsset"]], rect, opacity)
	elif paper:
		_draw_frame(canvas, "thought", ThoughtPaper, rect, opacity)
	else:
		var box_key: String = str(bubble["style"]) + ":" + str(bubble["kind"])
		if not _style_boxes.has(box_key):
			_style_boxes[box_key] = StyleBoxFlat.new()
		var box: StyleBoxFlat = _style_boxes[box_key]
		box.bg_color = fill
		box.border_color = border
		box.set_border_width_all(3)
		box.set_corner_radius_all(40 if kind == "thought" else (10 if kind == "narration" else 26))
		canvas.draw_style_box(box, rect)
		if not plain:
			var inner_key: String = box_key + ":inner"
			if not _style_boxes.has(inner_key):
				_style_boxes[inner_key] = StyleBoxFlat.new()
			var inner: StyleBoxFlat = _style_boxes[inner_key]
			inner.bg_color = Color.TRANSPARENT
			inner.border_color = Color(Color("bba677"), opacity)
			inner.set_border_width_all(1)
			inner.set_corner_radius_all(6 if kind == "narration" else 20)
			canvas.draw_style_box(inner, rect.grow(-7.0))
	var font: Font = dialogue_font if dialogue_font != null else ThemeDB.fallback_font
	var padding := Layout.bubble_padding(bubble, rect.size.x)
	var text_layout: Dictionary = _text_layout(bubble, font, padding, rect.size)
	var font_size: int = int(text_layout["font_size"])
	var line_height: float = float(text_layout["line_height"])
	var lines: Array = text_layout["lines"]
	if bubble.has("textAnimation"):
		_draw_animated_text(canvas, bubble, rect, font, text_layout, padding, center, entry_offset, entry_scale, entry_rotation, dialogue_elapsed, text_completed, opacity)
		if show_advance_hint and not _paused and _exit_elapsed < 0.0 and not _automatic(bubble) and not TextAnimation.needs_completion(bubble, _dialogue_elapsed, _text_completed_at):
			_draw_advance_hint(rect, padding)
		canvas.draw_set_transform(origin, 0.0, Vector2.ONE * factor)
		return
	for index: int in range(lines.size()):
		var baseline: float = padding.y + float(text_layout["baseline"]) + float(index) * line_height
		if baseline > rect.size.y - padding.y + 7.0:
			break
		var line_start: float = float(text_layout["line_starts"][index])
		canvas.draw_string(font, rect.position + Vector2(padding.x + line_start, baseline), str(lines[index]), HORIZONTAL_ALIGNMENT_LEFT, rect.size.x - padding.x * 2.0 - line_start, font_size, Color(text_layout["ink"], opacity))
	if show_advance_hint and not _paused and _exit_elapsed < 0.0 and not _automatic(bubble):
		_draw_advance_hint(rect, padding)
	canvas.draw_set_transform(origin, 0.0, Vector2.ONE * factor)

func _draw_advance_hint(rect: Rect2, padding: Vector2) -> void:
	var bob: float = 0.0 if reduced_motion else sin(_dialogue_elapsed * 3.4) * 2.6
	var inset_x: float = clampf(padding.x * 0.28, 16.0, 26.0)
	var inset_y: float = clampf(padding.y * 0.16, 10.0, 16.0)
	var c: Vector2 = rect.end - Vector2(inset_x, inset_y) + Vector2(0.0, bob)
	# Organic golden botanical leaf-bud anchored on the bottom-right crest of the bubble frame.
	draw_circle(c, 15.5, Color("f5cc66", 0.22), true, -1.0, true)
	var bud_pts := PackedVector2Array([
		c + Vector2(0.0, -13.5),
		c + Vector2(5.4, -8.8),
		c + Vector2(9.2, -3.4),
		c + Vector2(10.0, 2.2),
		c + Vector2(8.0, 7.6),
		c + Vector2(4.2, 11.4),
		c + Vector2(0.0, 13.2),
		c + Vector2(-4.2, 11.4),
		c + Vector2(-8.0, 7.6),
		c + Vector2(-10.0, 2.2),
		c + Vector2(-9.2, -3.4),
		c + Vector2(-5.4, -8.8),
	])
	var shadow_pts := PackedVector2Array()
	for pt: Vector2 in bud_pts:
		shadow_pts.append(pt + Vector2(0.0, 2.2))
	draw_colored_polygon(shadow_pts, Color(0.06, 0.12, 0.08, 0.34))
	draw_colored_polygon(bud_pts, Color("c98b24"))
	var inner_pts := PackedVector2Array()
	for pt: Vector2 in bud_pts:
		inner_pts.append(c + (pt - c) * 0.84 + Vector2(-0.4, -0.8))
	draw_colored_polygon(inner_pts, Color("f2c353"))
	var gleam_pts := PackedVector2Array([
		c + Vector2(0.0, -10.0),
		c + Vector2(3.6, -5.8),
		c + Vector2(4.4, -1.6),
		c + Vector2(0.0, -3.2),
		c + Vector2(-4.4, -1.6),
		c + Vector2(-3.6, -5.8),
	])
	draw_colored_polygon(gleam_pts, Color("fff4c4", 0.68))
	var outline := PackedVector2Array(bud_pts)
	outline.append(bud_pts[0])
	draw_polyline(outline, Color("5b3d11"), 2.0, true)
	draw_line(c + Vector2(0.0, -7.8), c + Vector2(0.0, 3.8), Color("fff7da", 0.78), 1.4, true)
	var chevron := PackedVector2Array([
		c + Vector2(-4.4, 0.2),
		c + Vector2(0.0, 5.2),
		c + Vector2(4.4, 0.2),
	])
	draw_polyline(chevron, Color("16362e"), 2.6, true)

func _text_layout(bubble: Dictionary, font: Font, padding: Vector2, dimensions: Vector2) -> Dictionary:
	var font_size: int = maxi(1, int(bubble["fontSize"]))
	var composed := bubble.has("layoutMode") and bubble.has("lines")
	var thought: bool = bubble["kind"] == "thought"
	var centered: bool = thought or composed
	var key: String = str(font.get_instance_id()) + ":" + str(font_size) + ":" + str(dimensions) + ":" + str(padding) + ":" + str(thought) + ":" + str(bubble["text"])
	if composed:
		key += ":" + str(bubble["lines"])
	if bubble.get("_rendered_text_key", "") == key:
		return bubble["_rendered_text_layout"]
	var available: Vector2 = dimensions - padding * 2.0
	var lines: Array[String] = []
	var text_height: float = 0.0
	# Retain the published breaks even if a different device font needs fitting.
	if composed:
		lines.assign(bubble["lines"])
	while true:
		if not composed:
			lines = Layout.wrap_text(str(bubble["text"]), maxf(1.0, available.x), float(font_size), font)
		text_height = font.get_height(font_size) + maxf(0.0, lines.size() - 1.0) * float(font_size) * 1.32
		var fits: bool = text_height <= available.y + 0.0000001
		for line: String in lines:
			if font.get_string_size(line, HORIZONTAL_ALIGNMENT_LEFT, -1.0, font_size).x > available.x + 0.0000001:
				fits = false
		if fits or font_size <= 1:
			break
		font_size -= 1
	var offset_y: float = maxf(0.0, (available.y - text_height) * 0.5)
	var render_units: Array = TextAnimation.units_for_lines(lines)
	var reading_units: Array = []
	for unit: Dictionary in TextAnimation.units(bubble):
		if not str(unit["text"]).strip_edges().is_empty(): reading_units.append(unit)
	var reading_index: int = 0
	for unit: Dictionary in render_units:
		if str(unit["text"]).strip_edges().is_empty(): continue
		if reading_index < reading_units.size():
			unit["index"] = reading_units[reading_index]["index"]
			unit["word"] = reading_units[reading_index]["word"]
		reading_index += 1
	var line_starts := PackedFloat32Array()
	for line: String in lines:
		var start := 0.0
		if centered:
			start = maxf(0.0, (available.x - font.get_string_size(line, HORIZONTAL_ALIGNMENT_LEFT, -1.0, font_size).x) / 2.0)
		line_starts.append(start)
	var result: Dictionary = {"font_size":font_size, "line_height":float(font_size) * 1.32, "lines":lines,
		"height":text_height, "offset_y":offset_y, "baseline":offset_y + font.get_ascent(font_size), "units":render_units,
		"line_starts":line_starts, "ink":Color("23352b") if thought else Color("342e24")}
	bubble["_rendered_text_key"] = key
	bubble["_rendered_text_layout"] = result
	return result

func _draw_burst_rays(canvas: CanvasItem, rect: Rect2, strength: float) -> void:
	var center: Vector2 = rect.get_center()
	var outline: Color = Color("5f3926")
	outline.a = strength
	var ink: Color = Color("ffcf70")
	ink.a = strength
	for index: int in range(8):
		var direction: Vector2 = Vector2.RIGHT.rotated(-PI * 0.5 + float(index) * PI * 0.25)
		var edge: float = minf((rect.size.x * 0.5 + 12.0) / maxf(0.0001, absf(direction.x)), (rect.size.y * 0.5 + 12.0) / maxf(0.0001, absf(direction.y)))
		var ray_start: Vector2 = center + direction * (edge + 8.0)
		var ray_end: Vector2 = center + direction * (edge + 8.0 + 64.0 * strength)
		canvas.draw_line(ray_start, ray_end, outline, 13.0, true)
		canvas.draw_line(ray_start, ray_end, ink, 7.0, true)

func _draw_animated_text(canvas: CanvasItem, bubble: Dictionary, rect: Rect2, font: Font, text_layout: Dictionary, padding: Vector2, bubble_center: Vector2, entry_offset: Vector2, entry_scale: float, entry_rotation: float, dialogue_elapsed: float, text_completed: bool, opacity: float) -> void:
	var text_units: Array = text_layout["units"]
	var font_size: int = int(text_layout["font_size"])
	var line_height: float = float(text_layout["line_height"])
	var factor: float = minf(size.x / LOGICAL.x, size.y / LOGICAL.y)
	var origin: Vector2 = (size - LOGICAL * factor) / 2.0
	var dimensions: Vector2 = Vector2(maxf(1.0, rect.size.x - padding.x * 2.0), maxf(1.0, rect.size.y - padding.y * 2.0))
	var metrics: Array = bubble.get("_text_metrics", [])
	var font_key: String = str(font.get_instance_id()) + ":" + str(font_size) + ":" + str(text_layout["baseline"]) + ":" + str(text_layout["lines"]) + ":" + str(text_layout["line_starts"])
	if metrics.size() != text_units.size() or bubble.get("_font_key", "") != font_key:
		metrics = []
		var prefix: String = ""
		var row: int = -1
		for unit: Dictionary in text_units:
			if int(unit["line"]) != row:
				row = int(unit["line"])
				prefix = ""
			var width: float = font.get_string_size(str(unit["text"]), HORIZONTAL_ALIGNMENT_LEFT, -1.0, font_size).x
			var end: float = font.get_string_size(prefix + str(unit["text"]), HORIZONTAL_ALIGNMENT_LEFT, -1.0, font_size).x
			metrics.append({"x":float(text_layout["line_starts"][row]) + end - width, "width":width, "y":float(text_layout["baseline"]) + float(row) * line_height})
			prefix += str(unit["text"])
		bubble["_text_metrics"] = metrics
		bubble["_font_key"] = font_key
	for index: int in range(text_units.size()):
		var unit: Dictionary = text_units[index]
		if str(unit["text"]).strip_edges().is_empty():
			continue
		var m: Dictionary = metrics[index]
		var center: Vector2 = Vector2(float(m["x"]) + float(m["width"]) / 2.0, float(m["y"]) - float(font_size) * 0.35)
		var pose: Dictionary = TextAnimation.glyph_pose(bubble, unit, dialogue_elapsed, center, dimensions, text_completed)
		if float(pose["opacity"]) <= 0.0:
			continue
		pose = TextAnimation.fit_glyph_pose(pose, center, float(m["width"]), float(font_size), Vector2(dimensions.x, maxf(1.0, rect.size.y - padding.y * 2.0 + 7.0)))
		var point: Vector2 = center + Vector2(float(pose["dx"]), float(pose["dy"]))
		if float(m["y"]) > rect.size.y - padding.y * 2.0 + 9.0 or point.x < 0.0 or point.x > dimensions.x:
			continue
		var glyph_origin: Vector2 = rect.position + padding + point
		var animated_origin: Vector2 = bubble_center + entry_offset + ((glyph_origin - bubble_center) * entry_scale).rotated(entry_rotation)
		canvas.draw_set_transform(origin + animated_origin * factor, entry_rotation + deg_to_rad(float(pose["rotation"])), Vector2.ONE * factor * entry_scale * float(pose["scale"]))
		var ink: Color = text_layout["ink"]
		ink.a = opacity * float(pose["opacity"])
		canvas.draw_string(font, Vector2(-float(m["width"]) / 2.0, float(font_size) * 0.35), str(unit["text"]), HORIZONTAL_ALIGNMENT_LEFT, -1.0, font_size, ink)
	canvas.draw_set_transform(origin, 0.0, Vector2.ONE * factor)

func _draw() -> void:
	if _playing and not _document.is_empty():
		_draw_shot(self, _current_shot())

func _draw_shot(canvas: CanvasItem, shot: Dictionary, incoming: bool = false) -> void:
	var factor: float = minf(size.x / LOGICAL.x, size.y / LOGICAL.y)
	if factor <= 0.0:
		return
	var origin: Vector2 = (size - LOGICAL * factor) / 2.0
	var elapsed: float = 0.0 if incoming else _elapsed
	var dialogue_index: int = 0 if incoming else _dialogue_index
	var camera: Dictionary = _camera(shot, elapsed)
	var visible_bounds := Rect2(-origin / factor, size / factor)
	var frame_bounds := _background_bounds(shot, visible_bounds)
	canvas.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
	canvas.draw_rect(Rect2(Vector2.ZERO, size), Color.BLACK)
	canvas.draw_set_transform(origin + camera["offset"] * factor, 0.0, Vector2.ONE * factor * float(camera["zoom"]))
	canvas.draw_rect(frame_bounds, Color("121a18"))
	_draw_background(canvas, shot, frame_bounds, elapsed)
	for actor: Dictionary in shot["actors"]:
		if not _textures.has(actor["asset"]):
			continue
		var visual_actor: Dictionary = _motion_actor(actor, shot.id)
		var pose: Dictionary = Motion.pose(visual_actor, elapsed)
		var dimensions: Vector2 = Vector2(float(actor["width"]), float(actor["height"])) * LOGICAL
		var camera_scale: float = factor * float(camera["zoom"])
		var camera_transform: Transform2D = Transform2D(Vector2(camera_scale, 0.0), Vector2(0.0, camera_scale), origin + Vector2(camera["offset"]) * factor)
		var root: Transform2D = camera_transform * Motion.transform(visual_actor, elapsed)
		if actor.has("animation"):
			_shared.draw_actor(canvas, visual_actor, elapsed, root, float(pose.opacity), reduced_motion)
		else:
			canvas.draw_set_transform_matrix(root)
			canvas.draw_texture_rect(_textures[actor["asset"]], Rect2(Vector2.ZERO, dimensions), false, Color(1.0, 1.0, 1.0, float(pose["opacity"])))
	if not incoming:
		var effects_scale: float = factor * float(camera.zoom)
		_shared.draw_effects(canvas, Transform2D(Vector2(effects_scale, 0), Vector2(0, effects_scale), origin + Vector2(camera.offset) * factor), reduced_motion)
	canvas.draw_set_transform(origin, 0.0, Vector2.ONE * factor)
	if not hide_bubbles and elapsed >= float(shot["dialogueStart"]) and dialogue_index < shot["bubbles"].size():
		var dialogue_elapsed: float = 0.0 if incoming else _dialogue_elapsed
		_draw_bubble(canvas, shot["bubbles"][dialogue_index], shot, camera, elapsed, dialogue_elapsed, not incoming and _text_completed_at >= 0.0)
	if not incoming and not _suppress_entry_fade and shot["transition"]["type"] == "fade" and elapsed < float(shot["transition"]["duration"]):
		var opacity: float = 1.0 - elapsed / maxf(0.01, float(shot["transition"]["duration"]))
		canvas.draw_rect(frame_bounds, Color(0, 0, 0, opacity))
	if not incoming and _exit_elapsed >= 0.0 and str(shot.get("exitTransition", {}).get("type", "cut")) == "fade":
		var exit_opacity: float = minf(1.0, _exit_elapsed / maxf(0.01, float(shot["exitTransition"]["duration"])))
		canvas.draw_rect(frame_bounds, Color(0, 0, 0, exit_opacity))
	# Mask everything outside the available scenery. Actors and dialogue stay in
	# the central authored frame, while panoramic scenery may reach the sides.
	canvas.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
	var visible_screen := Rect2(origin + frame_bounds.position * factor, frame_bounds.size * factor)
	if visible_screen.position.x > 0.0:
		canvas.draw_rect(Rect2(0.0, 0.0, visible_screen.position.x, size.y), Color.BLACK)
	if visible_screen.end.x < size.x:
		canvas.draw_rect(Rect2(visible_screen.end.x, 0.0, size.x - visible_screen.end.x, size.y), Color.BLACK)
	if visible_screen.position.y > 0.0:
		canvas.draw_rect(Rect2(0.0, 0.0, size.x, visible_screen.position.y), Color.BLACK)
	if visible_screen.end.y < size.y:
		canvas.draw_rect(Rect2(0.0, visible_screen.end.y, size.x, size.y - visible_screen.end.y), Color.BLACK)
