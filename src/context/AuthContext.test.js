import { canAccessMenu } from "./AuthContext";

const basic = ["sales", "history", "inventory"];
const admin = [...basic, "products"];
const all = [...admin, "customers", "banks", "employees", "reports", "salary"];

test.each([
  ["suser", all],
  ["admin", admin],
  ["user", basic],
])("%s can access only the assigned menus", (role, expected) => {
  expect(all.filter((menu) => canAccessMenu(role, menu))).toEqual(expected);
});
