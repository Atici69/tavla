#!/usr/bin/env python3
"""Draws the tutorial videos (public/ders/*.mp4) from scripts/lessons.json. Needs Pillow and ffmpeg."""
import json, pathlib, subprocess
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / 'scripts/lessons.json').read_text(encoding='utf-8'))
OUT = ROOT / 'public/ders'
S, FPS = 720, 24
BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
font = lambda size: ImageFont.truetype(BOLD, size)
BOARD_TOP, BOARD_H, LEFT, COL, BAR_W = 96, 450, 24, 51, 60
PIPS = {1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]}


def column_x(col):
    return LEFT + col * COL + (BAR_W if col >= 6 else 0) + COL // 2


def place(point):
    """(centre x, is_top) from white's side: points 12..23 bottom left to right, 11..0 on top."""
    return (column_x(point - 12), False) if point >= 12 else (column_x(11 - point), True)


def checker_xy(where, level, player):
    step = 40
    if where == 'bar':
        return S // 2, BOARD_TOP + (150 - level * step if player == 'black' else BOARD_H - 150 + level * step)
    if where == 'off':
        return S - 46, BOARD_TOP + (BOARD_H - 30 - level * 12 if player == 'white' else 30 + level * 12)
    x, top = place(where)
    return x, BOARD_TOP + (30 + level * step if top else BOARD_H - 30 - level * step)


def checker(draw, x, y, player, label=''):
    fill, edge, ink = ('#fff6e0', '#b8985f', '#2a170c') if player == 'white' else ('#2b2b2b', '#c9922f', '#ffffff')
    draw.ellipse([x - 20, y - 20, x + 20, y + 20], fill=fill, outline=edge, width=4)
    if label:
        draw.text((x, y), label, font=font(17), fill=ink, anchor='mm')


def wrap(draw, text, f, width):
    lines = ['']
    for word in text.split():
        trial = (lines[-1] + ' ' + word).strip()
        if draw.textlength(trial, font=f) > width and lines[-1]:
            lines.append(word)
        else:
            lines[-1] = trial
    return lines


def frame(title, scene, board, moving=None):
    img = Image.new('RGB', (S, S), '#fff0cf')
    d = ImageDraw.Draw(img)
    d.text((S // 2, 48), title, font=font(34), fill='#9a4f0c', anchor='mm')
    right = column_x(11) + COL // 2
    d.rounded_rectangle([LEFT - 12, BOARD_TOP - 12, right + 12, BOARD_TOP + BOARD_H + 12], 16, fill='#c4813f')
    d.rectangle([LEFT, BOARD_TOP, right, BOARD_TOP + BOARD_H], fill='#2fa37c')
    d.rectangle([S // 2 - 0, BOARD_TOP, S // 2, BOARD_TOP], fill='#a8672f')
    bar_left = LEFT + 6 * COL
    d.rectangle([bar_left, BOARD_TOP, bar_left + BAR_W, BOARD_TOP + BOARD_H], fill='#a8672f')
    marked = scene.get('mark', [])
    for point in range(24):
        x, top = place(point)
        base = BOARD_TOP if top else BOARD_TOP + BOARD_H
        tip = base + (180 if top else -180)
        if point in marked:
            d.rectangle([x - 24, min(base, tip + 20), x + 24, max(base, tip - 20)], outline='#ffe14d', width=5)
        d.polygon([(x - 21, base), (x + 21, base), (x, tip)], fill='#ffedbd' if point % 2 == 0 else '#e8603c')
    mid_x = bar_left + BAR_W // 2
    stacks = {**{i: board['points'][i] for i in range(24)}}
    for point, (player, count) in stacks.items():
        for level in range(min(count, 5)):
            checker(d, *checker_xy(point, level, player), player, str(count) if level == 4 and count > 5 else '')
    for player in ('white', 'black'):
        for level in range(board['bar'][player]):
            x, y = checker_xy('bar', level, player)
            checker(d, mid_x, y, player)
        for level in range(board['off'][player]):
            x, y = checker_xy('off', level, player)
            d.rounded_rectangle([x - 18, y - 5, x + 18, y + 5], 4, fill='#fff6e0' if player == 'white' else '#2b2b2b', outline='#b8985f')
    for i, value in enumerate(scene.get('dice', [])):
        cx, cy = 190 + i * 64, BOARD_TOP + BOARD_H // 2
        d.rounded_rectangle([cx - 27, cy - 27, cx + 27, cy + 27], 10, fill='#ffffff', outline='#d9a55c', width=2)
        for pip in PIPS[value]:
            px, py = cx + (pip % 3 - 1) * 14, cy + (pip // 3 - 1) * 14
            d.ellipse([px - 5, py - 5, px + 5, py + 5], fill='#2a170c')
    if moving:
        checker(d, *moving)
    f = font(25)
    lines = wrap(d, scene['text'], f, S - 48)
    assert len(lines) <= 4, scene['text']
    for i, line in enumerate(lines):
        d.text((S // 2, 590 + i * 34), line, font=f, fill='#3b2416', anchor='mm')
    return img


def position(scene):
    points = {i: [None, 0] for i in range(24)}
    for player in ('white', 'black'):
        for point, count in scene.get(player, {}).items():
            points[int(point)] = [player, count]
    return {'points': points, 'bar': {'white': 0, 'black': 0, **scene.get('bar', {})},
            'off': {'white': 0, 'black': 0, **scene.get('off', {})}}


def take(board, where, player):
    if where == 'bar':
        board['bar'][player] -= 1
        return checker_xy('bar', board['bar'][player], player)
    board['points'][where][1] -= 1
    xy = checker_xy(where, min(board['points'][where][1], 4), player)
    if board['points'][where][1] == 0:
        board['points'][where] = [None, 0]
    return xy


def animate(write, title, scene, board, player, where, target):
    start = take(board, where, player)
    hit = None
    if target == 'off':
        end = checker_xy('off', board['off'][player], player)
    else:
        owner, count = board['points'][target]
        hit = owner if owner and owner != player else None
        end = checker_xy(target, 0 if hit else min(count, 4), player)
    for i in range(1, FPS + 1):
        t = i / FPS
        t = t * t * (3 - 2 * t)
        xy = (start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t, player)
        write(frame(title, scene, board, xy))
    if hit:
        board['points'][target] = [None, 0]
        board['bar'][hit] += 1
    if target == 'off':
        board['off'][player] += 1
    else:
        board['points'][target] = [player, board['points'][target][1] + 1]
    for _ in range(FPS // 2):
        write(frame(title, scene, board))


for lesson in DATA:
    target = OUT / f"{lesson['id']}.mp4"
    ffmpeg = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{S}x{S}',
                               '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26',
                               '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(target)], stdin=subprocess.PIPE)
    write = lambda image: ffmpeg.stdin.write(image.tobytes())
    board = None
    for index, scene in enumerate(lesson['scenes']):
        if 'white' in scene or 'black' in scene:
            board = position(scene)
        still = frame(lesson['title'], scene, board)
        if index == 0:
            still.save(OUT / f"{lesson['id']}.jpg", quality=82)
        for _ in range(int(FPS * max(3.5, len(scene['text']) / 15))):
            write(still)
        for where, to in scene.get('moves', []):
            animate(write, lesson['title'], scene, board, scene.get('player', 'white'), where, to)
        if scene.get('moves'):
            for _ in range(FPS):
                write(frame(lesson['title'], scene, board))
    ffmpeg.stdin.close()
    assert ffmpeg.wait() == 0
    print(target.name, f'{target.stat().st_size // 1024} KB')
