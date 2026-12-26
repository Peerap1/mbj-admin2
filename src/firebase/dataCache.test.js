import { cachedReader, clearSessionData, sharedLive } from "./dataCache";

afterEach(() => {
  clearSessionData();
  jest.useRealTimers();
});
test("one read across mounts, refresh on write, expiry and logout", async () => {
  jest.useFakeTimers();
  const read = jest.fn(() => ["first"]);
  const cache = cachedReader(read);
  const next = jest.fn();
  cache.subscribe(next)();
  const stop = cache.subscribe(next);
  await Promise.resolve();
  await Promise.resolve();
  expect(next).toHaveBeenCalledWith(["first"]);
  stop();
  cache.subscribe(next);
  expect(read).toHaveBeenCalledTimes(1);
  read.mockReturnValue(["updated"]);
  cache.invalidate();
  await Promise.resolve();
  await Promise.resolve();
  expect(next).toHaveBeenLastCalledWith(["updated"]);
  jest.advanceTimersByTime(61000);
  window.dispatchEvent(new Event("focus"));
  await Promise.resolve();
  await Promise.resolve();
  expect(read).toHaveBeenCalledTimes(3);
  clearSessionData();
  cache.subscribe(next);
  await Promise.resolve();
  expect(read).toHaveBeenCalledTimes(4);
});
test("late reads cannot overwrite newer data", async () => {
  let resolve;
  const cache = cachedReader(
    jest
      .fn()
      .mockReturnValueOnce(
        new Promise((done) => {
          resolve = done;
        }),
      )
      .mockReturnValue(["new"]),
  );
  const next = jest.fn();
  cache.subscribe(next);
  await Promise.resolve();
  cache.invalidate();
  await Promise.resolve();
  resolve(["old"]);
  await Promise.resolve();
  await Promise.resolve();
  expect(next).toHaveBeenCalledTimes(1);
  expect(next).toHaveBeenCalledWith(["new"]);
});
test("shared listener survives a quick navigation and stops after grace period", () => {
  jest.useFakeTimers();
  const stop = jest.fn();
  const start = jest.fn((next) => {
    next([1]);
    return stop;
  });
  const subscribe = sharedLive(start);
  subscribe(jest.fn())();
  const next = jest.fn();
  const leave = subscribe(next);
  expect(next).toHaveBeenCalledWith([1]);
  expect(start).toHaveBeenCalledTimes(1);
  leave();
  jest.advanceTimersByTime(15000);
  expect(stop).toHaveBeenCalledTimes(1);
  subscribe(next);
  clearSessionData();
  expect(stop).toHaveBeenCalledTimes(2);
});
