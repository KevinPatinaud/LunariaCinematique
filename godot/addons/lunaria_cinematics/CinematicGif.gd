extends RefCounted
## GIF89a raster decoder. Keeps a composited image, its first frame for
## inexpensive repetition, and the rectangle required by disposal mode 3.

const MAX_BYTES := 40 * 1024 * 1024
const MAX_SIDE := 8192
const MAX_PIXELS := 16777216

class Frame:
	var rect: Rect2i
	var colors: PackedInt64Array
	var blocks: int
	var code_size: int
	var transparent: int
	var disposal: int
	var interlaced: bool
	var end_ms: int

var dimensions := Vector2i.ZERO
var _bytes: PackedByteArray
var _frames: Array[Frame] = []
var _repetitions := 1
var _background := Color.TRANSPARENT
var _initial := Color.TRANSPARENT
var _surface: Image
var _restore: Image
var _first_pixels: PackedByteArray
var _first_restore: Image
var _composited := -1
var _texture: ImageTexture
var _texture_index := -1
var _preload_task := -1

func open(bytes: PackedByteArray) -> bool:
	wait_preload()
	_bytes = bytes
	_frames.clear()
	_reset()
	if bytes.size() < 14 or bytes.size() > MAX_BYTES:
		return false
	if bytes.slice(0, 6).get_string_from_ascii() not in ["GIF87a", "GIF89a"]:
		return false
	dimensions = Vector2i(bytes.decode_u16(6), bytes.decode_u16(8))
	if not _valid_size(dimensions):
		return false
	var position := 13
	var global_colors := PackedInt64Array()
	if (bytes[10] & 0x80) != 0:
		var count := 2 << (bytes[10] & 7)
		global_colors = _color_table(position, count)
		position += count * 3
		if global_colors.size() <= bytes[11]:
			return false
		var background_index := 13 + int(bytes[11]) * 3
		_background = Color8(bytes[background_index], bytes[background_index + 1], bytes[background_index + 2])
	var delay := 100
	var disposal := 0
	var transparent := -1
	var total := 0
	while position < bytes.size():
		var marker := int(bytes[position])
		position += 1
		match marker:
			0x3b:
				if _frames.is_empty():
					return false
				_initial = _background if _frames[0].transparent < 0 else Color.TRANSPARENT
				_surface = Image.create_empty(dimensions.x, dimensions.y, false, Image.FORMAT_RGBA8)
				_surface.fill(_initial)
				return true
			0x21:
				if position >= bytes.size():
					return false
				var label := int(bytes[position])
				position += 1
				if label == 0xf9:
					if position + 5 >= bytes.size() or bytes[position] != 4 or bytes[position + 5] != 0:
						return false
					var flags := int(bytes[position + 1])
					var hundredths := bytes.decode_u16(position + 2)
					delay = 100 if hundredths < 2 else hundredths * 10
					disposal = (flags >> 2) & 7
					transparent = int(bytes[position + 4]) if (flags & 1) != 0 else -1
					position += 6
					continue
				if label == 0xff and position + 16 <= bytes.size() and bytes[position] == 11:
					var application := bytes.slice(position + 1, position + 12).get_string_from_ascii()
					if application in ["NETSCAPE2.0", "ANIMEXTS1.0"] and bytes[position + 12] >= 3 and bytes[position + 13] == 1:
						var repeat := bytes.decode_u16(position + 14)
						_repetitions = repeat + 1 if repeat != 0 else 0
				position = _skip_blocks(position)
				if position < 0:
					return false
				if label == 0x01: # Plain text consumes its graphic control block.
					delay = 100
					disposal = 0
					transparent = -1
			0x2c:
				if position + 9 > bytes.size():
					return false
				var frame := Frame.new()
				frame.rect = Rect2i(bytes.decode_u16(position), bytes.decode_u16(position + 2),
					bytes.decode_u16(position + 4), bytes.decode_u16(position + 6))
				if not _valid_size(frame.rect.size) or not Rect2i(Vector2i.ZERO, dimensions).encloses(frame.rect):
					return false
				var flags := int(bytes[position + 8])
				position += 9
				frame.colors = global_colors
				if (flags & 0x80) != 0:
					var count := 2 << (flags & 7)
					frame.colors = _color_table(position, count)
					position += count * 3
				if frame.colors.is_empty() or position >= bytes.size():
					return false
				frame.code_size = int(bytes[position])
				if frame.code_size < 2 or frame.code_size > 8:
					return false
				frame.blocks = position + 1
				position = _skip_blocks(frame.blocks)
				if position < 0:
					return false
				frame.transparent = transparent
				frame.disposal = disposal
				frame.interlaced = (flags & 0x40) != 0
				total += delay
				frame.end_ms = total
				_frames.append(frame)
				delay = 100
				disposal = 0
				transparent = -1
			_:
				return false
	return false

func _reset() -> void:
	dimensions = Vector2i.ZERO
	_repetitions = 1
	_background = Color.TRANSPARENT
	_initial = Color.TRANSPARENT
	_surface = null
	_restore = null
	_first_pixels.clear()
	_first_restore = null
	_composited = -1
	_texture = null
	_texture_index = -1

func _valid_size(size: Vector2i) -> bool:
	return size.x > 0 and size.y > 0 and size.x <= MAX_SIDE and size.y <= MAX_SIDE and size.x * size.y <= MAX_PIXELS

func _color_table(position: int, count: int) -> PackedInt64Array:
	var result := PackedInt64Array()
	if position + count * 3 > _bytes.size():
		return result
	result.resize(count)
	for color: int in range(count):
		var source := position + color * 3
		result[color] = int(_bytes[source]) | int(_bytes[source + 1]) << 8 | int(_bytes[source + 2]) << 16 | 0xff000000
	return result

func _skip_blocks(position: int) -> int:
	while position < _bytes.size():
		var length := int(_bytes[position])
		position += 1
		if length == 0:
			return position
		position += length
	return -1

func frame_at(elapsed: float) -> int:
	var last := _frames.size() - 1
	var duration := _frames[last].end_ms
	var milliseconds := maxf(0.0, elapsed * 1000.0)
	if _repetitions > 0 and milliseconds >= duration * _repetitions:
		return last
	var phase := fposmod(milliseconds, float(duration))
	var first := 0
	while first < last:
		@warning_ignore("integer_division")
		var middle := (first + last) / 2
		if phase < _frames[middle].end_ms:
			last = middle
		else:
			first = middle + 1
	return first

func texture_at(elapsed: float) -> ImageTexture:
	if _surface == null:
		return null
	wait_preload()
	var index := frame_at(elapsed)
	if index == _texture_index:
		return _texture
	if not _compose(index):
		return null
	if _texture == null:
		_texture = ImageTexture.create_from_image(_surface)
	else:
		_texture.update(_surface)
	_texture_index = index
	return _texture

func preload_first_frame() -> void:
	# Worker owns the Image only. The main thread creates and updates Texture2D.
	_preload_task = WorkerThreadPool.add_task(_compose.bind(0), false, "Lunaria GIF first frame")

func wait_preload() -> void:
	if _preload_task >= 0:
		WorkerThreadPool.wait_for_task_completion(_preload_task)
		_preload_task = -1

func _compose(index: int) -> bool:
	if index < _composited:
		_surface.set_data(dimensions.x, dimensions.y, false, Image.FORMAT_RGBA8, _first_pixels)
		_restore = _first_restore
		_composited = 0
	for next: int in range(_composited + 1, index + 1):
		var frame := _frames[next]
		var patch := _decode_image(frame)
		if patch == null:
			return false
		if _composited >= 0:
			var previous := _frames[_composited]
			match previous.disposal:
				2:
					_surface.fill_rect(previous.rect, _background if previous.transparent < 0 else Color.TRANSPARENT)
				3:
					if _restore != null:
						_surface.blit_rect(_restore, Rect2i(Vector2i.ZERO, previous.rect.size), previous.rect.position)
		_restore = _surface.get_region(frame.rect) if frame.disposal == 3 else null
		var area := Rect2i(Vector2i.ZERO, frame.rect.size)
		if frame.transparent >= 0:
			_surface.blend_rect(patch, area, frame.rect.position)
		else:
			_surface.blit_rect(patch, area, frame.rect.position)
		_composited = next
		if next == 0:
			_first_pixels = _surface.get_data()
			_first_restore = _restore
	return true

func _decode_image(frame: Frame) -> Image:
	var size := frame.rect.size
	var pixels := _decode_indices(frame.blocks, frame.code_size, size.x * size.y)
	if pixels.is_empty():
		return null
	var colors := frame.colors
	var transparent := frame.transparent
	var rgba := PackedByteArray()
	rgba.resize(pixels.size() * 4)
	if frame.interlaced:
		var source := 0
		for pass_index: int in range(4):
			for row: int in range([0, 4, 2, 1][pass_index], size.y, [8, 8, 4, 2][pass_index]):
				for column: int in range(size.x):
					var color := int(pixels[source])
					if color >= colors.size():
						return null
					rgba.encode_u32((row * size.x + column) * 4, 0 if color == transparent else colors[color])
					source += 1
	else:
		for pixel: int in range(pixels.size()):
			var color := int(pixels[pixel])
			if color >= colors.size():
				return null
			rgba.encode_u32(pixel * 4, 0 if color == transparent else colors[color])
	return Image.create_from_data(size.x, size.y, false, Image.FORMAT_RGBA8, rgba)

func _decode_indices(position: int, minimum: int, count: int) -> PackedByteArray:
	var pixels := PackedByteArray()
	pixels.resize(count)
	var prefixes := PackedInt32Array()
	prefixes.resize(4096)
	var suffixes := PackedByteArray()
	suffixes.resize(4096)
	var stack := PackedByteArray()
	stack.resize(4096)
	var clear := 1 << minimum
	var stop := clear + 1
	var next_code := stop + 1
	var code_size := minimum + 1
	var previous := -1
	var first := 0
	var written := 0
	var bits := 0
	var accumulator := 0
	var remaining := 0
	while true:
		while bits < code_size:
			if remaining == 0:
				if position >= _bytes.size():
					return PackedByteArray()
				remaining = int(_bytes[position])
				position += 1
				if remaining == 0 or position + remaining > _bytes.size():
					return PackedByteArray()
			accumulator |= int(_bytes[position]) << bits
			position += 1
			remaining -= 1
			bits += 8
		var code := accumulator & ((1 << code_size) - 1)
		accumulator >>= code_size
		bits -= code_size
		if code == clear:
			code_size = minimum + 1
			next_code = stop + 1
			previous = -1
			continue
		if code == stop:
			return pixels if written == count else PackedByteArray()
		if code > next_code or (previous < 0 and code >= clear):
			return PackedByteArray()
		var original := code
		var length := 0
		if code == next_code:
			stack[0] = first
			length = 1
			code = previous
		while code >= clear:
			if code <= stop or code >= next_code or length >= stack.size() - 1:
				return PackedByteArray()
			stack[length] = suffixes[code]
			length += 1
			code = prefixes[code]
		first = code
		if written + length >= count:
			return PackedByteArray()
		pixels[written] = first
		written += 1
		while length > 0:
			length -= 1
			pixels[written] = stack[length]
			written += 1
		if previous >= 0 and next_code < prefixes.size():
			prefixes[next_code] = previous
			suffixes[next_code] = first
			next_code += 1
			if next_code == 1 << code_size and code_size < 12:
				code_size += 1
		previous = original
	return PackedByteArray()
