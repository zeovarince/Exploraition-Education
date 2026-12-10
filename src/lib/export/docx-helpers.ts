import {
  AlignmentType,
  BorderStyle,
  Paragraph,
  ShadingType,
  TableCell,
  TextRun,
  WidthType,
} from "docx";
import type { IBordersOptions } from "docx";

export const FONT_FAMILY = "Times New Roman";
export const COLOR_PRIMARY_HEX = "2A7D6E";
export const COLOR_BORDER_HEX = "CCCCCC";

export const cellBorder = {
  style: BorderStyle.SINGLE,
  size: 1,
  color: COLOR_BORDER_HEX,
};

export const noneBorder = {
  style: BorderStyle.NONE,
  size: 0,
  color: "auto",
};

export const tableBorders = {
  top: cellBorder,
  bottom: cellBorder,
  left: cellBorder,
  right: cellBorder,
  insideHorizontal: cellBorder,
  insideVertical: cellBorder,
};

export const noTableBorders = {
  top: noneBorder,
  bottom: noneBorder,
  left: noneBorder,
  right: noneBorder,
  insideHorizontal: noneBorder,
  insideVertical: noneBorder,
};

export const noCellBorders = {
  top: noneBorder,
  bottom: noneBorder,
  left: noneBorder,
  right: noneBorder,
};

export interface DocxParagraphOptions {
  bold?: boolean;
  size?: number;
  color?: string;
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  bullet?: boolean;
  spacingBefore?: number;
  spacingAfter?: number;
  border?: IBordersOptions;
  keepNext?: boolean;
  keepLines?: boolean;
}

export interface DocxCellOptions {
  widthPercent?: number;
  shadingColor?: string;
  bold?: boolean;
  verticalAlign?: "top" | "center" | "bottom";
  borders?: IBordersOptions;
}

/** Membuat paragraf Times New Roman dengan jarak dan ukuran standar Modul Ajar. */
export function createPara(text: string, options?: DocxParagraphOptions) {
  return new Paragraph({
    alignment: options?.align || AlignmentType.LEFT,
    bullet: options?.bullet ? { level: 0 } : undefined,
    spacing: {
      before: options?.spacingBefore ?? 60,
      after: options?.spacingAfter ?? 60,
      line: 276,
    },
    border: options?.border,
    keepNext: options?.keepNext,
    keepLines: options?.keepLines,
    children: [
      new TextRun({
        text,
        font: FONT_FAMILY,
        bold: options?.bold ?? false,
        size: options?.size ?? 24,
        color: options?.color,
      }),
    ],
  });
}

/** Membuat cell tabel dengan margin baku yang dipakai ekspor Modul Ajar. */
export function createCell(
  children: Paragraph[],
  options?: DocxCellOptions,
) {
  return new TableCell({
    width: options?.widthPercent
      ? { size: options.widthPercent, type: WidthType.PERCENTAGE }
      : undefined,
    shading: options?.shadingColor
      ? { type: ShadingType.CLEAR, fill: options.shadingColor }
      : undefined,
    verticalAlign: options?.verticalAlign,
    borders: options?.borders,
    margins: {
      top: 120,
      bottom: 120,
      left: 140,
      right: 140,
    },
    children: children.length > 0 ? children : [createPara("")],
  });
}
