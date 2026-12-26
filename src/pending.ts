interface Waiting<T> {
  resolve(value: T): void;
  reject(error: Error): void;
}

/** Answers that come back later as messages, by number. */
export class Pending<T> {
  private readonly waiting = new Map<number, Waiting<T>>();
  private next = 0;

  open(send: (id: number) => void): Promise<T> {
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      send(id);
    });
  }

  settle(id: number, value: T): void {
    this.waiting.get(id)?.resolve(value);
    this.waiting.delete(id);
  }

  fail(id: number, error: Error): void {
    this.waiting.get(id)?.reject(error);
    this.waiting.delete(id);
  }

  failAll(error: Error): void {
    for (const id of [...this.waiting.keys()]) this.fail(id, error);
  }
}
