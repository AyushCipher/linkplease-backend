// Token-bucket-ish limiter for the provider's 10-requests-per-rolling-60s
// cap on POST /v1/dm/send. Only send calls consume budget (reads are free
// per the README), and it's a single in-process instance since the whole
// app shares one API key.
class RateLimiter {
  constructor(maxRequests, windowMs) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.timestamps = [];
  }

  tryAcquire() {
    const now = Date.now();
    this.timestamps = this.timestamps.filter((t) => now - t < this.windowMs);
    if (this.timestamps.length < this.maxRequests) {
      this.timestamps.push(now);
      return true;
    }
    return false;
  }
}

module.exports = new RateLimiter(10, 60000);
