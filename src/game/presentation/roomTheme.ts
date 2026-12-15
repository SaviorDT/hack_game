/** Visual-only themes. Unknown/editor-created rooms retain the original dungeon. */
export const ROOM_THEMES = {
  dungeon: {
    floor: 0x26343d, stones: [0x2b3d47, 0x30424a, 0x293b43, 0x34464c, 0x2e3e48],
    rim: 0x354652, wallTop: 0x52636a, wallFace: 0x3c4d58, highlight: 0x829091,
    accent: 0x42594b, trim: 0x668084, tileWidth: 96, tileHeight: 62,
  },
  training: {
    floor: 0x25363b, stones: [0x304449, 0x32474a, 0x2e4146, 0x35494c, 0x304247],
    rim: 0x3c5054, wallTop: 0x596d6c, wallFace: 0x3e5356, highlight: 0x859a92,
    accent: 0x315e5b, trim: 0x83a89a, tileWidth: 112, tileHeight: 76,
  },
  storage: {
    floor: 0x292523, stones: [0x493a2e, 0x42362b, 0x47392d, 0x4e3e30, 0x44372d],
    rim: 0x4b433b, wallTop: 0x655b4d, wallFace: 0x49433a, highlight: 0x95836a,
    accent: 0x5b4932, trim: 0xa58b5e, tileWidth: 192, tileHeight: 40,
  },
  arena: {
    floor: 0x201f29, stones: [0x302d38, 0x34303b, 0x2e2c36, 0x38313c, 0x312c37],
    rim: 0x51434a, wallTop: 0x66535a, wallFace: 0x43363f, highlight: 0x9c8272,
    accent: 0x672e3e, trim: 0xb29460, tileWidth: 144, tileHeight: 104,
  },
} as const

export type RoomThemeName = keyof typeof ROOM_THEMES

export function roomThemeName(roomId: string | null | undefined): RoomThemeName {
  if (roomId === 'arena') return 'arena'
  if (roomId === 'storage') return 'storage'
  if (roomId?.startsWith('tutorial') || ['surround', 'fetch', 'pierce', 'lame_pierce', 'swarm', 'nest', 'reflect', 'wheel'].includes(roomId ?? '')) return 'training'
  return 'dungeon'
}
