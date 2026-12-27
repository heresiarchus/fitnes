import type { MessageKey, TFn } from "../i18n";

/** Health Connect workout types → readable names; unknown types read as just "тренування". */
const WO_LABEL: Record<string, MessageKey> = {
  walking: "wo.walking", hiking: "wo.hiking", wheelchairWalkPace: "wo.walking", stairClimbing: "wo.stairs", stairs: "wo.stairs",
  running: "cardio.run", runningTreadmill: "wo.treadmill", cycling: "cardio.cycle", handCycling: "cardio.cycle", bikingStationary: "cardio.bike",
  swimming: "cardio.pool", swimmingPool: "cardio.pool", swimmingOpenWater: "wo.openWater", elliptical: "cardio.elliptical",
  rowing: "wo.rowing", rowingMachine: "cardio.rower", yoga: "wo.yoga", pilates: "wo.pilates", dancing: "wo.dancing",
};
export const workoutLabel = (t: TFn, type: string) => t(WO_LABEL[type] ?? "wo.other");
