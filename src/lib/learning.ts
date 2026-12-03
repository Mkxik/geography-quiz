/**
 * Leitner boxes for the learning mode: 0 = new / forgotten, MASTERED_BOX and up = mastered.
 * "Knew it" moves a flag one box up, "Again" sends it back to box 0. Stored per browser only.
 */
export const MASTERED_BOX = 3
const MAX_BOX = 5
const KEY = 'gq:learn:v1'

export type Boxes = Record<string, number>

export function loadBoxes(): Boxes {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Boxes
  } catch {
    return {}
  }
}

export function saveBoxes(boxes: Boxes) {
  try {
    localStorage.setItem(KEY, JSON.stringify(boxes))
  } catch {
    // Private mode or storage full: progress just lasts for this session.
  }
}

export function promote(boxes: Boxes, id: string): Boxes {
  return { ...boxes, [id]: Math.min(MAX_BOX, (boxes[id] ?? 0) + 1) }
}

export function demote(boxes: Boxes, id: string): Boxes {
  return { ...boxes, [id]: 0 }
}
