import type { GarmentAppearance, GarmentCategoryDefinition } from "./catalog";

function patternTexture(category: GarmentCategoryDefinition): string | null {
  if (category.sampleTexture === "plain") return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = category.sampleColor;
  context.fillRect(0, 0, 256, 256);
  context.strokeStyle = category.sampleSecondaryColor;
  context.fillStyle = category.sampleSecondaryColor;

  if (category.id === "kaos_panjang") {
    context.lineWidth = 18;
    for (let y = 20; y < 256; y += 52) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(256, y);
      context.stroke();
    }
  } else if (category.id === "kemeja_pendek") {
    context.globalAlpha = 0.55;
    context.lineWidth = 8;
    for (let line = 0; line <= 256; line += 64) {
      context.beginPath();
      context.moveTo(line, 0);
      context.lineTo(line, 256);
      context.stroke();
      context.beginPath();
      context.moveTo(0, line);
      context.lineTo(256, line);
      context.stroke();
    }
  } else {
    for (let y = 24; y < 256; y += 64) {
      for (let x = 24; x < 256; x += 64) {
        context.save();
        context.translate(x + ((y / 64) % 2) * 24, y);
        context.rotate(Math.PI / 4);
        context.fillRect(-8, -8, 16, 16);
        context.beginPath();
        context.arc(0, 0, 18, 0, Math.PI * 2);
        context.lineWidth = 4;
        context.stroke();
        context.restore();
      }
    }
  }
  return canvas.toDataURL("image/png");
}

export function createSampleAppearance(category: GarmentCategoryDefinition): GarmentAppearance {
  return {
    primaryColor: category.sampleColor,
    secondaryColor: category.sampleSecondaryColor,
    textureMode: category.sampleTexture,
    patternTexture: patternTexture(category),
    patternRepeat: category.id === "kemeja_pendek" ? 3 : 2,
  };
}
