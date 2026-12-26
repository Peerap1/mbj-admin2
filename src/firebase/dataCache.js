const sessions = new Set();

export function clearSessionData() {
  for (const reset of sessions) reset();
  sessions.clear();
}

// Master data is refreshed on demand, on window focus and after local writes.
export function cachedReader(read, ttl = 60000) {
  const observers = new Set();
  let rows,
    expires = 0,
    pending;
  function refresh() {
    if (!observers.size || pending || Date.now() < expires) return;
    const request = Promise.resolve().then(read);
    pending = request;
    request.then(
      (data) => {
        if (pending !== request) return;
        pending = null;
        rows = data;
        expires = Date.now() + ttl;
        observers.forEach((o) => o.next(rows));
      },
      (error) => {
        if (pending !== request) return;
        pending = null;
        observers.forEach((o) => o.fail?.(error));
      },
    );
  }
  function reset() {
    observers.clear();
    window.removeEventListener("focus", refresh);
    pending = rows = undefined;
    expires = 0;
  }
  return {
    subscribe(next, fail) {
      sessions.add(reset);
      const observer = { next, fail };
      observers.add(observer);
      window.addEventListener("focus", refresh);
      if (rows && Date.now() < expires) next(rows);
      refresh();
      return () => {
        observers.delete(observer);
        if (!observers.size) window.removeEventListener("focus", refresh);
      };
    },
    invalidate() {
      pending = rows = undefined;
      expires = 0;
      refresh();
    },
  };
}

// Share one live connection during short page switches, then release it.
export function sharedLive(start) {
  const observers = new Set();
  let stop, rows, timer;
  function reset() {
    clearTimeout(timer);
    stop?.();
    stop = rows = undefined;
    observers.clear();
    sessions.delete(reset);
  }
  return (next, fail) => {
    clearTimeout(timer);
    const observer = { next, fail };
    observers.add(observer);
    sessions.add(reset);
    if (rows) next(rows);
    if (!stop) {
      stop = start(
        (data) => {
          rows = data;
          observers.forEach((o) => o.next(data));
        },
        (error) => {
          observers.forEach((o) => o.fail?.(error));
          reset();
        },
      );
    }
    return () => {
      if (observers.delete(observer) && !observers.size) timer = setTimeout(reset, 15000);
    };
  };
}
