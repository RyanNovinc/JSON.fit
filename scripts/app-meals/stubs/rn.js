// Web stub for react-native: only what the engines' import chain touches at load.
const noopSub = { remove() {} };
module.exports = {
  Platform: { OS: 'web', Version: 0, select: (o) => (o.web ?? o.default) },
  AppState: { currentState: 'active', addEventListener: () => noopSub },
  // components/nutrition/WeekFit makes an animated SVG circle at load (its weekFitData is what /try/ uses).
  Animated: { createAnimatedComponent: () => () => null },
  // components/route/reduceMotion reads the setting at load (app 1.0.51 era, src/ui/coastMotion).
  AccessibilityInfo: { isReduceMotionEnabled: () => Promise.resolve(false), addEventListener: () => noopSub },
  // src/ui/coastMotion makes its easing curves at load.
  Easing: (() => { const f = () => (t) => t; return { bezier: f, in: f, out: f, inOut: f, cubic: (t) => t, linear: (t) => t, ease: (t) => t, quad: (t) => t }; })(),
  StyleSheet: { create: (s) => s, hairlineWidth: 1, absoluteFill: {} },
};
