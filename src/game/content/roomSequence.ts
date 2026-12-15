export const ACTIVE_ROOM_IDS: readonly string[] = [
  "tutorial1",
  "tutorial2",
  "lame_pierce",
  "gap",
  "pierce",
  "fetch",
  "surround",
  "swarm",
  "nest",
  "yard",
  "reflect",
  "gate",
  "...",
  "arena",
]

export const UNUSED_ROOM_IDS: readonly string[] = [
  "unused_tut4",
  "tutorial4",
  "tutorial3",
  "wheel",
  "room",
  "storage",
  "lane",
  "volley",
]

export const ROOM_CONTENT_SNAPSHOT: Readonly<Record<string, unknown>> = {
  "tutorial1": {
    "id": "tutorial1",
    "hint": "Move with WASD. Walk over the dagger to pick it up, then press J to stab. Defeat the training dummy to open the exit, then walk into it.",
    "goal": "Defeat the dummy, then walk into the exit.",
    "objects": [
      {
        "id": "player",
        "role": "player",
        "name": "hacker",
        "x": 250,
        "y": 420,
        "displayWidth": 94,
        "displayHeight": 94,
        "scaleX": 0.53,
        "scaleY": 0.53,
        "speed": {
          "acceleration": 40000,
          "frictionAcceleration": 6000,
          "turnaroundAcceleration": 6000,
          "maxSpeed": 500,
          "movementMode": "acceleration"
        },
        "maxHealth": 5,
        "colliderWidth": 50,
        "colliderHeight": 71
      },
      {
        "id": "tutorial1dagger",
        "role": "weapon",
        "name": "dagger",
        "x": 640,
        "y": 560,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "dummy",
        "role": "object",
        "name": "dummy",
        "kind": "dummy",
        "x": 1250,
        "y": 420,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "maxHealth": 1.5,
        "colliderWidth": 110,
        "colliderHeight": 160,
        "mass": 1000
      }
    ],
    "exit": {
      "targetRoomId": "tutorial2",
      "label": "next",
      "requires": {
        "kind": "defeat",
        "objectIds": [
          "dummy"
        ]
      },
      "endsGame": false
    }
  },
  "tutorial2": {
    "id": "tutorial2",
    "hint": "type: acc dagger guard",
    "goal": "Defeat the guard. Try throwing the dagger with acc.",
    "objects": [
      {
        "id": "tutorial2dagger",
        "role": "weapon",
        "name": "dagger",
        "x": 420,
        "y": 600,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "sentry",
        "role": "enemy",
        "name": "guard",
        "strikeDamage": 5,
        "x": 1500,
        "y": 420,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 150,
        "maxHealth": 1.5,
        "colliderWidth": 110,
        "colliderHeight": 160
      }
    ],
    "exit": {
      "targetRoomId": "lame_pierce",
      "label": "next",
      "requires": {
        "kind": "defeat",
        "objectIds": [
          "sentry"
        ]
      },
      "endsGame": false
    }
  },
  "lame_pierce": {
    "id": "lame_pierce",
    "goal": "Defeat all three dummies.",
    "objects": [
      {
        "id": "player",
        "role": "player",
        "name": "hacker",
        "x": 250,
        "y": 420,
        "displayWidth": 94,
        "displayHeight": 94,
        "scaleX": 0.53,
        "scaleY": 0.53,
        "speed": {
          "acceleration": 40000,
          "frictionAcceleration": 6000,
          "turnaroundAcceleration": 6000,
          "maxSpeed": 500,
          "movementMode": "acceleration"
        },
        "maxHealth": 5,
        "colliderWidth": 50,
        "colliderHeight": 71
      },
      {
        "id": "lamepiercedummy1",
        "role": "object",
        "name": "dummy1",
        "kind": "dummy",
        "meleeImmune": true,
        "x": 820,
        "y": 420,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "lamepiercedummy2",
        "role": "object",
        "name": "dummy2",
        "kind": "dummy",
        "meleeImmune": true,
        "x": 1060,
        "y": 420,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "lamepiercedummy3",
        "role": "object",
        "name": "dummy3",
        "kind": "dummy",
        "meleeImmune": true,
        "x": 1300,
        "y": 420,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "lamepiercedagger",
        "role": "weapon",
        "name": "dagger",
        "x": 1600,
        "y": 420,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      }
    ],
    "exit": {
      "targetRoomId": "gap",
      "label": "next",
      "requires": {
        "kind": "defeat",
        "objectIds": [
          "lamepiercedummy1",
          "lamepiercedummy2",
          "lamepiercedummy3"
        ]
      },
      "endsGame": false
    }
  },
  "gap": {
    "id": "gap",
    "goal": "Get across the gap.",
    "objects": [
      {
        "id": "gapguard1",
        "role": "enemy",
        "name": "guard_a",
        "x": 780,
        "y": 160,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 180,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "gapguard2",
        "role": "enemy",
        "name": "guard_b",
        "x": 780,
        "y": 620,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 180,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "gapguard3",
        "role": "enemy",
        "name": "guard_c",
        "x": 960,
        "y": 160,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 180,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "gapguard4",
        "role": "enemy",
        "name": "guard_d",
        "x": 960,
        "y": 620,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 180,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "gapguard5",
        "role": "enemy",
        "name": "guard_e",
        "x": 1140,
        "y": 160,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 180,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "gapguard6",
        "role": "enemy",
        "name": "guard_f",
        "x": 1140,
        "y": 620,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 180,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      }
    ],
    "walls": [
      {
        "x": 650,
        "y": 190,
        "width": 60,
        "height": 220
      },
      {
        "x": 650,
        "y": 565,
        "width": 60,
        "height": 270
      },
      {
        "x": 1270,
        "y": 190,
        "width": 60,
        "height": 220
      },
      {
        "x": 1270,
        "y": 565,
        "width": 60,
        "height": 270
      }
    ],
    "exit": {
      "targetRoomId": "pierce",
      "label": "next",
      "endsGame": false
    }
  },
  "pierce": {
    "id": "pierce",
    "goal": "Defeat all the dummies.",
    "objects": [
      {
        "id": "piercedummy1",
        "role": "object",
        "name": "dummy1",
        "kind": "dummy",
        "meleeImmune": true,
        "x": 820,
        "y": 420,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "piercedummy2",
        "role": "object",
        "name": "dummy2",
        "kind": "dummy",
        "meleeImmune": true,
        "x": 1060,
        "y": 420,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "piercedummy3",
        "role": "object",
        "name": "dummy3",
        "kind": "dummy",
        "meleeImmune": true,
        "x": 1300,
        "y": 420,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "piercedagger",
        "role": "weapon",
        "name": "dagger",
        "x": 1600,
        "y": 420,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "pierceambushdummy",
        "role": "object",
        "name": "dummy4",
        "kind": "dummy",
        "meleeImmune": true,
        "ambush": {
          "behindPlayer": true,
          "afterCatch": true,
          "order": 0,
          "triggerId": "player"
        },
        "x": 160,
        "y": 420,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "maxHealth": 1,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "pierceguard1",
        "role": "enemy",
        "name": "guard_a",
        "ambush": {
          "afterCatch": true,
          "order": 1,
          "triggerId": "player"
        },
        "x": 1370,
        "y": 177,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 225,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "pierceguard2",
        "role": "enemy",
        "name": "guard_b",
        "ambush": {
          "afterCatch": true,
          "order": 1,
          "triggerId": "player"
        },
        "x": 1527,
        "y": 168,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 225,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "pierceguard3",
        "role": "enemy",
        "name": "guard_c",
        "ambush": {
          "afterCatch": true,
          "order": 1,
          "triggerId": "player"
        },
        "x": 1705,
        "y": 167,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 225,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      }
    ],
    "exit": {
      "targetRoomId": "fetch",
      "label": "next",
      "requires": {
        "kind": "defeat",
        "objectIds": [
          "piercedummy1",
          "piercedummy2",
          "piercedummy3",
          "pierceambushdummy"
        ]
      },
      "endsGame": false
    }
  },
  "fetch": {
    "id": "fetch",
    "goal": "Get the boulder onto the plate.",
    "objects": [
      {
        "id": "fetchboulder",
        "role": "object",
        "name": "boulder",
        "x": 1450,
        "y": 560,
        "displayWidth": 154,
        "displayHeight": 154,
        "scaleX": 1.28,
        "scaleY": 1.28,
        "colliderWidth": 128,
        "colliderHeight": 128,
        "colliderShape": "circle",
        "mass": 100
      },
      {
        "id": "fetchplate",
        "role": "object",
        "name": "plate",
        "kind": "plate",
        "x": 300,
        "y": 300,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      }
    ],
    "walls": [
      {
        "x": 930,
        "y": 260,
        "width": 60,
        "height": 360
      }
    ],
    "exit": {
      "targetRoomId": "surround",
      "label": "next",
      "requires": {
        "kind": "pressed",
        "plateIds": [
          "fetchplate"
        ]
      },
      "endsGame": false
    }
  },
  "surround": {
    "id": "surround",
    "goal": "Defeat the guard, then get out.",
    "objects": [
      {
        "id": "surrounddagger",
        "role": "weapon",
        "name": "dagger",
        "x": 120,
        "y": 618,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "surroundsentry",
        "role": "enemy",
        "name": "guard",
        "strikeDamage": 5,
        "x": 1509,
        "y": 592,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 100,
        "maxHealth": 1.5,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "surroundtop",
        "role": "enemy",
        "name": "guard_a",
        "strikeDamage": 5,
        "ambush": {
          "wall": "top",
          "order": 0,
          "triggerId": "surroundsentry"
        },
        "x": 250,
        "y": 160,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 100,
        "maxHealth": 1.5,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "surroundleft",
        "role": "enemy",
        "name": "guard_b",
        "strikeDamage": 5,
        "ambush": {
          "wall": "left",
          "order": 1,
          "triggerId": "surroundsentry"
        },
        "x": 151,
        "y": 420,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 100,
        "maxHealth": 1.5,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "surroundbottom",
        "role": "enemy",
        "name": "guard_c",
        "strikeDamage": 5,
        "ambush": {
          "wall": "bottom",
          "order": 2,
          "triggerId": "surroundsentry"
        },
        "x": 191,
        "y": 622,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 100,
        "maxHealth": 1.5,
        "colliderWidth": 110,
        "colliderHeight": 160
      }
    ],
    "exit": {
      "targetRoomId": "swarm",
      "label": "next",
      "requires": {
        "kind": "defeat",
        "objectIds": [
          "surroundsentry"
        ]
      },
      "endsGame": false
    }
  },
  "swarm": {
    "id": "swarm",
    "hint": "try: acc dagger* hacker",
    "goal": "Defeat all three dummies.",
    "objects": [
      {
        "id": "swarmdummy1",
        "role": "object",
        "name": "dummy1",
        "kind": "dummy",
        "x": 1440,
        "y": 320,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "swarmknife1",
        "role": "weapon",
        "name": "dagger1",
        "x": 1620,
        "y": 320,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "swarmdummy2",
        "role": "object",
        "name": "dummy2",
        "kind": "dummy",
        "x": 1440,
        "y": 460,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "swarmknife2",
        "role": "weapon",
        "name": "dagger2",
        "x": 1620,
        "y": 460,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "swarmdummy3",
        "role": "object",
        "name": "dummy3",
        "kind": "dummy",
        "x": 1440,
        "y": 600,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "swarmknife3",
        "role": "weapon",
        "name": "dagger3",
        "x": 1620,
        "y": 600,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "swarmrat",
        "role": "enemy",
        "name": "rat",
        "kind": "rat",
        "strikeDamage": 1,
        "x": 908,
        "y": 586,
        "displayWidth": 48,
        "displayHeight": 48,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 260,
        "maxHealth": 1,
        "colliderWidth": 23,
        "colliderHeight": 16,
        "drag": 3,
        "restitution": 0
      }
    ],
    "exit": {
      "targetRoomId": "nest",
      "label": "next",
      "requires": {
        "kind": "defeat",
        "objectIds": [
          "swarmdummy1",
          "swarmdummy2",
          "swarmdummy3"
        ]
      },
      "endsGame": false
    }
  },
  "nest": {
    "id": "nest",
    "goal": "Defeat all six rats.",
    "objects": [
      {
        "id": "nestdagger",
        "role": "weapon",
        "name": "dagger",
        "x": 420,
        "y": 420,
        "displayWidth": 64,
        "displayHeight": 64,
        "scaleX": 0.89,
        "scaleY": 0.89,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "nestplatea",
        "role": "object",
        "name": "a",
        "kind": "plate",
        "x": 1319,
        "y": 412,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      },
      {
        "id": "nestrat1",
        "role": "enemy",
        "name": "rat1",
        "kind": "rat",
        "strikeDamage": 1,
        "x": 1150,
        "y": 260,
        "displayWidth": 48,
        "displayHeight": 48,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 260,
        "maxHealth": 1,
        "colliderWidth": 23,
        "colliderHeight": 16,
        "drag": 3,
        "restitution": 0
      },
      {
        "id": "nestrat2",
        "role": "enemy",
        "name": "rat2",
        "kind": "rat",
        "strikeDamage": 1,
        "x": 1399,
        "y": 237,
        "displayWidth": 48,
        "displayHeight": 48,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 260,
        "maxHealth": 1,
        "colliderWidth": 23,
        "colliderHeight": 16,
        "drag": 3,
        "restitution": 0
      },
      {
        "id": "nestrat3",
        "role": "enemy",
        "name": "rat3",
        "kind": "rat",
        "strikeDamage": 1,
        "x": 1650,
        "y": 240,
        "displayWidth": 48,
        "displayHeight": 48,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 260,
        "maxHealth": 1,
        "colliderWidth": 23,
        "colliderHeight": 16,
        "drag": 3,
        "restitution": 0
      },
      {
        "id": "nestrat4",
        "role": "enemy",
        "name": "rat4",
        "kind": "rat",
        "strikeDamage": 1,
        "x": 1150,
        "y": 580,
        "displayWidth": 48,
        "displayHeight": 48,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 260,
        "maxHealth": 1,
        "colliderWidth": 23,
        "colliderHeight": 16,
        "drag": 3,
        "restitution": 0
      },
      {
        "id": "nestrat5",
        "role": "enemy",
        "name": "rat5",
        "kind": "rat",
        "strikeDamage": 1,
        "x": 1404,
        "y": 582,
        "displayWidth": 48,
        "displayHeight": 48,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 260,
        "maxHealth": 1,
        "colliderWidth": 23,
        "colliderHeight": 16,
        "drag": 3,
        "restitution": 0
      },
      {
        "id": "nestrat6",
        "role": "enemy",
        "name": "rat6",
        "kind": "rat",
        "strikeDamage": 1,
        "x": 1650,
        "y": 600,
        "displayWidth": 48,
        "displayHeight": 48,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 260,
        "maxHealth": 1,
        "colliderWidth": 23,
        "colliderHeight": 16,
        "drag": 3,
        "restitution": 0
      }
    ],
    "exit": {
      "targetRoomId": "yard",
      "label": "next",
      "requires": {
        "kind": "defeat",
        "objectIds": [
          "nestrat1",
          "nestrat2",
          "nestrat3",
          "nestrat4",
          "nestrat5",
          "nestrat6"
        ]
      },
      "endsGame": false
    }
  },
  "yard": {
    "id": "yard",
    "goal": "Deal with the archer.",
    "objects": [
      {
        "id": "yardspear",
        "role": "weapon",
        "name": "spear",
        "kind": "spear",
        "x": 430,
        "y": 600,
        "displayWidth": 98,
        "displayHeight": 49,
        "scaleX": 1.36,
        "scaleY": 0.68,
        "attackDistance": 50,
        "attackDurationMs": 260,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "yardboulder",
        "role": "object",
        "name": "boulder",
        "x": 830,
        "y": 420,
        "displayWidth": 108,
        "displayHeight": 108,
        "scaleX": 0.9,
        "scaleY": 0.9,
        "colliderWidth": 88,
        "colliderHeight": 88,
        "colliderShape": "circle",
        "mass": 100
      },
      {
        "id": "yardarcher",
        "role": "enemy",
        "name": "archer",
        "kind": "archer",
        "x": 1620,
        "y": 420,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 0,
        "maxHealth": 3,
        "colliderWidth": 110,
        "colliderHeight": 160,
        "mass": 1000
      }
    ],
    "walls": [
      {
        "x": 660,
        "y": 260,
        "width": 80,
        "height": 80
      },
      {
        "x": 660,
        "y": 560,
        "width": 80,
        "height": 80
      },
      {
        "x": 1340,
        "y": 260,
        "width": 80,
        "height": 80
      },
      {
        "x": 1340,
        "y": 560,
        "width": 80,
        "height": 80
      }
    ],
    "exit": {
      "targetRoomId": "reflect",
      "label": "next",
      "requires": {
        "kind": "defeat",
        "objectIds": [
          "yardarcher"
        ]
      },
      "endsGame": false
    }
  },
  "reflect": {
    "id": "reflect",
    "goal": "Defeat the three archers. There is no weapon here.",
    "objects": [
      {
        "id": "reflectarcher1",
        "role": "enemy",
        "name": "archer1",
        "kind": "archer",
        "x": 1600,
        "y": 390,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 0,
        "maxHealth": 3,
        "colliderWidth": 110,
        "colliderHeight": 160,
        "mass": 1000
      },
      {
        "id": "reflectarcher2",
        "role": "enemy",
        "name": "archer2",
        "kind": "archer",
        "x": 1740,
        "y": 180,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 0,
        "maxHealth": 3,
        "colliderWidth": 110,
        "colliderHeight": 160,
        "mass": 1000
      },
      {
        "id": "reflectarcher3",
        "role": "enemy",
        "name": "archer3",
        "kind": "archer",
        "x": 1740,
        "y": 600,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 0,
        "maxHealth": 3,
        "colliderWidth": 110,
        "colliderHeight": 160,
        "mass": 1000
      }
    ],
    "walls": [
      {
        "x": 540,
        "y": 230,
        "width": 80,
        "height": 80
      },
      {
        "x": 540,
        "y": 550,
        "width": 80,
        "height": 80
      },
      {
        "x": 1240,
        "y": 250,
        "width": 80,
        "height": 80
      },
      {
        "x": 1240,
        "y": 530,
        "width": 80,
        "height": 80
      }
    ],
    "exit": {
      "targetRoomId": "gate",
      "label": "next",
      "requires": {
        "kind": "defeat",
        "objectIds": [
          "reflectarcher1",
          "reflectarcher2",
          "reflectarcher3"
        ]
      },
      "endsGame": false
    }
  },
  "gate": {
    "id": "gate",
    "goal": "Hold the plate down and defeat the guards.",
    "objects": [
      {
        "id": "gatedagger",
        "role": "weapon",
        "name": "dagger",
        "x": 370,
        "y": 600,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "gatecrate",
        "role": "object",
        "name": "crate",
        "kind": "crate",
        "x": 560,
        "y": 420,
        "displayWidth": 88,
        "displayHeight": 88,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80,
        "mass": 3,
        "friction": 3
      },
      {
        "id": "gateboulder",
        "role": "object",
        "name": "boulder",
        "x": 570,
        "y": 630,
        "displayWidth": 154,
        "displayHeight": 154,
        "scaleX": 1.28,
        "scaleY": 1.28,
        "colliderWidth": 128,
        "colliderHeight": 128,
        "colliderShape": "circle",
        "mass": 100
      },
      {
        "id": "gateplate",
        "role": "object",
        "name": "plate",
        "kind": "plate",
        "x": 1560,
        "y": 600,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      },
      {
        "id": "gateguard",
        "role": "enemy",
        "name": "guard",
        "x": 1450,
        "y": 300,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 190,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "gateguard_b",
        "role": "enemy",
        "name": "guard_b",
        "x": 1480,
        "y": 470,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 120,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "gatearcher",
        "role": "enemy",
        "name": "archer",
        "kind": "archer",
        "x": 1700,
        "y": 200,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 0,
        "maxHealth": 3,
        "colliderWidth": 110,
        "colliderHeight": 160,
        "mass": 1000
      }
    ],
    "walls": [
      {
        "x": 730,
        "y": 270,
        "width": 60,
        "height": 140
      },
      {
        "x": 730,
        "y": 570,
        "width": 60,
        "height": 140
      },
      {
        "x": 1285,
        "y": 415,
        "width": 110,
        "height": 110
      }
    ],
    "exit": {
      "targetRoomId": "...",
      "label": "next",
      "requires": [
        {
          "kind": "pressed",
          "plateIds": [
            "gateplate"
          ]
        },
        {
          "kind": "defeat",
          "objectIds": [
            "gateguard",
            "gateguard_b"
          ]
        }
      ],
      "endsGame": false
    }
  },
  "...": {
    "id": "...",
    "goal": "Reach the exit.",
    "objects": [
      {
        "id": "player",
        "role": "player",
        "name": "hacker",
        "x": 250,
        "y": 420,
        "displayWidth": 94,
        "displayHeight": 94,
        "scaleX": 0.53,
        "scaleY": 0.53,
        "speed": {
          "acceleration": 40000,
          "frictionAcceleration": 6000,
          "turnaroundAcceleration": 6000,
          "maxSpeed": 500,
          "movementMode": "acceleration"
        },
        "maxHealth": 5,
        "colliderWidth": 50,
        "colliderHeight": 71
      }
    ],
    "exit": {
      "targetRoomId": "arena",
      "label": "next",
      "endsGame": false
    }
  },
  "arena": {
    "id": "arena",
    "goal": "Defeat the warden, then walk into the exit.",
    "objects": [
      {
        "id": "arenadagger",
        "role": "weapon",
        "name": "dagger",
        "x": 360,
        "y": 600,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "warden",
        "role": "enemy",
        "name": "warden",
        "kind": "boss",
        "strikeDamage": 2,
        "x": 1500,
        "y": 365,
        "displayWidth": 264,
        "displayHeight": 264,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 200,
        "maxHealth": 15,
        "colliderWidth": 165,
        "colliderHeight": 240,
        "mass": 1000
      },
      {
        "id": "arena1",
        "role": "object",
        "name": "1",
        "kind": "plate",
        "x": 960,
        "y": 120,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      },
      {
        "id": "arena2",
        "role": "object",
        "name": "2",
        "kind": "plate",
        "x": 1784,
        "y": 120,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      },
      {
        "id": "arena3",
        "role": "object",
        "name": "3",
        "kind": "plate",
        "x": 1784,
        "y": 390,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      },
      {
        "id": "arena4",
        "role": "object",
        "name": "4",
        "kind": "plate",
        "x": 1784,
        "y": 660,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      },
      {
        "id": "arena5",
        "role": "object",
        "name": "5",
        "kind": "plate",
        "x": 960,
        "y": 660,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      },
      {
        "id": "arena6",
        "role": "object",
        "name": "6",
        "kind": "plate",
        "x": 136,
        "y": 660,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      },
      {
        "id": "arena7",
        "role": "object",
        "name": "7",
        "kind": "plate",
        "x": 136,
        "y": 390,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      },
      {
        "id": "arena8",
        "role": "object",
        "name": "8",
        "kind": "plate",
        "x": 136,
        "y": 120,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      }
    ],
    "exit": {
      "targetRoomId": "end",
      "label": "next",
      "requires": {
        "kind": "defeat",
        "objectIds": [
          "warden"
        ]
      },
      "endsGame": true
    }
  },
  "unused_tut4": {
    "id": "unused_tut4",
    "hint": "move your mouse and type: acc boulder $mouse",
    "goal": "Get through to the far side.",
    "objects": [
      {
        "id": "player",
        "role": "player",
        "name": "hacker",
        "x": 250,
        "y": 420,
        "displayWidth": 94,
        "displayHeight": 94,
        "scaleX": 0.53,
        "scaleY": 0.53,
        "speed": {
          "acceleration": 40000,
          "frictionAcceleration": 6000,
          "turnaroundAcceleration": 6000,
          "maxSpeed": 500,
          "movementMode": "acceleration"
        },
        "maxHealth": 5,
        "colliderWidth": 50,
        "colliderHeight": 71
      },
      {
        "id": "tutorial4boulder",
        "role": "object",
        "name": "boulder",
        "x": 910,
        "y": 400,
        "displayWidth": 154,
        "displayHeight": 154,
        "scaleX": 1.28,
        "scaleY": 1.28,
        "colliderWidth": 128,
        "colliderHeight": 128,
        "colliderShape": "circle",
        "mass": 100
      }
    ],
    "walls": [
      {
        "x": 910,
        "y": 205,
        "width": 60,
        "height": 250
      },
      {
        "x": 910,
        "y": 585,
        "width": 60,
        "height": 230
      }
    ],
    "exit": {
      "targetRoomId": "tutorial5",
      "label": "tutorial5"
    }
  },
  "tutorial4": {
    "id": "tutorial4",
    "hint": "move your mouse and type: acc boulder $mouse",
    "goal": "Get through to the far side.",
    "objects": [
      {
        "id": "tutorial4boulder",
        "role": "object",
        "name": "boulder",
        "x": 910,
        "y": 400,
        "displayWidth": 154,
        "displayHeight": 154,
        "scaleX": 1.28,
        "scaleY": 1.28,
        "colliderWidth": 128,
        "colliderHeight": 128,
        "colliderShape": "circle",
        "mass": 100
      }
    ],
    "walls": [
      {
        "x": 910,
        "y": 205,
        "width": 60,
        "height": 250
      },
      {
        "x": 910,
        "y": 585,
        "width": 60,
        "height": 230
      }
    ],
    "exit": {
      "targetRoomId": "pierce",
      "label": "next"
    }
  },
  "tutorial3": {
    "id": "tutorial3",
    "hint": "<Hold 8,9,0> record command",
    "goal": "Defeat the fast guard.",
    "objects": [
      {
        "id": "tutorial3dagger",
        "role": "weapon",
        "name": "dagger",
        "x": 430,
        "y": 600,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "runner",
        "role": "enemy",
        "name": "guard",
        "strikeDamage": 2.5,
        "x": 1550,
        "y": 420,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 380,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      }
    ],
    "exit": {
      "targetRoomId": "tutorial4",
      "label": "next",
      "requires": {
        "kind": "defeat",
        "objectIds": [
          "runner"
        ]
      }
    }
  },
  "wheel": {
    "id": "wheel",
    "goal": "Defeat the dummy, then walk into the exit.",
    "objects": [
      {
        "id": "wheeldagger",
        "role": "weapon",
        "name": "dagger",
        "x": 614,
        "y": 611,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "dummy2",
        "role": "object",
        "name": "dummy",
        "kind": "dummy",
        "x": 960,
        "y": 390,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      }
    ],
    "exit": {
      "targetRoomId": "gap",
      "label": "next",
      "requires": {
        "kind": "defeat",
        "objectIds": [
          "dummy2"
        ]
      }
    }
  },
  "room": {
    "id": "room",
    "hint": "The real thing: guards rush you once you cross the middle of the room. Use acc and your dagger to reach the next room.",
    "goal": "Reach the exit to the next room.",
    "objects": [
      {
        "id": "player",
        "role": "player",
        "name": "hacker",
        "x": 250,
        "y": 420,
        "displayWidth": 94,
        "displayHeight": 94,
        "scaleX": 0.53,
        "scaleY": 0.53,
        "speed": {
          "acceleration": 40000,
          "frictionAcceleration": 6000,
          "turnaroundAcceleration": 6000,
          "maxSpeed": 500,
          "movementMode": "acceleration"
        },
        "maxHealth": 5,
        "colliderWidth": 50,
        "colliderHeight": 71
      },
      {
        "id": "boulder",
        "role": "object",
        "name": "boulder",
        "x": 800,
        "y": 280,
        "displayWidth": 154,
        "displayHeight": 154,
        "scaleX": 1.28,
        "scaleY": 1.28,
        "colliderWidth": 128,
        "colliderHeight": 128,
        "colliderShape": "circle",
        "mass": 100
      },
      {
        "id": "dagger",
        "role": "weapon",
        "name": "dagger",
        "x": 614,
        "y": 611,
        "displayWidth": 49,
        "displayHeight": 49,
        "scaleX": 0.68,
        "scaleY": 0.68,
        "attackDistance": 30,
        "attackDurationMs": 200,
        "holdOffsetX": 20,
        "holdOffsetY": 26
      },
      {
        "id": "guard_a",
        "role": "enemy",
        "name": "guard_a",
        "strikeDamage": 2.5,
        "x": 1558,
        "y": 422,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 210,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "guard_b",
        "role": "enemy",
        "name": "guard_b",
        "strikeDamage": 2.5,
        "x": 1277,
        "y": 205,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 210,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      },
      {
        "id": "guard_c",
        "role": "enemy",
        "name": "guard_c",
        "strikeDamage": 2.5,
        "x": 1221,
        "y": 563,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 210,
        "maxHealth": 2,
        "colliderWidth": 110,
        "colliderHeight": 160
      }
    ],
    "exit": {
      "targetRoomId": "end",
      "label": "next",
      "endsGame": true
    }
  },
  "storage": {
    "id": "storage",
    "goal": "The way on is shut tight.",
    "objects": [
      {
        "id": "storagecrate",
        "role": "object",
        "name": "crate",
        "kind": "crate",
        "x": 520,
        "y": 260,
        "displayWidth": 88,
        "displayHeight": 88,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80,
        "mass": 3,
        "friction": 3
      },
      {
        "id": "storagecrate2",
        "role": "object",
        "name": "crate2",
        "kind": "crate",
        "x": 760,
        "y": 600,
        "displayWidth": 88,
        "displayHeight": 88,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80,
        "mass": 3,
        "friction": 3
      },
      {
        "id": "storageplate",
        "role": "object",
        "name": "plate",
        "kind": "plate",
        "x": 1500,
        "y": 560,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      }
    ],
    "walls": [
      {
        "x": 1130,
        "y": 205,
        "width": 60,
        "height": 250
      },
      {
        "x": 730,
        "y": 495,
        "width": 340,
        "height": 50
      }
    ],
    "exit": {
      "targetRoomId": "yard",
      "label": "next",
      "requires": {
        "kind": "pressed",
        "plateIds": [
          "storageplate"
        ]
      }
    }
  },
  "lane": {
    "id": "lane",
    "goal": "The way on is shut tight, and the archer has the plate covered.",
    "objects": [
      {
        "id": "laneboulder",
        "role": "object",
        "name": "boulder",
        "x": 450,
        "y": 580,
        "displayWidth": 154,
        "displayHeight": 154,
        "scaleX": 1.28,
        "scaleY": 1.28,
        "colliderWidth": 128,
        "colliderHeight": 128,
        "colliderShape": "circle",
        "mass": 100
      },
      {
        "id": "laneplate",
        "role": "object",
        "name": "plate",
        "kind": "plate",
        "x": 1505,
        "y": 345,
        "displayWidth": 96,
        "displayHeight": 96,
        "scaleX": 1,
        "scaleY": 1,
        "colliderWidth": 80,
        "colliderHeight": 80
      },
      {
        "id": "lanearcher",
        "role": "enemy",
        "name": "archer",
        "kind": "archer",
        "x": 1505,
        "y": 155,
        "displayWidth": 106,
        "displayHeight": 106,
        "scaleX": 0.6,
        "scaleY": 0.6,
        "speed": 0,
        "maxHealth": 3,
        "colliderWidth": 66,
        "colliderHeight": 96,
        "mass": 1000
      }
    ],
    "walls": [
      {
        "x": 1400,
        "y": 175,
        "width": 40,
        "height": 190
      },
      {
        "x": 1425,
        "y": 250,
        "width": 90,
        "height": 40
      },
      {
        "x": 1682,
        "y": 250,
        "width": 284,
        "height": 40
      }
    ],
    "exit": {
      "targetRoomId": "gate",
      "label": "next",
      "requires": {
        "kind": "pressed",
        "plateIds": [
          "laneplate"
        ]
      }
    }
  },
  "volley": {
    "id": "volley",
    "goal": "Get across the gap.",
    "objects": [
      {
        "id": "volleyarcher1",
        "role": "enemy",
        "name": "archer",
        "kind": "archer",
        "x": 780,
        "y": 170,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 0,
        "maxHealth": 3,
        "colliderWidth": 110,
        "colliderHeight": 160,
        "mass": 1000
      },
      {
        "id": "volleyarcher2",
        "role": "enemy",
        "name": "archer",
        "kind": "archer",
        "x": 780,
        "y": 610,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 0,
        "maxHealth": 3,
        "colliderWidth": 110,
        "colliderHeight": 160,
        "mass": 1000
      },
      {
        "id": "volleyarcher3",
        "role": "enemy",
        "name": "archer",
        "kind": "archer",
        "x": 960,
        "y": 170,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 0,
        "maxHealth": 3,
        "colliderWidth": 110,
        "colliderHeight": 160,
        "mass": 1000
      },
      {
        "id": "volleyarcher4",
        "role": "enemy",
        "name": "archer",
        "kind": "archer",
        "x": 960,
        "y": 610,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 0,
        "maxHealth": 3,
        "colliderWidth": 110,
        "colliderHeight": 160,
        "mass": 1000
      },
      {
        "id": "volleyarcher5",
        "role": "enemy",
        "name": "archer",
        "kind": "archer",
        "x": 1140,
        "y": 170,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 0,
        "maxHealth": 3,
        "colliderWidth": 110,
        "colliderHeight": 160,
        "mass": 1000
      },
      {
        "id": "volleyarcher6",
        "role": "enemy",
        "name": "archer",
        "kind": "archer",
        "x": 1140,
        "y": 610,
        "displayWidth": 176,
        "displayHeight": 176,
        "scaleX": 1,
        "scaleY": 1,
        "speed": 0,
        "maxHealth": 3,
        "colliderWidth": 110,
        "colliderHeight": 160,
        "mass": 1000
      }
    ],
    "walls": [
      {
        "x": 650,
        "y": 190,
        "width": 60,
        "height": 220
      },
      {
        "x": 650,
        "y": 565,
        "width": 60,
        "height": 270
      },
      {
        "x": 1270,
        "y": 190,
        "width": 60,
        "height": 220
      },
      {
        "x": 1270,
        "y": 565,
        "width": 60,
        "height": 270
      }
    ],
    "exit": {
      "targetRoomId": "swarm",
      "label": "next"
    }
  }
}
