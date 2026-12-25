// Blue rebuilt from the spec's red: card, border, text, muted + 5 square shades (empty -> full).
export const MODES = {
  light: {
    page: "#FFFFFF",
    card: "#F2F6FC", border: "#CFDBEC", text: "#0B1426", muted: "#55688A",
    sq: ["#E3EAF5", "#B9D3F7", "#6FA6EE", "#1F6FEB", "#0B3D91"],
  },
  dark: {
    page: "#0D1117",
    card: "#090F1C", border: "#1B2A44", text: "#EAF1FD", muted: "#8CA0C2",
    sq: ["#131C30", "#0F2F66", "#1558C0", "#2F81F7", "#7DB9FF"],
  },
};

const hex2 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const lerpHex = (a, b, t) => {
  const A = hex2(a), B = hex2(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("").toUpperCase();
};
// n evenly spaced shades from the 2nd to the 5th square colour (used for the portrait and the language grid)
export const ramp = (mode, n) => Array.from({ length: n }, (_, i) => lerpHex(mode.sq[1], mode.sq[4], n === 1 ? 1 : i / (n - 1)));
