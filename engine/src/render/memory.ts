/**
 * What was worked out for the same data, the last used at the end. It holds so many answers and also so much text in all: a few
 * huge drawings must not fill the memory. Who keeps an answer here gives copies of it, or a caller could change what the next one gets.
 */
export class Memory<T> {
  private readonly kept = new Map<string, { answer: T; size: number }>();
  private total = 0;

  constructor(
    private readonly mostAnswers: number,
    private readonly mostSize: number,
  ) {}

  get(key: string): T | undefined {
    const found = this.kept.get(key);
    if (!found) return undefined;
    this.kept.delete(key);
    this.kept.set(key, found);
    return found.answer;
  }

  /** `size`: the letters of the answer, or about that; those of the key are added. */
  keep(key: string, answer: T, size: number): void {
    this.drop(key);
    const whole = key.length + size;
    if (whole > this.mostSize) return;
    this.kept.set(key, { answer, size: whole });
    this.total += whole;
    for (const old of this.kept.keys()) {
      if (this.kept.size <= this.mostAnswers && this.total <= this.mostSize) break;
      this.drop(old);
    }
  }

  private drop(key: string): void {
    this.total -= this.kept.get(key)?.size ?? 0;
    this.kept.delete(key);
  }
}
