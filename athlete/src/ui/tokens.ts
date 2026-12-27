// Generated from design/ by `npm run tokens`. Do not edit by hand.
export const palette = {
  "sun": "#F6B62C",
  "cobalt": "#2D5BD8",
  "cream": "#FBF4E2",
  "ink": "#16161D",
  "white": "#FFFFFF",
  "tomato": "#E5482F",
  "pink": "#F7A8B8",
  "aqua": "#8FD0F2",
  "pine": "#2E9E62"
} as const;
export const fields = {
  "sun": {
    "ground": "#F6B62C",
    "ink": "#16161D",
    "muted": "#4A3808",
    "line": "#D99A12",
    "soft": "#FFD36B",
    "action": "#2D5BD8",
    "onAction": "#FFFFFF",
    "alert": "#8C1C0A"
  },
  "cobalt": {
    "ground": "#2D5BD8",
    "ink": "#FFFFFF",
    "muted": "#E3EAFC",
    "line": "#6C8DE6",
    "soft": "#2148B4",
    "action": "#FFFFFF",
    "onAction": "#2148B4",
    "alert": "#FFDCD5"
  },
  "cream": {
    "ground": "#FBF4E2",
    "ink": "#16161D",
    "muted": "#5E5848",
    "line": "#E3D8BC",
    "soft": "#FFFFFF",
    "action": "#2D5BD8",
    "onAction": "#FFFFFF",
    "alert": "#B02A14"
  }
} as const;
export const places = {
  "run": {
    "top": "sun",
    "bottom": "cobalt"
  },
  "swim": {
    "top": "cobalt",
    "bottom": "sun"
  },
  "lift": {
    "top": "sun",
    "bottom": "cobalt"
  },
  "climb": {
    "top": "sun",
    "bottom": "cobalt"
  },
  "other": {
    "top": "sun",
    "bottom": "cobalt"
  }
} as const;
export const radius = {"card":24,"pill":40,"field":16} as const;
export const avatar = [["#FFFFFF","#16161D"],["#F7A8B8","#16161D"],["#8FD0F2","#16161D"],["#FFE08A","#16161D"],["#B7E3C8","#16161D"],["#FFC2A3","#16161D"]] as const;
