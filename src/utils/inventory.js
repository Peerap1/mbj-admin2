export function status({ stock, first, second }) {
  if (stock === 0) return { rank: 0, label: "หมด", color: "#f69988", badge: "danger" };
  if (stock <= second) return { rank: 1, label: "ใกล้หมด", color: "#f69988", badge: "danger" };
  if (stock <= first) return { rank: 2, label: "เติมสินค้า", color: "#fff59d", badge: "warning" };
  return { rank: 3, label: "ปกติ", badge: "success" };
}
export function compareInventory(a, b) {
  return status(a).rank - status(b).rank || a.name.localeCompare(b.name, "th");
}
export function moveStock(item, key, entry) {
  if (
    !item ||
    item.deletedAt ||
    item.deleting ||
    item.unit !== entry.unit ||
    item.moves?.[key] ||
    !(entry.quantity > 0) ||
    !["in", "out"].includes(entry.type)
  )
    return;
  const balance =
    Math.round(item.stock * 1000) +
    (entry.type === "in" ? 1 : -1) * Math.round(entry.quantity * 1000);
  if (balance < 0 || !Number.isSafeInteger(balance)) return;
  const stock = balance / 1000;
  return { ...item, stock, moves: { ...item.moves, [key]: { ...entry, stock } } };
}
