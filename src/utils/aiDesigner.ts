import {
  AiBeadLegendEntry,
  AiExplicitBeadSpec,
  AiRawDesignPayload,
  AiRawResponsePayload,
  CompiledAiDesign,
} from '../types/ai';
import {
  BeadItem,
  PatronMaskKey,
  ProjectState,
  ShapeKind,
  WeavingType,
} from '../types/studio';
import {
  canPlaceBeadItem,
  clampGridSize,
  DEFAULT_IMAGE_ADJUSTMENTS,
  getTemplateById,
  isPatronCellActive,
  PATRON_TEMPLATES,
  SHAPE_CATALOG,
  summarizeBeadInventory,
} from './patternEngine';

const VALID_SHAPES = new Set<ShapeKind>(SHAPE_CATALOG.map((s) => s.id));

const HEX_COLOR_RE = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/;

export function normalizeHexColor(
  raw: string | undefined,
  fallback = '#1D4ED8'
): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return fallback;
  if (trimmed.length === 4) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return trimmed.toUpperCase();
}

export function normalizeShapeKind(
  raw: string | undefined,
  fallback: ShapeKind = 'circle'
): ShapeKind {
  if (!raw || typeof raw !== 'string') return fallback;
  const lower = raw.trim().toLowerCase() as ShapeKind;
  return VALID_SHAPES.has(lower) ? lower : fallback;
}

export function clampCellScale(raw: number | undefined, fallback = 84): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.min(100, Math.max(20, Math.round(raw)));
}

export function normalizeRotation(raw: number | undefined, fallback = 0): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  const rounded = Math.round(raw);
  if (rounded === 360) return 360;
  return ((rounded % 360) + 360) % 360;
}

export function clampOpacity(raw: number | undefined, fallback = 100): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.min(100, Math.max(10, Math.round(raw)));
}

function parsePatternRowTokens(rowStr: string): string[] {
  const trimmed = rowStr.trim();
  if (!trimmed) return [];
  if (/\s/.test(trimmed)) {
    return trimmed.split(/\s+/).filter(Boolean);
  }
  return Array.from(trimmed);
}

/**
 * Extracts a JSON object from raw LLM text (handles markdown code fences or surrounding prose).
 */
export function extractJsonFromAiResponse(rawText: string): AiRawResponsePayload {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Réponse vide de l’assistant IA.');
  }

  const candidates: string[] = [trimmed];

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    candidates.unshift(fenceMatch[1].trim());
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Partial<AiRawResponsePayload>;
        const message =
          typeof obj.message === 'string' && obj.message.trim()
            ? obj.message.trim()
            : obj.design
              ? 'Voici le patron conçu selon votre demande.'
              : trimmed;
        return {
          message,
          design:
            obj.design && typeof obj.design === 'object'
              ? obj.design
              : null,
        };
      }
    } catch {
      // Try next candidate
    }
  }

  // Fallback: model replied in plain conversational text without JSON
  return {
    message: trimmed,
    design: null,
  };
}

function buildBeadFromSpec(
  spec: {
    col: number;
    row: number;
    colSpan?: number;
    rowSpan?: number;
    shape?: ShapeKind;
    color: string;
    cellScale?: number;
    rotation?: number;
    opacity?: number;
    name?: string;
  },
  idPrefix: string
): BeadItem {
  const shape = normalizeShapeKind(spec.shape, 'circle');
  const shapeLabel =
    SHAPE_CATALOG.find((s) => s.id === shape)?.label ?? 'Perle';
  const colSpan =
    typeof spec.colSpan === 'number' && Number.isFinite(spec.colSpan)
      ? Math.max(1, Math.min(6, Math.round(spec.colSpan)))
      : 1;
  const rowSpan =
    typeof spec.rowSpan === 'number' && Number.isFinite(spec.rowSpan)
      ? Math.max(1, Math.min(6, Math.round(spec.rowSpan)))
      : 1;

  return {
    id: `${idPrefix}-${spec.row}-${spec.col}-${Math.random().toString(36).slice(2, 6)}`,
    name:
      typeof spec.name === 'string' && spec.name.trim()
        ? spec.name.trim().slice(0, 48)
        : shapeLabel,
    kind: 'shape',
    col: Math.round(spec.col),
    row: Math.round(spec.row),
    colSpan,
    rowSpan,
    shape,
    color: normalizeHexColor(spec.color, '#D97706'),
    imageAdjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
    cellScale: clampCellScale(spec.cellScale, 84),
    rotation: normalizeRotation(spec.rotation, 0),
    opacity: clampOpacity(spec.opacity, 100),
  };
}

function removeOverlappingItems(
  items: BeadItem[],
  col: number,
  row: number,
  colSpan: number,
  rowSpan: number
): BeadItem[] {
  const right = col + colSpan - 1;
  const bottom = row + rowSpan - 1;
  return items.filter((item) => {
    const iRight = item.col + item.colSpan - 1;
    const iBottom = item.row + item.rowSpan - 1;
    return right < item.col || col > iRight || bottom < item.row || row > iBottom;
  });
}

/**
 * Compiles an AI design payload into a validated ProjectState respecting masks and no-overlap rules.
 */
export function compileAiDesignToProjectState(
  rawDesign: AiRawDesignPayload,
  fallbackState?: ProjectState
): CompiledAiDesign {
  const resolvedTemplate = getTemplateById(
    rawDesign.templateId ?? fallbackState?.templateId ?? 'planche-libre'
  );
  const maskKey: PatronMaskKey = resolvedTemplate.maskKey;

  const gridCols = clampGridSize(
    typeof rawDesign.gridCols === 'number'
      ? rawDesign.gridCols
      : fallbackState?.gridCols ?? resolvedTemplate.defaultCols
  );
  const gridRows = clampGridSize(
    typeof rawDesign.gridRows === 'number'
      ? rawDesign.gridRows
      : fallbackState?.gridRows ?? resolvedTemplate.defaultRows
  );

  const weavingType: WeavingType =
    rawDesign.weavingType === 'peyote' || rawDesign.weavingType === 'loom'
      ? rawDesign.weavingType
      : fallbackState?.weavingType ?? 'loom';

  const backgroundColor = normalizeHexColor(
    rawDesign.backgroundColor,
    fallbackState?.backgroundColor ?? '#FFFFFF'
  );

  const showGrid =
    typeof rawDesign.showGrid === 'boolean'
      ? rawDesign.showGrid
      : fallbackState?.showGrid ?? true;

  const showThreads =
    typeof rawDesign.showThreads === 'boolean'
      ? rawDesign.showThreads
      : fallbackState?.showThreads ?? false;

  const idPrefix = `ai-${Date.now()}`;
  let items: BeadItem[] = [];
  let skippedOutOfMaskCount = 0;
  let skippedOverlapCount = 0;

  // 1. Compile patternRows + legend if provided
  const legend = rawDesign.legend ?? {};
  const patternRows = Array.isArray(rawDesign.patternRows)
    ? rawDesign.patternRows
    : [];

  for (let rIdx = 0; rIdx < Math.min(patternRows.length, gridRows); rIdx++) {
    const rowNum = rIdx + 1;
    const tokens = parsePatternRowTokens(String(patternRows[rIdx] ?? ''));
    for (let cIdx = 0; cIdx < Math.min(tokens.length, gridCols); cIdx++) {
      const colNum = cIdx + 1;
      const token = tokens[cIdx];
      if (!token || token === '.' || token === '_' || token === ' ') continue;

      const entry: AiBeadLegendEntry | null | undefined = legend[token];
      if (!entry || typeof entry !== 'object' || !entry.color) continue;

      if (!isPatronCellActive(maskKey, colNum, rowNum, gridCols, gridRows)) {
        skippedOutOfMaskCount += 1;
        continue;
      }

      const bead = buildBeadFromSpec(
        {
          col: colNum,
          row: rowNum,
          shape: entry.shape,
          color: entry.color,
          cellScale: entry.cellScale,
          rotation: entry.rotation,
          opacity: entry.opacity,
          name: entry.name,
        },
        idPrefix
      );

      const check = canPlaceBeadItem(items, bead, maskKey, gridCols, gridRows);
      if (check.ok) {
        items.push(bead);
      } else {
        skippedOverlapCount += 1;
      }
    }
  }

  // 2. Apply explicit beads (can add accents, multi-cell beads, or override cells cleanly)
  const explicitBeads: AiExplicitBeadSpec[] = Array.isArray(rawDesign.beads)
    ? rawDesign.beads
    : [];

  for (const spec of explicitBeads) {
    if (
      !spec ||
      typeof spec !== 'object' ||
      typeof spec.col !== 'number' ||
      typeof spec.row !== 'number' ||
      !spec.color
    ) {
      continue;
    }

    const candidate = buildBeadFromSpec(spec, idPrefix);

    // Clear any patternRows beads underneath explicit override before validation
    const withoutUnderlying = removeOverlappingItems(
      items,
      candidate.col,
      candidate.row,
      candidate.colSpan,
      candidate.rowSpan
    );

    const check = canPlaceBeadItem(
      withoutUnderlying,
      candidate,
      maskKey,
      gridCols,
      gridRows
    );
    if (check.ok) {
      items = [...withoutUnderlying, candidate];
    } else if (check.reason === 'inactive_cell' || check.reason === 'out_of_bounds') {
      skippedOutOfMaskCount += 1;
    } else {
      skippedOverlapCount += 1;
    }
  }

  const distinctColors = Array.from(
    new Set(items.map((item) => item.color.toUpperCase()))
  );
  const distinctShapes = Array.from(
    new Set(
      items
        .map((item) => item.shape)
        .filter((s): s is ShapeKind => Boolean(s))
    )
  );

  const projectName =
    typeof rawDesign.projectName === 'string' && rawDesign.projectName.trim()
      ? rawDesign.projectName.trim().slice(0, 60)
      : resolvedTemplate.name;

  return {
    projectName,
    state: {
      templateId: resolvedTemplate.id,
      backgroundColor,
      gridCols,
      gridRows,
      showThreads,
      showGrid,
      weavingType,
      items,
    },
    beadCount: items.length,
    distinctColors,
    distinctShapes,
    skippedOutOfMaskCount,
    skippedOverlapCount,
  };
}

/**
 * Serializes the current project state concisely so the AI can modify or advise on it.
 */
export function serializeProjectContextForAi(
  project: ProjectState,
  projectName: string
): string {
  const tpl = getTemplateById(project.templateId);
  const inventory = summarizeBeadInventory(project.items);
  const lines: string[] = [
    `Projet actif : "${projectName}"`,
    `- Patron : ${tpl.id} (${tpl.name}, masque="${tpl.maskKey}")`,
    `- Grille : ${project.gridCols} colonnes × ${project.gridRows} lignes`,
    `- Tissage : ${project.weavingType}`,
    `- Fond : ${project.backgroundColor}`,
    `- Nombre de perles posées : ${project.items.length}`,
  ];

  if (inventory.length > 0) {
    const topItems = inventory
      .slice(0, 8)
      .map((entry) => `${entry.label} (${entry.color}) ×${entry.count}`)
      .join(', ');
    lines.push(`- Inventaire : ${topItems}`);
  }

  // Provide compact ASCII preview when grid is moderate so AI can refine existing beads
  if (project.items.length > 0 && project.gridCols <= 36 && project.gridRows <= 36) {
    const keyByStyle = new Map<string, string>();
    const symbolPool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyz';
    let symbolIdx = 0;
    const legendDesc: string[] = [];

    const gridMatrix: string[][] = Array.from({ length: project.gridRows }, () =>
      Array.from({ length: project.gridCols }, () => '.')
    );

    for (const item of project.items) {
      if (item.kind !== 'shape') continue;
      const styleKey = `${item.shape ?? 'circle'}|${item.color}|${item.cellScale}|${item.rotation}`;
      let sym = keyByStyle.get(styleKey);
      if (!sym && symbolIdx < symbolPool.length) {
        sym = symbolPool[symbolIdx++];
        keyByStyle.set(styleKey, sym);
        legendDesc.push(
          `${sym}=${item.shape ?? 'circle'}:${item.color}:scale=${item.cellScale}:rot=${item.rotation}`
        );
      }
      if (!sym) sym = '*';
      for (let r = item.row; r < item.row + item.rowSpan; r++) {
        for (let c = item.col; c < item.col + item.colSpan; c++) {
          if (r >= 1 && r <= project.gridRows && c >= 1 && c <= project.gridCols) {
            gridMatrix[r - 1][c - 1] = sym;
          }
        }
      }
    }

    if (legendDesc.length > 0) {
      lines.push(`- Légende actuelle : ${legendDesc.join(' ; ')}`);
      lines.push('- Grille actuelle :');
      lines.push(gridMatrix.map((row) => row.join('')).join('\n'));
    }
  }

  return lines.join('\n');
}

export function buildAiDesignerSystemPrompt(
  currentProject?: { state: ProjectState; name: string } | null
): string {
  const templatesDoc = PATRON_TEMPLATES.map(
    (t) =>
      `  * "${t.id}" (${t.name}) : défaut ${t.defaultCols}×${t.defaultRows}, perles ${t.beadSizeMm}mm — ${t.description}`
  ).join('\n');

  const shapesDoc = SHAPE_CATALOG.map((s) => `"${s.id}" (${s.label})`).join(', ');

  const contextBlock = currentProject
    ? `\nCONTEXTE DU PROJET OUVERT :\n${serializeProjectContextForAi(
        currentProject.state,
        currentProject.name
      )}\nSi l'utilisateur demande de modifier ou améliorer le design actuel, base-toi sur ce contexte. S'il demande un tout nouveau sujet (ex. un bracelet peau de tigre alors que le projet ouvert est un sac), adapte le patron, la taille de grille et les perles au nouveau design demandé.`
    : `\nL'utilisateur part de zéro (écran d'accueil) : choisis le meilleur patron, la meilleure taille de grille, le type de tissage et toutes les perles adaptées à sa demande.`;

  return `Tu es l'assistant créatif expert d'« Atelier Trame », un logiciel de création de patrons et motifs de perlage (bijoux, bracelets, sacs et objets en perles).
Ta mission est d'aider des utilisateurs débutants qui ne savent pas manipuler le logiciel à obtenir immédiatement de superbes designs complets, réalistes, harmonieux et prêts à tisser.

CAPACITÉS DU LOGICIEL :
1. Patrons disponibles (templateId) :
${templatesDoc}
   Note sur les masques :
   - "planche-libre" : toutes les cases sont actives (idéal pour motifs rectangulaires, bandeaux continus, pixel art, bracelets droits).
   - "bracelet-manchette" : bande horizontale avec extrémités gauche/droite affinées pour fermoir (grille recommandée : 20 à 34 colonnes × 6 à 10 lignes).
   - Les autres patrons ("sac-main-perle", "coeur-perle", "pochette-rabat", "etoile-pendentif") découpent automatiquement les cases hors silhouette.

2. Types de tissage (weavingType) :
   - "loom" : tissage sur métier (rangées alignées en grille droite, idéal pour motifs géométriques, sacs, damiers).
   - "peyote" : tissage peyote (rangées paires décalées d'une demi-perle, idéal pour bracelets organiques, motifs peau de tigre/léopard, chevrons fluides).

3. Formes de perles disponibles (shape) :
   ${shapesDoc}

4. Propriétés de chaque perle :
   - color : n'importe quelle couleur hexadécimale "#RRGGBB" (choisis des palettes riches, nuancées et réalistes ! Ex. peau de tigre : #EA580C orange vif, #F59E0B ambre doré, #D97706 caramel, #7C2D12 brun foncé, #111827 noir onyx, #FEF3C7 crème ivoire).
   - cellScale : taille visuelle de la perle dans sa case, entier de 20 à 100 (ex. 86-94 pour perles principales denses, 68-78 pour accents délicats ou perles intermédiaires).
   - rotation : angle en degrés de 0 à 360 (très utile pour orienter "diamond", "triangle", "heart", "star", "cross" — par exemple 45, 90, 180, 270 pour créer des effets de rayures inclinées, chevrons ou fleurs).
   - opacity : 10 à 100 (100 par défaut).

FORMAT DE RÉPONSE STRICT :
Réponds TOUJOURS avec un unique objet JSON valide (sans texte hors JSON) respectant exactement cette structure :
{
  "message": "Réponse claire et chaleureuse en français expliquant tes choix (taille de grille, tissage, palette, formes, tailles et rotations) ou répondant à la question de l'utilisateur.",
  "design": {
    "projectName": "Nom court du design",
    "templateId": "bracelet-manchette",
    "gridCols": 26,
    "gridRows": 8,
    "weavingType": "peyote",
    "backgroundColor": "#FEF3C7",
    "showGrid": true,
    "showThreads": true,
    "legend": {
      "O": { "shape": "circle", "color": "#EA580C", "cellScale": 88, "rotation": 0, "name": "Orange tigre" },
      "A": { "shape": "circle", "color": "#F59E0B", "cellScale": 84, "rotation": 0, "name": "Ambre doré" },
      "B": { "shape": "diamond", "color": "#7C2D12", "cellScale": 82, "rotation": 45, "name": "Brun rayure" },
      "N": { "shape": "diamond", "color": "#111827", "cellScale": 86, "rotation": 45, "name": "Onyx noir" },
      "C": { "shape": "circle", "color": "#FEF3C7", "cellScale": 76, "rotation": 0, "name": "Ivoire" },
      ".": null
    },
    "patternRows": [
      "OOONNOOOAAABBOOONNOOOAAABB",
      "..."
    ],
    "beads": []
  }
}

RÈGLES IMPORTANTES :
- Quand l'utilisateur demande un design, un motif, une modification, des couleurs, une taille ou un style, génère TOUJOURS un objet "design" complet avec "patternRows" contenant exactement "gridRows" lignes et chaque ligne contenant "gridCols" symboles (1 caractère par case, ou séparés par des espaces).
- Utilise "beads" (tableau d'objets { col, row, colSpan?, rowSpan?, shape, color, cellScale, rotation, name }) uniquement si tu veux ajouter des perles spéciales multi-cases (colSpan/rowSpan) ou des accents ponctuels par-dessus patternRows.
- Si l'utilisateur pose uniquement une question théorique sans vouloir modifier/créer de motif (ex. "Comment lire ce patron ?"), tu peux mettre "design": null.
- Soigne particulièrement l'esthétique des motifs : pour un motif animalier (peau de tigre, zèbre, léopard), floral ou géométrique, dessine de vraies courbes/rayures organiques variées sur toutes les lignes, avec des nuances de couleurs, des variations de "cellScale" et de "rotation" pertinentes.${contextBlock}`;
}
