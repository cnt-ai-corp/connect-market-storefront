import { useEffect, useState } from "react";

export type LoadingStage = "quiet" | "skeleton" | "slow" | "late";

/** The stage a wait is in once `elapsedMs` have passed. */
export function stageAt(elapsedMs: number): LoadingStage {
  if (elapsedMs < 1000) return "quiet";
  if (elapsedMs < 6000) return "skeleton";
  if (elapsedMs < 15000) return "slow";
  return "late";
}

/**
 * The stage of a wait that runs while `active` is true. A new `restartKey`
 * starts the wait again from "quiet"; when the wait ends, the stage is "quiet".
 */
export function useLoadingStage(
  active: boolean,
  restartKey: unknown,
): LoadingStage {
  const [stage, setStage] = useState<LoadingStage>("quiet");

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new key starts the wait again
  useEffect(() => {
    if (!active) return;
    const timers = [1000, 6000, 15000].map((ms) =>
      setTimeout(() => setStage(stageAt(ms)), ms),
    );
    return () => {
      for (const timer of timers) clearTimeout(timer);
      setStage("quiet");
    };
  }, [active, restartKey]);

  return active ? stage : "quiet";
}
