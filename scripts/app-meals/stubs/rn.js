// Web stub for react-native: only what the engines' import chain touches at load.
const noopSub = { remove() {} };
module.exports = {
  Platform: { OS: 'web', Version: 0, select: (o) => (o.web ?? o.default) },
  AppState: { currentState: 'active', addEventListener: () => noopSub },
  // components/nutrition/WeekFit makes an animated SVG circle at load (its weekFitData is what /try/ uses).
  Animated: { createAnimatedComponent: () => () => null },
  StyleSheet: { create: (s) => s, hairlineWidth: 1, absoluteFill: {} },
  // components/route/reduceMotion reads the setting at load; ui/coastMotion builds its easings at load.
  AccessibilityInfo: { isReduceMotionEnabled: () => Promise.resolve(false), addEventListener: () => noopSub },
  Easing: { bezier: () => (t) => t, out: (f) => f, in: (f) => f, inOut: (f) => f, cubic: (t) => t, linear: (t) => t, quad: (t) => t, ease: (t) => t },
};
