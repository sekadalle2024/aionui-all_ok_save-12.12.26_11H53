export type TableDesignMode = 'none' | 'with-design';

export type DesignModelingPresetId =
  | 'auto'
  | 'cartographie-d1'
  | 'programme-d2'
  | 'surveillance-echelon';

export interface TableHeaderCell {
  label: string;
  /** Index 0-basé de la colonne feuille de départ */
  colIndex: number;
  /** Nombre de colonnes fusionnées horizontalement (>= 1) */
  colSpan?: number;
  /** Nombre de lignes d'en-tête fusionnées verticalement (>= 1) */
  rowSpan?: number;
  /** Couleur de fond optionnelle (#RRGGBB) */
  bgColor?: string;
}

export interface TableBodyMerge {
  /** Index 0-basé de la ligne de corps dans table.rows */
  row: number;
  /** Index 0-basé de la colonne dans table.headers */
  col: number;
  /** Nombre de lignes fusionnées verticalement (>= 1) */
  rowSpan: number;
  /** Nombre de colonnes fusionnées horizontalement (>= 1) */
  colSpan: number;
}

export interface TableCellStyle {
  bgColor?: string;
  textColor?: string;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
}

export interface DesignModelingPresetInfo {
  id: DesignModelingPresetId;
  label: string;
  shortLabel: string;
  description: string;
}

export type N8nDesignModelingMode =
  | 'auto'
  | 'manuel'
  | 'intelligent'
  | 'librairie';

export interface N8nDesignBlock {
  id: string;
  title: string;
  niveau1: string;
  niveau2: string[];
  niveau3: Record<string, string[]>;
  colonnesCouvertes: string[];
  librarySourceId?: string;
}

export interface N8nDesignStepConfig {
  stepTitle: string;
  mode: N8nDesignModelingMode;
  nbLignes: number;
  blocks: N8nDesignBlock[];
  updatedAt: number;
}

