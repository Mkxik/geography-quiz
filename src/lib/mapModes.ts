export type MapMode = 'flag' | 'flag-name' | 'name'

export const MAP_MODES: { value: MapMode; label: string; hint: string }[] = [
  { value: 'flag', label: '🏳️ Flag → map', hint: 'See a flag, find the place on the globe.' },
  { value: 'flag-name', label: '🏳️ Flag → name + map', hint: 'Name the flag first, then find it on the globe.' },
  { value: 'name', label: '🔤 Name → map', hint: 'See a name, find the place on the globe.' },
]
