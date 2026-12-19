declare module 'usercss-meta' {
  interface Variable {
    type: string;
    name: string;
    label: string;
    default: string | number;
    options?: { name: string; label: string; value: string }[];
    min?: number;
    max?: number;
    step?: number;
    units?: string;
  }
  export function createParser(options: { mandatoryKeys: string[] }): {
    parse(source: string): { metadata: { vars?: Record<string, Variable> } };
  };
}
