import { ApiError } from "./errors.js";

/** Reads fields from untrusted input and collects every problem, so a form can show them all at once. */
export class Fields {
  private readonly problems: Record<string, string> = {};
  private readonly input: Record<string, unknown>;

  constructor(input: unknown) {
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      throw new ApiError(400, "invalid", "Send a JSON object");
    }
    this.input = input as Record<string, unknown>;
  }

  has(name: string): boolean {
    return this.input[name] !== undefined;
  }

  fail(name: string, message: string): void {
    this.problems[name] ??= message;
  }

  text(name: string, { min = 1, max }: { min?: number; max: number }): string {
    const value = this.input[name];
    const text = typeof value === "string" ? value.trim() : "";
    if (typeof value !== "string") this.fail(name, "Must be text");
    else if (text.length < min) this.fail(name, "Can't be empty");
    else if (text.length > max) this.fail(name, `Must be ${max} characters or fewer`);
    return text;
  }

  /** `query: true` also accepts numbers written as text, as they arrive in a web address. */
  number(
    name: string,
    {
      min,
      max,
      whole = false,
      query = false,
    }: { min: number; max: number; whole?: boolean; query?: boolean },
  ): number {
    const raw = this.input[name];
    const value = query && typeof raw === "string" && raw.trim() ? Number(raw) : raw;
    if (typeof value !== "number" || !Number.isFinite(value)) this.fail(name, "Must be a number");
    else if (value < min || value > max) this.fail(name, `Must be from ${min} to ${max}`);
    else if (whole && !Number.isInteger(value)) this.fail(name, "Must be a whole number");
    else return value;
    return min;
  }

  oneOf<const T extends string>(name: string, allowed: readonly T[]): T {
    const value = this.input[name];
    const match = allowed.find((option) => option === value);
    if (match === undefined) this.fail(name, `Must be one of: ${allowed.join(", ")}`);
    return match ?? (allowed[0] as T);
  }

  texts(name: string, { maxItems, maxLength }: { maxItems: number; maxLength: number }): string[] {
    const value = this.input[name];
    if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
      this.fail(name, "Must be a list of text");
      return [];
    }
    const items = (value as string[]).map((item) => item.trim()).filter(Boolean);
    if (items.length > maxItems) this.fail(name, `Send ${maxItems} or fewer`);
    if (items.some((item) => item.length > maxLength))
      this.fail(name, "One of the items is too long");
    return items;
  }

  /** Call this last. Throws one 400 error listing every problem found. */
  done(): void {
    if (Object.keys(this.problems).length) {
      throw new ApiError(400, "invalid", "Some fields need fixing", this.problems);
    }
  }
}
