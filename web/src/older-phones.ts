/**
 * iPhones and iPads before iOS 17.4 do not know this function, and children often get the old ones.
 * The engine and everything that loads games need it.
 */
AbortSignal.any ??= (signals) => {
  const either = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) either.abort(signal.reason);
    signal.addEventListener('abort', () => either.abort(signal.reason), { signal: either.signal });
  }
  return either.signal;
};
