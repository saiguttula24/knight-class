/** What has to outlive a request: MongoDB keeps it, or the memory of this process if there is no database. */
export interface Store {
  /** Adds to a counter and returns the new number. The counter is gone after `expiresAt`. */
  add(counter: string, amount: number, expiresAt: Date): Promise<number>;
  /** 0 if nobody has counted yet */
  read(counter: string): Promise<number>;
}
