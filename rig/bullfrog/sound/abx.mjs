// ABX arithmetic from plans/plan-bullfrog-sound.md section 4.6: one listener hears a difference
// at 12 or more of 16; a patch passes only at 100 or more pooled trials with 58 or fewer right.

function logChoose(n, k) {
  let s = 0;
  for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
  return s;
}

// P(X >= k) for X ~ Binomial(n, p).
export function binomTail(n, k, p = 0.5) {
  let s = 0;
  for (let i = Math.max(0, k); i <= n; i++) s += Math.exp(logChoose(n, i) + i * Math.log(p) + (n - i) * Math.log1p(-p));
  return Math.min(1, s);
}

// The fewest correct answers that guessing reaches with probability at most alpha.
export function criticalCorrect(n, alpha = 0.05) {
  for (let k = 0; k <= n; k++) if (binomTail(n, k) <= alpha) return k;
  return n + 1;
}

export function listenerHears(correct, trials = 16, alpha = 0.05) {
  return { hears: correct >= criticalCorrect(trials, alpha), pGuess: binomTail(trials, correct) };
}

// Upper one sided Clopper-Pearson limit of the true rate after `correct` of `trials`.
export function upperLimit(correct, trials, conf = 0.95) {
  let lo = correct / trials, hi = 1;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    // P(X <= correct | m) = 1 - P(X >= correct + 1 | m)
    if (1 - binomTail(trials, correct + 1, m) > 1 - conf) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

export const POOLED_MIN_TRIALS = 100;

export function patchVerdict(correct, trials, alpha = 0.05) {
  if (trials < POOLED_MIN_TRIALS) return { verdict: 'too few trials', trials, need: POOLED_MIN_TRIALS };
  const told = correct >= criticalCorrect(trials, alpha);
  return { verdict: told ? 'told apart' : 'not reliably told apart', pGuess: binomTail(trials, correct), upper: upperLimit(correct, trials) };
}
