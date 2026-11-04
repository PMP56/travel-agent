/**
 * A hard ceiling on upstream calls for one piece of work.
 *
 * Cloudflare's free plan stops a request after 50 subrequests, and every agent
 * in a plan shares that allowance. MediaWiki continuation and retries make the
 * Places call count unpredictable, so it is bounded explicitly.
 */
export class CallBudgetExceeded extends Error {
  constructor(limit: number) {
    super(`Call budget of ${limit} exhausted`);
    this.name = "CallBudgetExceeded";
  }
}

export class CallBudget {
  private spent = 0;

  constructor(readonly limit: number) {}

  get used(): number {
    return this.spent;
  }

  /**
   * Claim one call, throwing once only `reserve` calls are left. Claimed
   * synchronously before the fetch, so concurrent batches cannot overshoot.
   */
  take(reserve = 0): void {
    if (this.spent >= this.limit - reserve) throw new CallBudgetExceeded(this.limit);
    this.spent++;
  }
}
