/**
 * Counts down whole seconds until a rate limit lifts.
 *
 * Derives the remaining time from a deadline instead of counting ticks, so
 * throttled background tabs don't make the countdown run long.
 */
export class RateLimitCountdown {
  remaining = $state(0);
  #deadline = 0;
  #timer: number | undefined;

  start(seconds: number) {
    this.#clearTimer();
    this.#deadline = Date.now() + seconds * 1000;
    this.remaining = seconds;
    this.#timer = window.setInterval(() => this.#tick(), 1000);
  }

  stop() {
    this.#clearTimer();
    this.remaining = 0;
  }

  #tick() {
    this.remaining = Math.max(
      0,
      Math.ceil((this.#deadline - Date.now()) / 1000),
    );
    if (this.remaining === 0) this.#clearTimer();
  }

  #clearTimer() {
    if (this.#timer === undefined) return;
    window.clearInterval(this.#timer);
    this.#timer = undefined;
  }
}
