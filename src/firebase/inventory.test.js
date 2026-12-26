import { onValue, update, runTransaction } from "firebase/database";
import { clearSessionData } from "./dataCache";
import { subscribeInventory, subscribeMoves, removeInventory } from "./inventory";
jest.mock("./config", () => ({ db: {} }));
jest.mock("firebase/database", () => ({
  ref: (_db, path) => path || "/",
  onValue: jest.fn(),
  update: jest.fn(),
  runTransaction: jest.fn(),
}));
beforeEach(() => {
  onValue.mockImplementation(() => jest.fn());
  update.mockResolvedValue(undefined);
});
afterEach(() => {
  clearSessionData();
  jest.clearAllMocks();
});
test("list skips history and details subscribe to just one product", () => {
  subscribeInventory(jest.fn());
  onValue.mock.calls[0][1]({ val: () => ({ a: { stock: 5 }, b: { stock: 6 } }) });
  expect(onValue).toHaveBeenCalledTimes(1);
  expect(onValue.mock.calls[0][0]).toBe("inventory");
  expect(update).not.toHaveBeenCalled();
  const leave = subscribeMoves("a", jest.fn());
  expect(onValue.mock.calls[1][0]).toBe("inventoryMoves/a");
  leave();
  expect(onValue.mock.results[1].value).toHaveBeenCalled();
});
test("archive old moves atomically without replacing other moves", () => {
  subscribeInventory(jest.fn());
  const entry = { quantity: 1, time: 5 };
  onValue.mock.calls[0][1]({ val: () => ({ a: { stock: 5, moves: { m: entry } } }) });
  expect(update).toHaveBeenCalledWith("/", {
    "inventory/a/moves/m": null,
    "inventoryMoves/a/m": entry,
  });
});
test("interrupted removal can be retried", async () => {
  const item = { id: "a", stock: 2, deleting: true };
  runTransaction.mockImplementationOnce((_, fn) => ({ committed: !!fn(item) }));
  expect(await removeInventory(item)).toBe(true);
});
test("deletion checks stock and removes history together with the product", async () => {
  const item = { id: "a", stock: 5, unit: "kg", name: "item" };
  runTransaction.mockImplementationOnce((_, fn) => ({ committed: !!fn({ ...item, stock: 6 }) }));
  expect(await removeInventory(item)).toBe(false);
  expect(update).not.toHaveBeenCalled();
  runTransaction.mockResolvedValueOnce({ committed: true });
  expect(await removeInventory(item)).toBe(true);
  expect(update).toHaveBeenCalledWith("/", { "inventory/a": null, "inventoryMoves/a": null });
});
