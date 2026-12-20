export type Locale = 'en' | 'zh';

export type AttributionScope = 'control' | 'component' | 'scene';

export type AtlasModeId = 'map' | 'studio' | 'issues' | 'diff';

export type QuickstartTabId = 'cli' | 'example' | 'skill';

export interface AttributionAssertion {
  key: string;
  passed: boolean;
  note: Record<Locale, string>;
}

export interface AttributionCase {
  scope: AttributionScope;
  badge: Record<Locale, string>;
  title: Record<Locale, string>;
  summary: Record<Locale, string>;
  friction: 'hesitation' | 'mismatch' | 'frustrated';
  targetPath: string;
  hotspot: { x: number; y: number; w: number; h: number; label: string };
  secondaryHotspot?: { x: number; y: number; w: number; h: number; label: string };
  yaml: string;
  assertions: AttributionAssertion[];
  fixHint: Record<Locale, string>;
}

export interface AtlasModeSpec {
  id: AtlasModeId;
  index: string;
  title: Record<Locale, string>;
  subtitle: Record<Locale, string>;
  highlights: Record<Locale, string[]>;
}

export interface CleanroomStage {
  step: string;
  title: Record<Locale, string>;
  tag: Record<Locale, string>;
  desc: Record<Locale, string>;
  guardrail: Record<Locale, string>;
}

export interface CliCommand {
  cmd: string;
  tag: string;
  desc: Record<Locale, string>;
}

export interface QuickstartTab {
  id: QuickstartTabId;
  label: Record<Locale, string>;
  caption: Record<Locale, string>;
  code: string;
}
