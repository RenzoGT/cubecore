package learn

import (
	"errors"
	"strings"
)

const faces = "URFDLB"
const solved = "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB"

func notation(value string) ([]string, error) {
	moves := strings.Split(value, " ")
	if len(moves) > 40 {
		return nil, errors.New("too many moves")
	}
	for _, move := range moves {
		if len(move) < 1 || len(move) > 2 || !strings.ContainsRune(faces, rune(move[0])) ||
			(len(move) == 2 && move[1] != '\'' && move[1] != '2') {
			return nil, errors.New("invalid outer turn")
		}
	}
	return moves, nil
}

type point [3]int

// Each sticker has a cubie position and an outward normal. Their pair
// identifies its slot independently of the sticker's color.
type slot struct {
	point  point
	normal point
}

type face struct {
	axis int
	side int
	at   func(x, y int) point
}

var cubeFaces = map[byte]face{
	'U': {1, 1, func(x, y int) point { return point{x, 1, -y} }},
	'R': {0, 1, func(x, y int) point { return point{1, y, -x} }},
	'F': {2, 1, func(x, y int) point { return point{x, y, 1} }},
	'D': {1, -1, func(x, y int) point { return point{x, -1, y} }},
	'L': {0, -1, func(x, y int) point { return point{-1, y, x} }},
	'B': {2, -1, func(x, y int) point { return point{-x, y, -1} }},
}

var cubeSlots = func() [54]slot {
	var slots [54]slot
	for i := range slots {
		face := cubeFaces[faces[i/9]]
		p := face.at(i%3-1, 1-(i%9)/3)
		slots[i] = slot{p, face.at(0, 0)}
	}
	return slots
}()

func quarter(p point, axis int) point {
	a, b := (axis+1)%3, (axis+2)%3
	p[a], p[b] = p[b], -p[a]
	return p
}

func facelets(moves []string) string {
	stickers := cubeSlots
	for _, move := range moves {
		face := cubeFaces[move[0]]
		turns := 1
		if len(move) == 2 {
			if move[1] == '2' {
				turns = 2
			} else {
				turns = 3
			}
		}
		if face.side < 0 {
			turns = 4 - turns
		}
		for i, sticker := range stickers {
			if sticker.point[face.axis] != face.side {
				continue
			}
			for range turns {
				sticker.point = quarter(sticker.point, face.axis)
				sticker.normal = quarter(sticker.normal, face.axis)
			}
			stickers[i] = sticker
		}
	}
	colors := make(map[slot]byte, len(stickers))
	for i, sticker := range stickers {
		colors[sticker] = solved[i]
	}
	var state [54]byte
	for i, place := range cubeSlots {
		state[i] = colors[place]
	}
	return string(state[:])
}

func lowerLayersIntact(state string) bool {
	for i := 9; i < len(solved); i++ {
		if (solved[i] == 'D' || i%9 >= 3) && state[i] != solved[i] {
			return false
		}
	}
	return true
}
