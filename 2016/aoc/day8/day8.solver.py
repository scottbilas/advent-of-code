#!/usr/bin/env python

def getinput(): return open('day8.input.txt').read().splitlines()

import re, pytesseract
from PIL import Image, ImageFilter, ImageOps

def solve(cx, cy, instrs):
    grid = [['.'] * cx for _ in range(cy)]
    for instr in instrs:
        nums = [int(v) for v in re.findall('\d+', instr)]
        if 'rect' in instr:
            w, h = nums
            for y in range(h):
                for x in range(w):
                    grid[y][x] = '#'
        elif 'column' in instr:
            x, step = nums
            copy = [grid[y][x] for y in range(cy)]
            for y in range(cy):
                grid[y][x] = copy[(y - step) % cy]
        elif 'row' in instr:
            y, step = nums
            copy = [grid[y][x] for x in range(cx)]
            for x in range(cx):
                grid[y][x] = copy[(x - step) % cx]
    return grid


### PART 1

def solve1(cx, cy, instrs):
    return sum(sum(1 for x in y if x == '#') for y in solve(cx, cy, instrs))

# samples

assert solve1(7, 3, [
    'rect 3x2',
    'rotate column x=1 by 1',
    'rotate row y=0 by 4',
    'rotate column x=1 by 1',
    ]) == 6

# problem

s1 = solve1(50, 6, getinput())
print(s1)
assert s1 == 119


### PART 2

def solve2(cx, cy, instrs):
    grid = solve(cx, cy, instrs)

    # render black on white, which tesseract likes better
    img = Image.frombytes('L', (cx, cy), bytes(
        (255 if grid[y][x] == '.' else 0) for y in range(cy) for x in range(cx)))

    # tesseract also needs bigger text and a border. scaling up with hard pixel edges and then
    # blurring reads much more reliably than a straight bicubic resize (which read Z as 2 on
    # tesseract 5); this sits in the middle of a range of scale/border settings that all work.
    scale = 10
    img = img.resize((cx * scale, cy * scale), Image.NEAREST).filter(ImageFilter.GaussianBlur(scale / 3))
    img = ImageOps.expand(img, 20, 255)

    # one word, capital letters only
    return pytesseract.image_to_string(img, config='--psm 8 -c tessedit_char_whitelist=ABCDEFGHIJKLMNOPQRSTUVWXYZ').strip()

s2 = solve2(50, 6, getinput())
print(s2)
assert s2 == 'ZFHFSFOGPO'
