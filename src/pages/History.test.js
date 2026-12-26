import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import History from "./History";
import { getSales, getSalesBySeller, getBanks, updateSale } from "../firebase/database";
import { useAuth } from "../context/AuthContext";

jest.mock("../context/AuthContext", () => ({ useAuth: jest.fn() }));

jest.mock("../firebase/database", () => ({
  getSales: jest.fn(),
  getSalesBySeller: jest.fn(),
  getBanks: jest.fn(),
  updateSale: jest.fn(),
  deleteSale: jest.fn(),
}));
test("payment modal and status reversal retain existing stored payment fields", async () => {
  useAuth.mockReturnValue({ user: { role: "suser" } });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  let order = {
      id: "o",
      customerId: "c",
      customerName: "ร้าน",
      total: 200,
      status: "pending",
      createdAt: Date.now(),
    },
    emit;
  getSales.mockImplementation((callback) => {
    emit = callback;
    callback([order]);
    return () => {};
  });
  getBanks.mockImplementation((callback) => {
    callback([]);
    return () => {};
  });
  updateSale.mockImplementation(async (_id, data) => {
    order = { ...order, ...data };
    emit([order]);
  });
  try {
    act(() =>
      root.render(
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <History />
        </MemoryRouter>,
      ),
    );
    const customer = container.querySelector(".history-row td:nth-child(2)");
    expect(customer.textContent).toBe(order.customerName);
    expect(customer.querySelector("a, button")).toBeNull();
    act(() => container.querySelector(".status-toggle.pending").click());
    await act(async () => {
      [...container.querySelectorAll(".modal-footer button")]
        .find((b) => b.textContent.includes("บันทึกการชำระ"))
        .click();
    });
    expect(updateSale).toHaveBeenLastCalledWith("o", {
      status: "paid",
      paidAt: expect.any(Number),
      payment: { method: "cash", bankId: null, bankName: null, note: "" },
    });
    await act(async () => {
      container.querySelector(".status-toggle.paid").click();
    });
    expect(updateSale).toHaveBeenLastCalledWith("o", {
      status: "pending",
      payment: null,
      paidAt: null,
    });
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});

test.each(["user", "admin", "suser"])("%s history limits rows and linked slips", (role) => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  useAuth.mockReturnValue({ user: { role, username: "me" } });
  const orders = [
    { id: "a", createdBy: "me", customerName: "Own" },
    { id: "b", createdBy: "other", customerName: "Other" },
    { id: "c", customerName: "Unknown" },
  ];
  getSales.mockImplementation((cb) => cb(orders));
  getSalesBySeller.mockImplementation((name, cb) => cb(orders));
  getBanks.mockImplementation((cb) => cb([]));
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    act(() =>
      root.render(
        <MemoryRouter
          initialEntries={["/history?order=b"]}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <History />
        </MemoryRouter>,
      ),
    );
    const names = Array.from(
      container.querySelectorAll(".history-row td:nth-child(2)"),
      (cell) => cell.textContent,
    );
    expect(names).toEqual(role === "suser" ? ["Own", "Other", "Unknown"] : ["Own"]);
    expect(!!container.querySelector('[role="dialog"]')).toBe(role === "suser");
    if (role !== "suser")
      expect(getSalesBySeller).toHaveBeenCalledWith(
        "me",
        expect.any(Function),
        expect.any(Function),
      );
  } finally {
    act(() => root.unmount());
  }
});
