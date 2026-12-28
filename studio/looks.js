// Colour grades. Each works like a film stock: how hard the contrast is, which way
// shadows and highlights lean, how strong colour is, and how much light glows.
export const looks = {
  golden: { label: "Golden hour", gain: 1.66, contrast: 1.24, shadows: [0.96, 0.985, 1.08], lights: [1.035, 0.985, 0.985], colour: 1.1, glow: 0.2, grain: 0.022, edge: 0.2 },
  clean: { label: "Clean studio", gain: 1.72, contrast: 1.13, shadows: [0.98, 0.995, 1.03], lights: [0.965, 0.985, 1.14], colour: 1.06, glow: 0.1, grain: 0.01, edge: 0.07 },
  film: { label: "Faded film", gain: 1.5, contrast: 1.06, shadows: [0.95, 1.03, 1.05], lights: [1.05, 1.0, 0.89], colour: 0.88, glow: 0.24, grain: 0.04, edge: 0.18, lift: 0.028 },
  moody: { label: "Moody", gain: 1.12, contrast: 1.4, shadows: [0.86, 1.0, 1.12], lights: [1.04, 1.0, 0.93], colour: 0.98, glow: 0.18, grain: 0.026, edge: 0.38 },
  mono: { label: "Black and white", gain: 1.42, contrast: 1.32, shadows: [1, 1, 1], lights: [1, 1, 1], colour: 0, glow: 0.2, grain: 0.04, edge: 0.24 },
};
