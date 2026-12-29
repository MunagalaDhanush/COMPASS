export type Kind = 'number' | 'text' | 'date';
export type Column = { name: string; type: Kind; note?: string; personal?: boolean; missing?: number; distinct?: number; values?: string[] };
export type Table = { name: string; about: string; rows: number; key?: string; columns: Column[]; from?: string; to?: string; avoid?: string };
/** Many rows of `from` point to one row of `to`. */
export type Link = { from: string; fromCol: string; to: string; toCol: string; /** Not every row has a match. Rows without one get this name. */ none?: string };
export type Format = 'money' | 'number' | 'percent' | 'days';
/** `row` is worked out for each row of `fact` and then added up, averaged or counted. A ratio divides two other measures. */
export type Metric = {
  id: string; name: string; about: string; words: string[]; format: Format; good: 'up' | 'down' | 'none';
  fact?: string; how?: 'sum' | 'avg' | 'count'; row?: string; ratio?: [string, string]; per?: number;
  dax: string; act?: string; drivers?: string[]; /** The grouping that puts a suspicion about this measure to the test. */ test?: string;
};
export type Dim = { id: string; name: string; many: string; words: string[]; table: string; column: string };
export type Rule = { sql: string; table: string; why: string; column: string };
export type Model = {
  tables: Table[]; links: Link[]; metrics: Metric[]; dims: Dim[]; date?: { table: string; column: string }; rules: Rule[];
  /** Facts that keep their own date or their own copy of a field. */
  own: Record<string, { date?: string; dims?: Record<string, string> }>;
  /** The day after the last day of data. */
  today: string; first: string;
};
export type Period = { label: string; from: string; to: string };
export type Compare = 'year' | 'before' | 'none';
export type Filter = { dim: string; value: string };
/** One question, in a form that can be turned into SQL. */
export type Ask = { /** Keep only these groups. */ only?: { dim: string; values: string[] }; id: string; title: string; why: string; metrics: string[]; by: string[]; period: Period; compare: Compare; filters: Filter[]; top?: number };
export type Cell = string | number | null;
export type Result = { columns: string[]; rows: Cell[][]; ms: number; more: boolean };
export type Shape = 'number' | 'line' | 'bar' | 'change' | 'grid' | 'dots' | 'table';
export type Tip = { id: string; level: 'fix' | 'warn' | 'idea'; text: string; why?: string; sql?: string; button?: string };
export type Check = { ok: boolean | null; text: string };
export type Brief = {
  goal: string; metric: string; related: string[]; period: Period; compare: Compare; filters: Filter[]; audience: string; due: string;
  unclear: { question: string; assume: string }[]; suspects: string[]; only?: { dim: string; values: string[] };
};
/** One piece of work: a question, its SQL, and what came back. */
export type Item = { ask: Ask; sql: string; edited: boolean; result?: Result; error?: string; checks?: Check[]; shape?: Shape; ran?: string; pinned: boolean; /** What is in the editor, when it differs from what ran. */ draft?: string };
export type StepId = 'request' | 'data' | 'query' | 'visualize' | 'report' | 'present';
export type Note = { at: string; step: StepId; text: string; kind: 'did' | 'problem' | 'solved' | 'decided' };
export type Report = { title: string; summary: string; points: { item: string; heading: string; text: string }[]; actions: string[]; limits: string[]; audience: 'leaders' | 'finance' | 'team' };
export type Space = {
  id: string; name: string; source: 'sample' | 'files'; request: string; brief?: Brief; picks: string[]; items: Item[]; now: string;
  report?: Report; notes: Note[]; step: StepId; made: string; practice: { question: string; answer: string; score: number }[]; files?: { name: string; text: string }[]; links?: Link[];
};
export const STEPS: { id: StepId; name: string; short: string }[] = [
  { id: 'request', name: 'Request', short: 'Work out what is really being asked' },
  { id: 'data', name: 'Data', short: 'Find the tables you can trust' },
  { id: 'query', name: 'Query', short: 'Write the SQL and check it' },
  { id: 'visualize', name: 'Visualize', short: 'Pick charts and Power BI measures' },
  { id: 'report', name: 'Report', short: 'Draft the report for management' },
  { id: 'present', name: 'Present', short: 'Practice the hard questions' },
];
