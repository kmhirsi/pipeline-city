// Answers that many parts of a message ask for (what a machine can do, how long the clients wait). Nothing in the business changes while a message is made, so
// each of them is worked out once in that time. Outside of it they are worked out each time.

export class Facts {
  private known: Map<string, unknown> | null = null;

  /** Makes something in one go, while nothing changes. */
  during<T>(make: () => T): T {
    if (this.known !== null) {
      return make();
    }
    this.known = new Map();
    try {
      return make();
    } finally {
      this.known = null;
    }
  }

  /** The answer to the question `name`, which always has the same type. */
  once<T>(name: string, answer: () => T): T {
    if (this.known === null) {
      return answer();
    }
    if (!this.known.has(name)) {
      this.known.set(name, answer());
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a name always has an answer of one type
    return this.known.get(name) as T;
  }
}
