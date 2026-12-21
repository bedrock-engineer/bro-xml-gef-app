import { downloadFile } from "./download";

/** Serializes a copy of the chart, so a download never changes the live one. */
function serializeSvg(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  return new XMLSerializer().serializeToString(clone);
}

export function downloadSvg(svg: SVGSVGElement, filename: string): void {
  downloadFile(serializeSvg(svg), `${filename}.svg`, "image/svg+xml");
}

/**
 * Draws the chart at its drawn size (its `width`/`height` attributes) times
 * `scale`, so a chart scaled down to fit a narrow screen gives the same PNG
 * as on a wide screen.
 */
export async function downloadPng(
  svg: SVGSVGElement,
  filename: string,
  scale: number,
): Promise<void> {
  const width = svg.width.baseVal.value;
  const height = svg.height.baseVal.value;

  const url = URL.createObjectURL(
    new Blob([serializeSvg(svg)], { type: "image/svg+xml" }),
  );
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } finally {
    URL.revokeObjectURL(url);
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Could not get a 2D canvas context");
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/png");
  });
  if (!blob) {
    throw new Error("Could not encode the chart as PNG");
  }
  downloadFile(blob, `${filename}.png`, "image/png");
}
