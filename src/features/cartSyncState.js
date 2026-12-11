// Shared coordinator so rapid navigation between Category and Cart
// waits for in-flight quantity transactions before reading Firestore state.

let inFlightCount = 0;
let waiters = [];
let lastNonEmptyWriteAt = 0;

export const beginCartSync = () => {
  inFlightCount += 1;
};

export const endCartSync = () => {
  inFlightCount = Math.max(0, inFlightCount - 1);
  if (inFlightCount === 0 && waiters.length > 0) {
    const resolveAll = waiters;
    waiters = [];
    resolveAll.forEach(resolve => resolve());
  }
};

export const isCartSyncInFlight = () => inFlightCount > 0;

export const markLocalCartNonEmpty = () => {
  lastNonEmptyWriteAt = Date.now();
};

export const clearLocalCartNonEmpty = () => {
  lastNonEmptyWriteAt = 0;
};

export const wasCartRecentlyAdded = (windowMs = 6000) =>
  lastNonEmptyWriteAt > 0 && Date.now() - lastNonEmptyWriteAt < windowMs;

export const waitForCartSync = () => {
  if (inFlightCount === 0) {
    return Promise.resolve();
  }
  return new Promise(resolve => {
    waiters.push(resolve);
  });
};
