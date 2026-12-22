export type Locale = 'en' | 'zh';

export type CompareScenarioId = 'metadata' | 'overlap' | 'feedback';

export type AtlasModeId = 'map' | 'studio' | 'journeys' | 'diff';

export type QuickstartTabId = 'prompt' | 'skill' | 'example' | 'cli';

export interface CompareScenario {
  id: CompareScenarioId;
  label: Record<Locale, string>;
  task: Record<Locale, string>;
  traditionalTitle: Record<Locale, string>;
  traditionalChecks: Record<Locale, string[]>;
  traditionalVerdict: Record<Locale, string>;
  walkthroughTitle: Record<Locale, string>;
  walkthroughFindings: Record<Locale, string[]>;
  walkthroughVerdict: Record<Locale, string>;
  rootCause: Record<Locale, string>;
  takeaway: Record<Locale, string>;
}

export interface BiasPair {
  codingAi: Record<Locale, string>;
  firstUser: Record<Locale, string>;
}

export interface CleanroomStage {
  step: string;
  title: Record<Locale, string>;
  tag: Record<Locale, string>;
  desc: Record<Locale, string>;
  guardrail: Record<Locale, string>;
}

export interface AtlasModeSpec {
  id: AtlasModeId;
  index: string;
  hash: string;
  title: Record<Locale, string>;
  subtitle: Record<Locale, string>;
}

export interface QuickstartTab {
  id: QuickstartTabId;
  kind: 'prompt' | 'shell';
  label: Record<Locale, string>;
  caption: Record<Locale, string>;
  code: Record<Locale, string>;
}

export interface CliCommand {
  cmd: string;
  tag: string;
  desc: Record<Locale, string>;
}
