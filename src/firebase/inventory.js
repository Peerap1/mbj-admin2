import { ref, update, runTransaction } from "firebase/database";
import { db } from "./config";
import { createCollection } from "./collection";
import { sharedLive } from "./dataCache";

const inventory = createCollection("inventory");
export const addInventory = inventory.add;

// Stock and its movement first commit together in the item transaction.
// Archive only those exact keys, so a concurrent receipt cannot be erased.
export async function archiveMoves(id, moves) {
  const changes = {};
  for (const [key, move] of Object.entries(moves)) {
    changes[`inventoryMoves/${id}/${key}`] = move;
    changes[`inventory/${id}/moves/${key}`] = null;
  }
  return update(ref(db), changes);
}

export const subscribeInventory = sharedLive((next, fail) => {
  let initial = true;
  return inventory.subscribe((rows) => {
    // Existing records and writes interrupted before archival are recovered
    // once on connection. A failed atomic update leaves the moves on the item.
    if (initial) {
      initial = false;
      for (const item of rows) {
        if (item.moves && !item.deletedAt && !item.deleting) {
          archiveMoves(item.id, item.moves).catch(() => console.warn("Inventory archive deferred"));
        }
      }
    }
    next(rows);
  }, fail);
});

export function subscribeMoves(id, next, fail) {
  return createCollection("inventoryMoves/" + id).subscribe(next, fail);
}

export async function removeInventory(item) {
  const target = ref(db, "inventory/" + item.id);
  const result = await runTransaction(
    target,
    (current) => {
      if (
        !current ||
        current.deletedAt ||
        current.stock !== item.stock ||
        current.name !== item.name ||
        current.unit !== item.unit
      )
        return;
      return { ...current, deleting: true };
    },
    { applyLocally: false },
  );
  if (!result.committed) return false;
  try {
    await update(ref(db), { ["inventory/" + item.id]: null, ["inventoryMoves/" + item.id]: null });
    return true;
  } catch (error) {
    await runTransaction(target, (current) =>
      current?.deleting ? { ...current, deleting: null } : undefined,
    );
    throw error;
  }
}
