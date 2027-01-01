// Colour grades. Each works like a film stock: how hard the contrast is, which way
// shadows and highlights lean, how strong colour is, and how much light glows.
export const looks = {
  golden: { label: "Golden hour", gain: 1.7, contrast: 1.24, shadows: [0.97, 0.985, 1.06], lights: [1.03, 0.982, 0.995], colour: 1.12, glow: 0.2, grain: 0.018, edge: 0.18 },
  clean: { label: "Clean studio", gain: 1.78, contrast: 1.14, shadows: [0.985, 0.995, 1.03], lights: [0.974, 0.994, 1.08], colour: 1.1, glow: 0.1, grain: 0.008, edge: 0.05 },
  film: { label: "Faded film", gain: 1.68, contrast: 1.1, shadows: [0.98, 1.0, 1.06], lights: [1.03, 0.984, 0.99], colour: 1.02, glow: 0.24, grain: 0.028, edge: 0.12, lift: 0.016 },
  moody: { label: "Moody", gain: 1.42, contrast: 1.44, shadows: [0.9, 0.99, 1.12], lights: [1.025, 0.984, 0.995], colour: 1.12, glow: 0.18, grain: 0.02, edge: 0.34 },
  mono: { label: "Black and white", gain: 1.42, contrast: 1.32, shadows: [1, 1, 1], lights: [1, 1, 1], colour: 0, glow: 0.2, grain: 0.04, edge: 0.24 },
};
