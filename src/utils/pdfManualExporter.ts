import { jsPDF } from 'jspdf';
import { ESQUEMA_CSV_COLUMNAS } from '../data/bitacoraData';

type RGB = [number, number, number];

const C_BOSQUE: RGB = [27, 54, 45]; // #1b362d
const C_NOCHE: RGB = [12, 25, 20]; // #0c1914
const C_ORO: RGB = [200, 166, 66]; // #c8a642
const C_BRONCE: RGB = [154, 123, 36]; // #9a7b24
const C_PAPEL: RGB = [247, 244, 235]; // #f7f4eb
const C_CREMA_SUAVE: RGB = [251, 249, 243]; // #fbf9f3
const C_TEXTO: RGB = [42, 62, 55];
const C_TEXTO_SUAVE: RGB = [96, 114, 107];
const C_BORDE: RGB = [214, 208, 194];
const C_INDIGO: RGB = [99, 102, 241];

const PAGE_W = 210; // A4 width mm
const PAGE_H = 297; // A4 height mm
const MARGIN_X = 18;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 174 mm
const CONTENT_TOP = 24;
const CONTENT_BOTTOM = PAGE_H - 22; // 275 mm

interface LoadedLogo {
  dataUrl: string;
  aspectRatio: number;
}

/**
 * Convierte texto a glifos seguros para fuentes estándar PDF (WinAnsi / Latin-1)
 * preservando tildes, eñes, grados y puntuación editorial española.
 */
function winAnsi(text: string): string {
  return text
    .replace(/→/g, '->')
    .replace(/↔/g, '<->')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≈/g, '~=')
    .replace(/∑/g, 'Sum')
    .replace(/σ/g, 'sigma')
    .replace(/θ/g, 'theta')
    .replace(/φ/g, 'phi')
    .replace(/₀/g, '0')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/₃/g, '3')
    .replace(/₄/g, '4')
    .replace(/₅/g, '5')
    .replace(/₆/g, '6')
    .replace(/₇/g, '7')
    .replace(/₈/g, '8')
    .replace(/₉/g, '9')
    .replace(/ₚ/g, 'p')
    .replace(/−/g, '-')
    .replace(/•/g, '-')
    .replace(/′/g, "'")
    .replace(/″/g, '"');
}

async function cargarLogoComoPng(): Promise<LoadedLogo | null> {
  const candidates = [
    '/logo-anida-360.webp',
    '/assets/aistudio/Logo-anida-360_b94e2737.webp',
  ];

  for (const src of candidates) {
    try {
      const loaded = await new Promise<LoadedLogo | null>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const w = img.naturalWidth || 400;
            const h = img.naturalHeight || 140;
            const scale = Math.max(1, Math.min(3, 900 / w));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(w * scale);
            canvas.height = Math.round(h * scale);
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(null);
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve({
              dataUrl: canvas.toDataURL('image/png'),
              aspectRatio: w / h,
            });
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = src;
      });
      if (loaded) return loaded;
    } catch {
      // Continuar con siguiente ruta candidata
    }
  }
  return null;
}

class EditorialPdfBuilder {
  readonly doc: jsPDF;
  y = CONTENT_TOP;

  constructor() {
    this.doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
  }

  private setColorText(c: RGB) {
    this.doc.setTextColor(c[0], c[1], c[2]);
  }

  private setColorDraw(c: RGB) {
    this.doc.setDrawColor(c[0], c[1], c[2]);
  }

  private setColorFill(c: RGB) {
    this.doc.setFillColor(c[0], c[1], c[2]);
  }

  ensureSpace(neededMm: number) {
    if (this.y + neededMm > CONTENT_BOTTOM) {
      this.doc.addPage();
      this.y = CONTENT_TOP;
    }
  }

  startNewPage() {
    this.doc.addPage();
    this.y = CONTENT_TOP;
  }

  drawCover(logo: LoadedLogo | null) {
    // Fondo crema editorial de portada
    this.setColorFill(C_PAPEL);
    this.doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

    // Doble marco editorial fino
    this.setColorDraw(C_BORDE);
    this.doc.setLineWidth(0.35);
    this.doc.rect(10, 10, PAGE_W - 20, PAGE_H - 20);
    this.setColorDraw(C_ORO);
    this.doc.setLineWidth(0.45);
    this.doc.rect(12.5, 12.5, PAGE_W - 25, PAGE_H - 25);

    let cy = 34;

    // Logotipo oficial ANIDA 360°
    if (logo) {
      const targetW = 64;
      const targetH = Math.min(34, targetW / Math.max(0.5, logo.aspectRatio));
      const finalW = targetH * logo.aspectRatio;
      this.doc.addImage(
        logo.dataUrl,
        'PNG',
        (PAGE_W - finalW) / 2,
        cy,
        finalW,
        targetH,
        undefined,
        'FAST',
      );
      cy += targetH + 14;
    } else {
      this.doc.setFont('times', 'bold');
      this.doc.setFontSize(26);
      this.setColorText(C_BOSQUE);
      this.doc.text('ANIDA 360°', PAGE_W / 2, cy + 10, { align: 'center' });
      cy += 22;
    }

    // Línea dorada centrada
    this.setColorDraw(C_ORO);
    this.doc.setLineWidth(0.6);
    this.doc.line(PAGE_W / 2 - 28, cy, PAGE_W / 2 + 28, cy);
    cy += 11;

    // Kicker institucional
    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(8.5);
    this.setColorText(C_BRONCE);
    this.doc.text(
      winAnsi('DOCUMENTACIÓN TÉCNICA Y DE CUIDADO · INVESTIGACIÓN Y DESARROLLO (I+D)'),
      PAGE_W / 2,
      cy,
      { align: 'center' },
    );
    cy += 12;

    // Título principal
    this.doc.setFont('times', 'bold');
    this.doc.setFontSize(23);
    this.setColorText(C_BOSQUE);
    const titleLines = this.doc.splitTextToSize(
      winAnsi('ANIDA 360° — Manual Metodológico, Técnico y de Operación (I+D)'),
      CONTENT_W - 14,
    );
    this.doc.text(titleLines, PAGE_W / 2, cy, { align: 'center', lineHeightFactor: 1.25 });
    cy += titleLines.length * 9.5 + 4;

    // Subtítulo naturalista
    this.doc.setFont('times', 'italic');
    this.doc.setFontSize(14.5);
    this.setColorText(C_BRONCE);
    this.doc.text(
      winAnsi('Cartografía Bioacústica del Secano Costero'),
      PAGE_W / 2,
      cy,
      { align: 'center' },
    );
    cy += 12;

    // Resumen introductorio
    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(10);
    this.setColorText(C_TEXTO);
    const introLines = this.doc.splitTextToSize(
      winAnsi(
        'Documento maestro de referencia científica, de cuidado territorial y operativa del observatorio ANIDA 360°. Reúne el pipeline matemático determinista en navegador (20 Hz – 96 kHz), las guías prácticas para visitantes, cuidadores y administradores, los esquemas de interoperabilidad 3D (JSON y CSV) y las aplicaciones territoriales en el Secano Costero de O\'Higgins.',
      ),
      CONTENT_W - 16,
    );
    this.doc.text(introLines, PAGE_W / 2, cy, { align: 'center', lineHeightFactor: 1.45 });
    cy += introLines.length * 5.2 + 12;

    // Caja de Índice Editorial
    const boxX = MARGIN_X + 6;
    const boxW = CONTENT_W - 12;
    const tocItems: Array<{ num: string; title: string; desc: string }> = [
      {
        num: '01',
        title: 'Metodología Científica y Matemática (I+D)',
        desc: 'Captura OfflineAudioContext y RIFF/WAV nativo, ventanas de 30 ms, FFT Radix-2, ejes X/Y/Z, BirdNET ONNX y limpieza Overlap-Add.',
      },
      {
        num: '02',
        title: 'Manual de Uso — Modo Usuario / Visitante',
        desc: 'Navegación en la bóveda 360°, escala cromática audible y ultrasónica, modos de cámara, Estela/Lifetime y entrenamiento auditivo.',
      },
      {
        num: '03',
        title: 'Manual de Operación — Modo Administrador / Cuidador',
        desc: 'Acceso de administrador, limpieza quirúrgica en 3 pasos, extracción de especies, recorridos 360°, esquema CSV/JSON y gestión R2 + D1.',
      },
      {
        num: '04',
        title: 'Utilidades Prácticas y Aplicaciones Reales',
        desc: 'Monitoreo ecológico no invasivo, fotogrametría sonora, bioacústica nocturna ultrasónica, museografía y ciencia ciudadana.',
      },
    ];

    const boxH = 18 + tocItems.length * 19;
    this.setColorFill(C_CREMA_SUAVE);
    this.setColorDraw(C_BORDE);
    this.doc.setLineWidth(0.35);
    this.doc.rect(boxX, cy, boxW, boxH, 'FD');

    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(8.5);
    this.setColorText(C_BRONCE);
    this.doc.text(winAnsi('CONTENIDO DEL MANUAL'), boxX + 8, cy + 9);

    let ty = cy + 17;
    for (let i = 0; i < tocItems.length; i++) {
      const item = tocItems[i];
      this.doc.setFont('courier', 'bold');
      this.doc.setFontSize(10);
      this.setColorText(C_BRONCE);
      this.doc.text(item.num, boxX + 8, ty);

      this.doc.setFont('times', 'bold');
      this.doc.setFontSize(11.5);
      this.setColorText(C_BOSQUE);
      this.doc.text(winAnsi(item.title), boxX + 18, ty);

      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(8.2);
      this.setColorText(C_TEXTO_SUAVE);
      const dLines = this.doc.splitTextToSize(winAnsi(item.desc), boxW - 26);
      this.doc.text(dLines, boxX + 18, ty + 4.3, { lineHeightFactor: 1.35 });

      if (i < tocItems.length - 1) {
        this.setColorDraw(C_BORDE);
        this.doc.setLineWidth(0.2);
        this.doc.line(boxX + 8, ty + 13.5, boxX + boxW - 8, ty + 13.5);
      }
      ty += 18.5;
    }

    // Colofón inferior de portada
    const fecha = new Date().toISOString().slice(0, 10);
    this.setColorDraw(C_ORO);
    this.doc.setLineWidth(0.35);
    this.doc.line(MARGIN_X + 14, PAGE_H - 36, PAGE_W - MARGIN_X - 14, PAGE_H - 36);

    this.doc.setFont('times', 'italic');
    this.doc.setFontSize(10);
    this.setColorText(C_BOSQUE);
    this.doc.text(
      winAnsi('Pichilemu · Cáhuil · Punta de Lobos · Ciruelos · Pañul · Barrancas · Alto Ramírez'),
      PAGE_W / 2,
      PAGE_H - 29,
      { align: 'center' },
    );

    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(8);
    this.setColorText(C_TEXTO_SUAVE);
    this.doc.text(
      winAnsi(`Región de O'Higgins, Chile  ·  Edición de referencia: ${fecha}`),
      PAGE_W / 2,
      PAGE_H - 23.5,
      { align: 'center' },
    );
  }

  drawSectionBanner(kicker: string, title: string, lead: string) {
    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(9.5);
    const leadLines = this.doc.splitTextToSize(winAnsi(lead), CONTENT_W);
    const titleLines = this.doc.splitTextToSize(winAnsi(title), CONTENT_W);
    const totalH = 12 + titleLines.length * 7.5 + leadLines.length * 4.6 + 8;

    this.ensureSpace(totalH + 10);

    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(8);
    this.setColorText(C_BRONCE);
    this.doc.text(winAnsi(kicker.toUpperCase()), MARGIN_X, this.y);
    this.y += 6;

    this.doc.setFont('times', 'bold');
    this.doc.setFontSize(17.5);
    this.setColorText(C_BOSQUE);
    this.doc.text(titleLines, MARGIN_X, this.y, { lineHeightFactor: 1.2 });
    this.y += titleLines.length * 7.2 + 2;

    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(9.5);
    this.setColorText(C_TEXTO);
    this.doc.text(leadLines, MARGIN_X, this.y, { lineHeightFactor: 1.42 });
    this.y += leadLines.length * 4.5 + 3.5;

    this.setColorDraw(C_ORO);
    this.doc.setLineWidth(0.45);
    this.doc.line(MARGIN_X, this.y, PAGE_W - MARGIN_X, this.y);
    this.y += 7;
  }

  drawSubHeading(text: string) {
    this.ensureSpace(14);
    this.doc.setFont('times', 'bold');
    this.doc.setFontSize(13);
    this.setColorText(C_BOSQUE);
    this.doc.text(winAnsi(text), MARGIN_X, this.y);
    this.y += 6;
  }

  drawCard(opts: {
    kicker?: string;
    title: string;
    formula?: string;
    paragraphs: string[];
    dark?: boolean;
    accentColor?: RGB;
  }) {
    const padX = 5;
    const padY = 5;
    const innerW = CONTENT_W - padX * 2;
    const accent = opts.accentColor ?? C_BRONCE;

    // Medir altura total antes de dibujar (evita cortes de página)
    let measuredH = padY * 2;
    if (opts.kicker) measuredH += 4.5;

    this.doc.setFont('times', 'bold');
    this.doc.setFontSize(11.5);
    const titleLines = this.doc.splitTextToSize(winAnsi(opts.title), innerW);
    measuredH += titleLines.length * 5.2 + 1.5;

    let formulaLines: string[] = [];
    if (opts.formula) {
      this.doc.setFont('courier', 'bold');
      this.doc.setFontSize(8.2);
      formulaLines = this.doc.splitTextToSize(winAnsi(opts.formula), innerW);
      measuredH += formulaLines.length * 4.0 + 2;
    }

    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(8.8);
    const paraBlocks = opts.paragraphs.map((p) => {
      const lines = this.doc.splitTextToSize(winAnsi(p), innerW);
      return lines as string[];
    });
    for (const lines of paraBlocks) {
      measuredH += lines.length * 4.15 + 1.8;
    }

    this.ensureSpace(measuredH + 3);

    // Fondo y borde del bloque
    this.setColorFill(opts.dark ? C_NOCHE : C_CREMA_SUAVE);
    this.setColorDraw(opts.dark ? C_INDIGO : C_BORDE);
    this.doc.setLineWidth(0.3);
    this.doc.rect(MARGIN_X, this.y, CONTENT_W, measuredH, 'FD');

    let cy = this.y + padY + 3;

    if (opts.kicker) {
      this.doc.setFont('courier', 'bold');
      this.doc.setFontSize(7.8);
      this.setColorText(opts.dark ? [217, 70, 239] : accent);
      this.doc.text(winAnsi(opts.kicker), MARGIN_X + padX, cy);
      cy += 4.5;
    }

    this.doc.setFont('times', 'bold');
    this.doc.setFontSize(11.5);
    this.setColorText(opts.dark ? C_PAPEL : C_BOSQUE);
    this.doc.text(titleLines, MARGIN_X + padX, cy, { lineHeightFactor: 1.2 });
    cy += titleLines.length * 5.0 + 1.5;

    if (formulaLines.length > 0) {
      this.doc.setFont('courier', 'bold');
      this.doc.setFontSize(8.2);
      this.setColorText(opts.dark ? C_ORO : C_BRONCE);
      this.doc.text(formulaLines, MARGIN_X + padX, cy, { lineHeightFactor: 1.25 });
      cy += formulaLines.length * 4.0 + 1.5;
    }

    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(8.8);
    this.setColorText(opts.dark ? [225, 222, 212] : C_TEXTO);
    for (const lines of paraBlocks) {
      this.doc.text(lines, MARGIN_X + padX, cy, { lineHeightFactor: 1.38 });
      cy += lines.length * 4.15 + 1.8;
    }

    this.y += measuredH + 4;
  }

  drawTwoColCards(
    left: { kicker?: string; title: string; formula?: string; paragraphs: string[] },
    right: { kicker?: string; title: string; formula?: string; paragraphs: string[] },
  ) {
    const gap = 5;
    const colW = (CONTENT_W - gap) / 2;
    const padX = 4.5;
    const padY = 4.5;
    const innerW = colW - padX * 2;

    const measure = (card: typeof left) => {
      let h = padY * 2;
      if (card.kicker) h += 4.2;
      this.doc.setFont('times', 'bold');
      this.doc.setFontSize(11);
      const tLines = this.doc.splitTextToSize(winAnsi(card.title), innerW) as string[];
      h += tLines.length * 4.8 + 1.5;
      let fLines: string[] = [];
      if (card.formula) {
        this.doc.setFont('courier', 'bold');
        this.doc.setFontSize(7.6);
        fLines = this.doc.splitTextToSize(winAnsi(card.formula), innerW) as string[];
        h += fLines.length * 3.7 + 1.5;
      }
      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(8.4);
      const pBlocks = card.paragraphs.map(
        (p) => this.doc.splitTextToSize(winAnsi(p), innerW) as string[],
      );
      for (const lines of pBlocks) {
        h += lines.length * 3.9 + 1.6;
      }
      return { h, tLines, fLines, pBlocks };
    };

    const mL = measure(left);
    const mR = measure(right);
    const rowH = Math.max(mL.h, mR.h);

    this.ensureSpace(rowH + 3);

    const drawCol = (
      x: number,
      card: typeof left,
      m: ReturnType<typeof measure>,
    ) => {
      this.setColorFill(C_CREMA_SUAVE);
      this.setColorDraw(C_BORDE);
      this.doc.setLineWidth(0.3);
      this.doc.rect(x, this.y, colW, rowH, 'FD');

      let cy = this.y + padY + 2.8;
      if (card.kicker) {
        this.doc.setFont('courier', 'bold');
        this.doc.setFontSize(7.4);
        this.setColorText(C_BRONCE);
        this.doc.text(winAnsi(card.kicker), x + padX, cy);
        cy += 4.2;
      }

      this.doc.setFont('times', 'bold');
      this.doc.setFontSize(11);
      this.setColorText(C_BOSQUE);
      this.doc.text(m.tLines, x + padX, cy, { lineHeightFactor: 1.2 });
      cy += m.tLines.length * 4.8 + 1.5;

      if (m.fLines.length > 0) {
        this.doc.setFont('courier', 'bold');
        this.doc.setFontSize(7.6);
        this.setColorText(C_BRONCE);
        this.doc.text(m.fLines, x + padX, cy, { lineHeightFactor: 1.25 });
        cy += m.fLines.length * 3.7 + 1.5;
      }

      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(8.4);
      this.setColorText(C_TEXTO);
      for (const lines of m.pBlocks) {
        this.doc.text(lines, x + padX, cy, { lineHeightFactor: 1.35 });
        cy += lines.length * 3.9 + 1.6;
      }
    };

    drawCol(MARGIN_X, left, mL);
    drawCol(MARGIN_X + colW + gap, right, mR);
    this.y += rowH + 4;
  }

  drawColorLegendBand(
    title: string,
    dark: boolean,
    items: Array<{ swatch: RGB; name: string; range: string }>,
  ) {
    const pad = 4.5;
    const rowH = 6.2;
    const boxH = pad * 2 + 6 + items.length * rowH + 1;
    this.ensureSpace(boxH + 3);

    this.setColorFill(dark ? C_NOCHE : C_CREMA_SUAVE);
    this.setColorDraw(dark ? C_INDIGO : C_BORDE);
    this.doc.setLineWidth(0.3);
    this.doc.rect(MARGIN_X, this.y, CONTENT_W, boxH, 'FD');

    let cy = this.y + pad + 3;
    this.doc.setFont('courier', 'bold');
    this.doc.setFontSize(8);
    this.setColorText(dark ? [165, 180, 252] : C_BRONCE);
    this.doc.text(winAnsi(title.toUpperCase()), MARGIN_X + pad, cy);
    cy += 5.5;

    for (const item of items) {
      this.setColorFill(item.swatch);
      this.setColorDraw(dark ? [247, 244, 235] : C_BOSQUE);
      this.doc.setLineWidth(0.15);
      this.doc.rect(MARGIN_X + pad, cy - 3, 3.2, 3.2, 'FD');

      this.doc.setFont('helvetica', 'bold');
      this.doc.setFontSize(8.4);
      this.setColorText(dark ? C_PAPEL : C_BOSQUE);
      this.doc.text(winAnsi(item.name), MARGIN_X + pad + 5.5, cy);

      this.doc.setFont('courier', 'normal');
      this.doc.setFontSize(7.8);
      this.setColorText(dark ? [180, 198, 190] : C_TEXTO_SUAVE);
      this.doc.text(winAnsi(item.range), PAGE_W - MARGIN_X - pad, cy, { align: 'right' });
      cy += rowH;
    }

    this.y += boxH + 4;
  }

  drawCsvSchemaTable() {
    const colWidths = [56, 24, CONTENT_W - 80];
    const headerH = 7.5;

    const drawHeader = () => {
      this.setColorFill([242, 238, 225]);
      this.setColorDraw(C_BORDE);
      this.doc.setLineWidth(0.25);
      this.doc.rect(MARGIN_X, this.y, CONTENT_W, headerH, 'FD');

      this.doc.setFont('helvetica', 'bold');
      this.doc.setFontSize(7.6);
      this.setColorText(C_BOSQUE);
      this.doc.text('COLUMNA / CAMPO', MARGIN_X + 2.5, this.y + 5);
      this.doc.text('TIPO', MARGIN_X + colWidths[0] + 2, this.y + 5);
      this.doc.text(winAnsi('USO BIOACÚSTICO Y GEOMÉTRICO'), MARGIN_X + colWidths[0] + colWidths[1] + 2, this.y + 5);
      this.y += headerH;
    };

    this.ensureSpace(headerH + 14);
    drawHeader();

    for (let idx = 0; idx < ESQUEMA_CSV_COLUMNAS.length; idx++) {
      const row = ESQUEMA_CSV_COLUMNAS[idx];
      this.doc.setFont('courier', 'bold');
      this.doc.setFontSize(7.2);
      const col1Lines = this.doc.splitTextToSize(winAnsi(row.columna), colWidths[0] - 4) as string[];
      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(7.6);
      const col3Lines = this.doc.splitTextToSize(winAnsi(row.descripcion), colWidths[2] - 4) as string[];

      const lineCount = Math.max(col1Lines.length, col3Lines.length);
      const rowH = Math.max(6.2, lineCount * 3.7 + 2.8);

      if (this.y + rowH > CONTENT_BOTTOM) {
        this.doc.addPage();
        this.y = CONTENT_TOP;
        drawHeader();
      }

      this.setColorFill(idx % 2 === 0 ? [255, 255, 255] : C_CREMA_SUAVE);
      this.setColorDraw(C_BORDE);
      this.doc.setLineWidth(0.2);
      this.doc.rect(MARGIN_X, this.y, CONTENT_W, rowH, 'FD');

      this.doc.setFont('courier', 'bold');
      this.doc.setFontSize(7.2);
      this.setColorText(C_BOSQUE);
      this.doc.text(col1Lines, MARGIN_X + 2.5, this.y + 4.1, { lineHeightFactor: 1.25 });

      this.doc.setFont('courier', 'normal');
      this.doc.setFontSize(7.2);
      this.setColorText(C_BRONCE);
      this.doc.text(winAnsi(row.tipo), MARGIN_X + colWidths[0] + 2, this.y + 4.1);

      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(7.6);
      this.setColorText(C_TEXTO);
      this.doc.text(col3Lines, MARGIN_X + colWidths[0] + colWidths[1] + 2, this.y + 4.1, {
        lineHeightFactor: 1.25,
      });

      this.y += rowH;
    }

    this.y += 4;
  }

  applyRunningHeadersAndFooters() {
    const totalPages = this.doc.getNumberOfPages();
    for (let p = 2; p <= totalPages; p++) {
      this.doc.setPage(p);

      // Cabecera sutil
      this.doc.setFont('helvetica', 'bold');
      this.doc.setFontSize(7.5);
      this.setColorText(C_BRONCE);
      this.doc.text(
        winAnsi('ANIDA 360° — Manual Metodológico, Técnico y de Operación (I+D)'),
        MARGIN_X,
        13.5,
      );

      this.doc.setFont('times', 'italic');
      this.doc.setFontSize(8.5);
      this.setColorText(C_TEXTO_SUAVE);
      this.doc.text(
        winAnsi('Cartografía Bioacústica del Secano Costero'),
        PAGE_W - MARGIN_X,
        13.5,
        { align: 'right' },
      );

      this.setColorDraw(C_ORO);
      this.doc.setLineWidth(0.3);
      this.doc.line(MARGIN_X, 16, PAGE_W - MARGIN_X, 16);

      // Pie de página con paginación
      this.setColorDraw(C_BORDE);
      this.doc.setLineWidth(0.25);
      this.doc.line(MARGIN_X, PAGE_H - 15, PAGE_W - MARGIN_X, PAGE_H - 15);

      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(7.5);
      this.setColorText(C_TEXTO_SUAVE);
      this.doc.text(
        winAnsi('Observatorio Bioacústico ANIDA 360° · Región de O\'Higgins, Chile'),
        MARGIN_X,
        PAGE_H - 10,
      );

      this.doc.setFont('courier', 'bold');
      this.doc.setFontSize(8);
      this.setColorText(C_BOSQUE);
      this.doc.text(
        winAnsi(`Página ${p} de ${totalPages}`),
        PAGE_W - MARGIN_X,
        PAGE_H - 10,
        { align: 'right' },
      );
    }
  }
}

export async function exportarManualCompletoPdf(): Promise<void> {
  const logo = await cargarLogoComoPng();
  const pdf = new EditorialPdfBuilder();

  // PORTADA
  pdf.drawCover(logo);

  // ===========================================================================
  // SECCIÓN 01: METODOLOGÍA CIENTÍFICA Y MATEMÁTICA (I+D)
  // ===========================================================================
  pdf.startNewPage();
  pdf.drawSectionBanner(
    'Apartado 01 · Metodología Científica y Matemática (I+D)',
    'Del audio de campo a la cartografía esférica de timbre 3D',
    'ANIDA 360° transforma grabaciones bioacústicas en coordenadas espaciales sin reducción dimensional estocástica (sin UMAP ni t-SNE): cada punto en la bóveda corresponde a una micro-ventana determinista de 30 ms cuya posición (X, Y, Z) representa propiedades físicas reproducibles del espectro.',
  );

  pdf.drawTwoColCards(
    {
      kicker: 'FASE 01 · DECODIFICACIÓN (30 ms / ventana)',
      title: 'Segmentación y preservación de tasa de muestreo',
      paragraphs: [
        'Modo Audible (20 Hz – 20 kHz): remuestreo determinista a 48.000 Hz mono mediante OfflineAudioContext, segmentando en ventanas contiguas de 1.440 muestras (WINDOW_SECONDS = 0.03 s, HOP_SECONDS = 0.03 s).',
        'Modo Ultrasónico (20 kHz – 96 kHz): decodificador RIFF/WAV nativo (PCM 8/16/24/32-bit y Float32) que lee la cabecera sin pasar por el remuestreo del hardware, conservando 96 kHz o 192 kHz originales.',
      ],
    },
    {
      kicker: 'FASE 02 · FFT RADIX-2 (Hann · 2048 pts)',
      title: 'Resolución frecuencial y cálculo de bandas',
      paragraphs: [
        'Cada micro-ventana de 30 ms se pondera con una ventana de Hann y se transforma vía FFT Radix-2 de 2.048 puntos (23,44 Hz/bin a 48 kHz; escala dinámica hasta 16.384 pts en altas tasas de muestreo).',
        'Se integran energías normalizadas en tres bandas territoriales: Graves (oleaje y viento), Medios (bosque y sotobosque) y Agudos (coro aviar o ecolocalización).',
      ],
    },
  );

  pdf.drawSubHeading('Fase 03 · Significado matemático de los ejes en la bóveda 360°');

  pdf.drawTwoColCards(
    {
      kicker: 'EJE X · BRILLO FRECUENCIAL',
      title: 'Centroide Espectral (C)',
      formula: 'log2(max(45, Sum(f * |X(f)|) / Sum(|X(f)|)))',
      paragraphs: [
        'Ubica el baricentro frecuencial en Hz ponderado por magnitud. Separa de forma nítida el oleaje grave de los trinos agudos y barridos FM ultrasónicos.',
      ],
    },
    {
      kicker: 'EJE Y · PUREZA TONAL',
      title: 'Dispersión Espectral (sigma)',
      formula: 'log2(max(35, sqrt(Sum((f - C)^2 * |X(f)|) / Sum(|X(f)|))))',
      paragraphs: [
        'Mide la desviación estándar respecto al centroide. Silbidos tonales puros caen en la zona baja; viento costero o chasquidos amplios se desplazan hacia arriba.',
      ],
    },
  );

  pdf.drawTwoColCards(
    {
      kicker: 'EJE Z · DINÁMICA TEMPORAL',
      title: 'Flujo Espectral (F)',
      formula: 'log1p(sqrt(Sum(max(0, |X_t(k)| - |X_{t-1}(k)|)^2)) * 24)',
      paragraphs: [
        'Captura las variaciones positivas cuadro a cuadro del espectro normalizado: ataques percusivos, sílabas rápidas y modulación de frecuencia.',
      ],
    },
    {
      kicker: 'ESCALA DE NODO · ENERGÍA',
      title: 'Amplitud RMS y Bóveda Esférica 360°',
      formula: 'clamp((RMS / P98)^0.78, 0.06, 1.0) · Radio: 15.0 u – 32.0 u',
      paragraphs: [
        'Cada eje se centra en su mediana y se normaliza con tanh(0.85 * (v - P50) / span) sobre percentiles P04-P96, proyectándose en un astrolabio de 35.0 u con azimut y elevación exportables.',
      ],
    },
  );

  pdf.drawTwoColCards(
    {
      kicker: 'FASE 04 · RECONOCIMIENTO NEURONAL',
      title: 'BirdNET ONNX (WebGPU/WASM) + Cruce Regional',
      paragraphs: [
        'En paralelo a las micro-ventanas de 30 ms, el motor verifica la disponibilidad de birdnet.onnx (cargado por el usuario o servido en /api/media/birdnet.onnx).',
        'Ejecuta inferencia por lotes de macro-ventanas de 3,0 s (144.000 muestras, salto 0,5 s) priorizando WebGPU con respaldo WASM multi-hilo, junto al cruce espectral calibrado para especies del Secano Costero.',
      ],
    },
    {
      kicker: 'FASE 05 · LIMPIEZA Y RESÍNTESIS OVERLAP-ADD',
      title: 'Sustracción Espectral y Puerta de Planitud',
      paragraphs: [
        'Filtro Pasa-Altos de 4.o orden en cascada (2 x BiquadFilterNode: 800-2.200 Hz en audible o 20-46 kHz en ultrasónico) más estimación del piso de ruido mediante percentil 20 (P20) por bin.',
        'Puerta de Planitud Espectral (cociente media geométrica/aritmética) y resíntesis STFT/ISTFT Hann (FFT 2048, hop 512, suavizado de 5 bins) con crossfades raised-cosine de 10 ms (máscara) y 15 ms (extracción por especie).',
      ],
    },
  );

  // ===========================================================================
  // SECCIÓN 02: MANUAL DE USO — MODO USUARIO / VISITANTE
  // ===========================================================================
  pdf.startNewPage();
  pdf.drawSectionBanner(
    'Apartado 02 · Manual de Uso — Modo Usuario / Visitante',
    'Cómo navegar, leer frecuencias y entrenar el oído en ANIDA 360°',
    'La plataforma organiza la experiencia en cuatro apartados complementarios: Paisajes Sonoros (contemplación 20 Hz – 20 kHz), Estudio Acústico (análisis y limpieza local), Espectro Ultrasónico (20 kHz – 96 kHz) y Recorridos 360° territoriales.',
  );

  pdf.drawCard({
    kicker: 'NAVEGACIÓN Y CÁMARA',
    title: 'Controles dentro de la bóveda 360° y Estela / Lifetime',
    paragraphs: [
      '1. Bóveda 360°: Haz clic y arrastra desde el centro del astrolabio para rotar la vista esférica; utiliza la rueda del ratón o pellizco para acercar o alejar (FOV / Zoom 1 u – 65 u).',
      '2. Modos de Giro (con Auto-Rotar): elige Orbital (giro ecuatorial constante), Predictivo (sigue orgánicamente el centroide de los cantos en reproducción) o Inmersivo (deriva suave en múltiples ejes).',
      '3. Slider Estela / Lifetime (0.1s – 5.0s): ajusta en tiempo real durante cuántos segundos permanecen iluminados los destellos y los hilos finos multicolores de 1 píxel tras cada evento vocal.',
    ],
  });

  pdf.drawCard({
    kicker: 'ENTRENAMIENTO AUDITIVO Y CONTEMPLACIÓN',
    title: 'Mostrar Nombres en 3D, Ficha Característica y Audio Propio',
    paragraphs: [
      '• Reconocimiento a oído ciego: en Paisajes Sonoros y Estudio Acústico puedes apagar y encender libremente «Mostrar Nombres en 3D» y «Ficha Característica». Apágalos para entrenar la identificación auditiva y actívalos al instante para verificar especie, nombre científico, banda en Hz y rasgos diagnósticos.',
      '• Modo Contemplación: oculta paneles, ejes y barras dejando únicamente la bóveda espacial activa y el sonido territorial.',
      '• Procesamiento local en Estudio Acústico: sube archivos .wav, .mp3 o .ogg (y opcionalmente un modelo .onnx) o importa un pasaje.json previo; toda la matemática y limpieza corre en tu navegador sin enviar grabaciones privadas a servidores externos.',
    ],
  });

  pdf.drawColorLegendBand(
    'Escala Cromática · Espectro Audible (20 Hz – 20 kHz)',
    false,
    [
      { swatch: [46, 204, 113], name: 'Verde Esmeralda', range: '< 1.500 Hz · Oleaje, viento y voces graves' },
      { swatch: [0, 210, 211], name: 'Turquesa', range: '1.500 – 3.000 Hz · Sotobosque y reclamos' },
      { swatch: [254, 202, 87], name: 'Dorado Luminoso', range: '3.000 – 5.500 Hz · Paseriformes y cantos principales' },
      { swatch: [255, 107, 107], name: 'Coral', range: '5.500 – 8.500 Hz · Trinos finos y agudos' },
      { swatch: [255, 159, 243], name: 'Magenta', range: '> 8.500 Hz · Sobretonos e insectos' },
    ],
  );

  pdf.drawColorLegendBand(
    'Escala Cromática · Espectro Ultrasónico (20 kHz – 96 kHz · Escucha Ralentizada 0.15x)',
    true,
    [
      { swatch: [99, 102, 241], name: 'Índigo Profundo', range: '20 – 35 kHz · Insectos nocturnos y bajas FM' },
      { swatch: [139, 92, 246], name: 'Ultravioleta', range: '35 – 55 kHz · Barridos FM de quirópteros' },
      { swatch: [217, 70, 239], name: 'Magenta UV', range: '55 – 75 kHz · Pulsos de aproximación y caza' },
      { swatch: [248, 250, 252], name: 'Blanco Estelar', range: '> 75 kHz · Armónicos de altísima frecuencia' },
    ],
  );

  // ===========================================================================
  // SECCIÓN 03: MANUAL DE OPERACIÓN — MODO ADMINISTRADOR / CUIDADOR
  // ===========================================================================
  pdf.startNewPage();
  pdf.drawSectionBanner(
    'Apartado 03 · Manual de Operación — Modo Administrador / Cuidador',
    'Limpieza quirúrgica, extracción por especie, Cloudflare R2 + D1 y exportación 3D',
    'El acceso de administrador se abre mediante doble clic o pulsación continua de 3 segundos sobre el logotipo ANIDA (o Ctrl+Shift+A). En producción se verifica el secreto ADMIN_PASSCODE en Cloudflare Workers o la clave protegida con PBKDF2 en D1.',
  );

  pdf.drawCard({
    kicker: 'PROTOCOLO RECOMENDADO EN ESTUDIO ACÚSTICO',
    title: 'Flujo óptimo de limpieza quirúrgica en 3 pasos',
    paragraphs: [
      'Paso 1 — Barrido Espectral (1. Filtro Espectral): ajusta el deslizador «Aislamiento de Aves» (habitualmente 25%-45%) para atenuar oleaje, viento y ruido estacionario bajo el corte en Hz sin afectar las sílabas tonales.',
      'Paso 2 — Aislamiento Espacial (4. Lazo): rota la cámara para separar el cúmulo de interés y traza un polígono cerrado alrededor del canto deseado. Al soltar, todo nodo exterior queda silenciado de inmediato.',
      'Paso 3 — Refinamiento Fino (3. Pincel 3D y 2. Selección por Clic): elimina clics o ecos residuales con el Pincel 3D (radio 1.0–12.0 u) o alterna nodos individuales haciendo clic. Cualquier acción puede revertirse con Deshacer (Ctrl+Z, hasta 30 pasos).',
    ],
  });

  pdf.drawTwoColCards(
    {
      kicker: 'INDIVIDUALIZACIÓN DE ESPECIES',
      title: 'Extracción y edición de Fichas Características',
      paragraphs: [
        'En el panel «Especies Detectadas en este Pasaje», pulsa Aislar Especie o Escuchar solo esta ave para auditar los segmentos recortados con crossfade de 15 ms.',
        'Con sesión Administrador activa, edita inline la Ficha Característica (nombre común, científico, hábitat, rango Hz y notas) y guarda el ave en «Registros por Especie» (Guardar en Nube), o publica todo el paisaje con «Publicar Pasaje Completo».',
      ],
    },
    {
      kicker: 'CLOUDFLARE R2 + D1 Y RECORRIDOS 360°',
      title: 'Publicación multimedia y archivo',
      paragraphs: [
        'En Publicar Recorrido 360° carga panoramas equirectangulares 2:1 (.jpg, .png, .webp, .mp4, .webm), audio ambiental y pasaje.json para encender la Constelación Sonora 3D sobre la escena.',
        'Límite por petición al Worker: ~23 MiB. Si un WAV limpio supera ese umbral, el panel lo codifica automáticamente a MP3 antes de guardarlo en R2 y registrar sus metadatos en D1.',
      ],
    },
  );

  pdf.drawSubHeading('Esquema de exportación _matematica_puntos.csv y pasaje.json (TouchDesigner / Blender / Unreal)');
  pdf.drawCard({
    kicker: 'INTEROPERABILIDAD 3D (UTF-8 CON BOM)',
    title: 'Importación en motores en tiempo real',
    paragraphs: [
      'En TouchDesigner importa el CSV mediante Table DAT -> DAT to CHOP/SOP asignando x_esfera, y_esfera y z_esfera a instanciación GEO y centroide_hz / amplitud a color y escala. El archivo pasaje.json incluye adicionalmente el bloque resumen matematica3D (radioMinEsfera, radioMaxEsfera, ejesTimbre, estadisticasFrecuencia y conteo activo/silenciado).',
    ],
  });
  pdf.drawCsvSchemaTable();

  // ===========================================================================
  // SECCIÓN 04: UTILIDADES PRÁCTICAS Y APLICACIONES REALES
  // ===========================================================================
  pdf.startNewPage();
  pdf.drawSectionBanner(
    'Apartado 04 · Utilidades Prácticas y Aplicaciones Reales',
    'Ciencia aplicada, conservación territorial, museografía y educación ambiental',
    'La proyección determinista del espacio de timbre transforma el navegador en una estación portátil de bioacústica para el Secano Costero de O\'Higgins y ecosistemas análogos.',
  );

  pdf.drawTwoColCards(
    {
      kicker: '01 · CONSERVACIÓN TERRITORIAL',
      title: 'Monitoreo ecológico no invasivo',
      paragraphs: [
        'Permite evaluar biodiversidad aviar y riqueza vocal en humedales salobres (Cáhuil, Petrel), acantilados (Punta de Lobos) y bosques esclerófilos (Pañul, Ciruelos, Alto Ramírez) mediante grabadoras pasivas sin perturbar nidificación ni rutas migratorias.',
        'Indicadores exportables: porcentaje Aves / Bosque / Atmósfera, riqueza de especies y bandas de frecuencia por localidad.',
      ],
    },
    {
      kicker: '02 · FOTOGRAMETRÍA SONORA',
      title: 'Rescate y limpieza intuitiva de grabaciones',
      paragraphs: [
        'Al separar espacialmente Centroide, Dispersión y Flujo, el viento costero y la rompiente oceánica forman masas separadas de las vocalizaciones tonales.',
        'El investigador recorta en 3D grabaciones contaminadas en campo y exporta pistas limpias en WAV, MP3 u OGG listas para sonotecas y análisis posteriores.',
      ],
    },
  );

  pdf.drawTwoColCards(
    {
      kicker: '03 · BIOACÚSTICA NOCTURNA',
      title: 'Detección de fauna críptica y ultrasónica',
      paragraphs: [
        'Inspección directa de registros a 96 kHz y 192 kHz de quirópteros (Tadarida brasiliensis, Myotis chiloensis) e insectos estridulantes sin submuestreo destructivo.',
        'La expansión temporal a 0.15x traslada los barridos FM ultrasónicos (20 kHz – 96 kHz) al rango audible para su estudio en campo y gabinete.',
      ],
    },
    {
      kicker: '04 · MUSEOGRAFÍA Y EDUCACIÓN',
      title: 'Instalaciones 360°, domos y ciencia ciudadana',
      paragraphs: [
        'Los archivos pasaje.json y _matematica_puntos.csv alimentan sistemas de partículas en TouchDesigner, Blender y Unreal Engine para exposiciones museográficas y domos 360°.',
        'Los recorridos equirectangulares y las fichas editables sirven como material didáctico interactivo en escuelas y talleres de escucha territorial.',
      ],
    },
  );

  // Numeración y encabezados editoriales en páginas 2..N
  pdf.applyRunningHeadersAndFooters();

  pdf.doc.save('ANIDA360_Manual_Completo_ID.pdf');
}
