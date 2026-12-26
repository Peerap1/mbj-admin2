import { status, compareInventory, moveStock } from "./inventory";
const item = { name: "A", stock: 5, unit: "kg", first: 10, second: 5 };
test.each([
  [11, "ปกติ"],
  [10, "เติมสินค้า"],
  [5, "ใกล้หมด"],
  [0, "หมด"],
])("stock %i", (stock, label) => expect(status({ ...item, stock }).label).toBe(label));
test("alert order", () =>
  expect(
    [20, 5, 10, 0]
      .map((stock) => ({ ...item, stock }))
      .sort(compareInventory)
      .map((p) => p.stock),
  ).toEqual([0, 5, 10, 20]));
test("movements preserve history and reject overdrafts", () => {
  const entry = { quantity: 0.1, type: "in", unit: "kg", price: 20, actor: "staff" };
  const received = moveStock(item, "a", entry);
  expect(received.stock).toBe(5.1);
  const issue = { ...entry, type: "out", quantity: 5.1 };
  const empty = moveStock(received, "b", issue);
  expect(empty.stock).toBe(0);
  expect(empty.moves.a).toEqual({ ...entry, stock: 5.1 });
  expect(moveStock(empty, "c", issue)).toBeUndefined();
  expect(moveStock(received, "a", entry)).toBeUndefined();
});
test("missing and previously archived products reject movements", () => {
  const product = { unit: "kg", stock: 2, deletedAt: 123 };
  const entry = { unit: "kg", type: "out", quantity: 1 };
  expect(moveStock(product, "a", entry)).toBeUndefined();
  expect(moveStock(null, "a", entry)).toBeUndefined();
});
