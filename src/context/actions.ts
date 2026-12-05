/**
 * Pure state transitions barrel. Every function returns a new AppState and never creates ids or timestamps itself
 * (React may run an updater twice), so callers pass them in.
 */

export * from './actions/shared';
export * from './actions/training';
export * from './actions/routines';
export * from './actions/planning';
export * from './actions/prep';
export * from './actions/deleteData';
export * from './actions/coach';
export * from './actions/music';
