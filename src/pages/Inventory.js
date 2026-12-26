import React, { useState } from "react";
import { push, ref, runTransaction, serverTimestamp } from "firebase/database";
import { db } from "../firebase/config";
import {
  addInventory,
  archiveMoves,
  subscribeInventory,
  subscribeMoves,
  removeInventory,
} from "../firebase/inventory";
import useCollection from "../hooks/useCollection";
import { useAuth } from "../context/AuthContext";
import Modal from "../components/ui/Modal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { compareInventory, status, moveStock } from "../utils/inventory";
import "./Inventory.css";

const titles = {
  add: "เพิ่มสินค้า",
  edit: "แก้ไขสินค้า",
  in: "รับเข้าคลัง",
  out: "เบิกออกจากคลัง",
};
const num = (n) => n.toLocaleString("th-TH");
const money = (n) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = (t) =>
  new Date(t).toLocaleString("th-TH", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  });

function PriceChart({ moves }) {
  const rows = moves.filter((m) => m.type === "in" && m.price != null).reverse();
  if (!rows.length) return <p>ยังไม่มีข้อมูลราคาซื้อเข้า</p>;
  const start = rows[0].time,
    end = rows[rows.length - 1].time;
  const max = rows.reduce((v, m) => Math.max(v, m.price), 0) || 1;
  const points = rows.map((m) => ({
    ...m,
    x: start === end ? 350 : 100 + (550 * (m.time - start)) / (end - start),
    y: 172 - (144 * m.price) / max,
  }));
  return (
    <svg
      viewBox="0 0 720 215"
      role="img"
      aria-label="ราคาซื้อต่อหน่วยตามเวลา"
      className="inventory-price-chart"
    >
      {[0, 0.5, 1].map((r) => (
        <g key={r} transform={`translate(0 ${172 - r * 144})`}>
          <line x1="95" x2="670" stroke="#dae1e8" />
          <text x="88" y="5" textAnchor="end">
            {money(max * r)}
          </text>
        </g>
      ))}
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        points={points.map((p) => p.x + "," + p.y).join(" ")}
      />
      {points.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="5" fill="currentColor">
          <title>
            {date(p.time)} · {money(p.price)} บาท/{p.unit}
          </title>
        </circle>
      ))}
      <text x={start === end ? 350 : 100} y="202" textAnchor="middle">
        {date(start)}
      </text>
      {end !== start && (
        <text x="710" y="202" textAnchor="end">
          {date(end)}
        </text>
      )}
    </svg>
  );
}

function Details({ item }) {
  const subscribe = React.useCallback(
    (next, fail) => subscribeMoves(item.id, next, fail),
    [item.id],
  );
  const { data, loading, error } = useCollection(subscribe);
  if (loading || error) return <p role="status">{error || "กำลังโหลดประวัติ…"}</p>;
  const byId = new Map(data.map((move) => [move.id, move]));
  for (const [key, move] of Object.entries(item.moves || {})) byId.set(key, move);
  const moves = Array.from(byId.values()).sort((a, b) => b.time - a.time);
  return (
    <>
      <p>
        คงเหลือ{" "}
        <strong>
          {num(item.stock)} {item.unit}
        </strong>{" "}
        · {status(item).label}
      </p>
      <div className="table-wrapper inventory-history">
        <table>
          <thead>
            <tr>
              {[
                "วันเวลา",
                "รายการ",
                "จำนวน",
                "ราคา/หน่วย (฿)",
                "คงเหลือ",
                "ผู้ทำรายการ",
                "หมายเหตุ",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {moves.map((m, i) => (
              <tr key={i}>
                <td>{date(m.time)}</td>
                <td>{m.type === "in" ? "รับเข้า" : "เบิกออก"}</td>
                <td>
                  {num(m.quantity)} {m.unit}
                </td>
                <td>{m.price == null ? "–" : money(m.price)}</td>
                <td>{num(m.stock)}</td>
                <td>{m.actor}</td>
                <td>{m.note || "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!moves.length && <p>ยังไม่มีรายการ</p>}
      </div>
      <h4>ราคาซื้อเข้า (บาทต่อหน่วย)</h4>
      <div style={{ overflowX: "auto" }}>
        <PriceChart moves={moves} />
      </div>
    </>
  );
}

function StockPicker({ item, items, onSelect }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const trigger = React.useRef(null);
  const matches = items.filter((p) =>
    (p.name + " " + p.unit).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const describe = (p) => p.name + " · คงเหลือ " + num(p.stock) + " " + p.unit;
  function close() {
    setOpen(false);
    trigger.current.focus();
  }
  function choose(p) {
    onSelect(p.id);
    close();
  }
  return (
    <div
      className="stock-picker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <label htmlFor="stock-trigger">สินค้า</label>
      <button
        type="button"
        id="stock-trigger"
        ref={trigger}
        aria-expanded={open}
        onClick={() => {
          setQuery("");
          setOpen(!open);
        }}
      >
        {item ? describe(item) : "เลือกสินค้า"} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="stock-options">
          <input
            autoFocus
            type="search"
            placeholder="ค้นหาชื่อสินค้าหรือหน่วย"
            aria-label="ค้นหาสินค้าในคลัง"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (matches.length && !e.nativeEvent.isComposing) choose(matches[0]);
              }
            }}
          />
          <div className="stock-results" onMouseDown={(e) => e.preventDefault()}>
            {matches.map((p) => (
              <button
                type="button"
                key={p.id}
                aria-pressed={item?.id === p.id}
                onClick={() => choose(p)}
              >
                {describe(p)}
              </button>
            ))}
            {!matches.length && <p role="status">ไม่พบสินค้า</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function InventoryForm({ mode, item, items, select, close }) {
  const { user } = useAuth();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const moving = mode === "in" || mode === "out";
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      if (moving) {
        if (!item) return setError("กรุณาเลือกสินค้า");
        const entry = {
          type: mode,
          unit: item.unit,
          quantity: +data.quantity,
          ...(data.price === "" ? {} : { price: Number(data.price) }),
          note: data.note.trim(),
          actor: user.username,
          time: serverTimestamp(),
        };
        const target = ref(db, "inventory/" + item.id);
        const key = push(target).key;
        const result = await runTransaction(target, (current) => moveStock(current, key, entry), {
          applyLocally: false,
        });
        if (!result.committed)
          return setError("ยอดไม่เพียงพอหรือข้อมูลสินค้าเปลี่ยนแปลง กรุณาตรวจสอบอีกครั้ง");
        // The balance is already committed. Never ask the user to resubmit
        // if archiving fails: the next inventory subscription will retry it.
        await archiveMoves(item.id, { [key]: result.snapshot.val().moves[key] }).catch(() =>
          console.warn("Inventory archive deferred"),
        );
      } else {
        const values = {
          name: data.name.trim(),
          unit: data.unit.trim(),
          first: +data.first,
          second: +data.second,
        };
        if (!values.name || !values.unit) return setError("กรุณาระบุชื่อสินค้าและหน่วย");
        if (values.first <= values.second) return setError("จำนวนระดับ 1 ต้องมากกว่าระดับ 2");
        if (
          items.some(
            (p) =>
              p.id !== item?.id &&
              p.name.toLowerCase() === values.name.toLowerCase() &&
              p.unit === values.unit,
          )
        )
          return setError("มีสินค้าชื่อนี้และหน่วยนี้แล้ว");
        if (item) {
          const result = await runTransaction(
            ref(db, "inventory/" + item.id),
            (current) =>
              current && !current.deletedAt && !current.deleting
                ? { ...current, ...values }
                : undefined,
            { applyLocally: false },
          );
          if (!result.committed) return setError("ไม่พบสินค้าในคลัง");
        } else await addInventory({ ...values, stock: 0 });
      }
      close();
    } catch {
      setError("บันทึกไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อและลองอีกครั้ง");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={titles[mode]} onClose={busy ? undefined : close}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="inventory-fields">
          {moving ? (
            <>
              <StockPicker
                item={item}
                items={items.filter((p) => !p.deleting)}
                onSelect={(id) => {
                  select(id);
                  setError("");
                }}
              />
              <label>
                จำนวน {item && "(" + item.unit + ")"}
                <input
                  name="quantity"
                  required
                  type="number"
                  min=".001"
                  step=".001"
                  max={mode === "out" ? item?.stock : undefined}
                />
              </label>
              <label>
                {mode === "in" ? "ราคาซื้อเข้า" : "ราคาขาย"} (บาทต่อหน่วย)
                <input name="price" type="number" min="0" step=".01" placeholder="ไม่บังคับ" />
              </label>
              <label>
                หมายเหตุ
                <textarea name="note" rows="2" />
              </label>
            </>
          ) : (
            <>
              <label>
                ชื่อสินค้า
                <input required name="name" defaultValue={item?.name} />
              </label>
              <label>
                หน่วย
                <input
                  required
                  name="unit"
                  defaultValue={item?.unit}
                  placeholder="เช่น ชิ้น กิโลกรัม"
                />
              </label>
              {item && (
                <small>การแก้ไขหน่วยจะไม่แปลงยอดคงเหลือ ประวัติเดิมจะเก็บหน่วยเดิมไว้</small>
              )}
              {["first", "second"].map((key, i) => (
                <label key={key}>
                  จำนวนขั้นต่ำที่แจ้งเตือน ระดับ {i + 1} ({i ? "ใกล้หมด" : "เติมสินค้า"})
                  <input
                    name={key}
                    defaultValue={item?.[key]}
                    required
                    type="number"
                    min="0"
                    step=".001"
                  />
                </label>
              ))}
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="inventory-actions">
            <button type="button" className="btn btn-secondary" onClick={close}>
              ยกเลิก
            </button>
            <button className="btn btn-primary" disabled={moving && !item}>
              {busy ? "กำลังบันทึก…" : "บันทึก"}
            </button>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}

export default function Inventory() {
  const { data: all, loading, error } = useCollection(subscribeInventory);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const items = all.filter((p) => !p.deletedAt);
  const [query, setQuery] = useState("");
  const [mode, open] = useState("");
  const [id, select] = useState("");
  const item = items.find((p) => p.id === id);
  const close = () => {
    setFailure("");
    open("");
    select("");
  };
  async function deleteItem() {
    if (saving || !item) return;
    setSaving(true);
    try {
      if (await removeInventory(item)) close();
      else setFailure("ข้อมูลเปลี่ยนแปลง กรุณาตรวจสอบอีกครั้ง");
    } catch {
      setFailure("บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  }
  const rows = items
    .filter((p) => (p.name + " " + p.unit).toLowerCase().includes(query.trim().toLowerCase()))
    .sort(compareInventory);
  return (
    <div className="inventory">
      <div className="page-header">
        <div>
          <h2 className="page-title">คลังสินค้า</h2>
          <p className="page-subtitle">
            สินค้าทั้งหมด {items.length} รายการ · ต้องเติม{" "}
            {items.filter((p) => status(p).rank < 3).length} รายการ
          </p>
        </div>
        <div className="inventory-actions">
          {["add", "in", "out"].map((key) => (
            <button
              key={key}
              className={"btn " + (key === "add" ? "btn-primary" : "btn-secondary")}
              disabled={loading || !!error || (key !== "add" && !items.length)}
              onClick={() => open(key)}
            >
              {key === "add" ? "+ " : ""}
              {titles[key]}
            </button>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="search-bar">
          <input
            type="search"
            aria-label="ค้นหาสินค้า"
            placeholder="ค้นหาชื่อสินค้าหรือหน่วย"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                {["สินค้า", "หน่วย", "คงเหลือ", "สถานะ", "จัดการ"].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const state = status(p);
                function show(action) {
                  select(p.id);
                  open(action);
                }
                return (
                  <tr key={p.id} style={{ backgroundColor: state.color }}>
                    <td>
                      <button className="btn btn-link" onClick={() => show("details")}>
                        {p.name}
                      </button>
                    </td>
                    <td>{p.unit}</td>
                    <td>
                      <strong>{num(p.stock)}</strong>
                    </td>
                    <td>
                      <span className={"badge badge-" + state.badge}>
                        {p.deleting ? "รอลบ · กดลบเพื่อดำเนินการต่อ" : state.label}
                      </span>
                    </td>
                    <td>
                      <div className="inventory-actions">
                        <button
                          className="btn btn-secondary btn-sm btn-icon-only"
                          title="ดูประวัติ"
                          aria-label="ดูประวัติ"
                          onClick={() => show("details")}
                        >
                          <svg
                            viewBox="0 0 20 20"
                            width="14"
                            height="14"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.3"
                            strokeLinecap="round"
                            aria-hidden="true"
                          >
                            <circle cx="8" cy="8" r="6" />
                            <path d="M12.25 12.25 18 18" />
                          </svg>
                        </button>
                        <button
                          className="btn btn-secondary btn-sm btn-icon-only"
                          title="แก้ไข"
                          disabled={!!p.deleting}
                          aria-label="แก้ไข"
                          onClick={() => show("edit")}
                        >
                          <svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14">
                            <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                          </svg>
                        </button>
                        <button
                          className="btn btn-danger btn-sm btn-icon-only"
                          title="ลบ"
                          aria-label="ลบ"
                          onClick={() => show("delete")}
                        >
                          <svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14">
                            <path
                              fillRule="evenodd"
                              d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                              clipRule="evenodd"
                            />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {(error || loading || !rows.length) && (
          <p role="status">
            {error ||
              (loading
                ? "กำลังโหลด…"
                : items.length
                  ? "ไม่พบสินค้า"
                  : "ยังไม่มีสินค้า กด + เพิ่มสินค้า เพื่อเริ่มต้น")}
          </p>
        )}
      </div>
      {mode === "delete"
        ? item && (
            <ConfirmDialog
              title="ยืนยันการลบสินค้า"
              confirmLabel="ลบถาวร"
              busy={saving}
              onClose={() => {
                if (!saving) close();
              }}
              onConfirm={deleteItem}
            >
              <strong>
                {item.name} · คงเหลือ {num(item.stock)} {item.unit}
              </strong>
              <p>
                ลบสินค้านี้พร้อมยอดคงเหลือและประวัติรับเข้า–เบิกออกทั้งหมดอย่างถาวรหรือไม่?
                เมื่อลบแล้วจะกู้คืนไม่ได้
              </p>
              {failure && <p role="alert">{failure}</p>}
            </ConfirmDialog>
          )
        : mode === "details"
          ? item && (
              <Modal title={item.name} maxWidth={980} onClose={close}>
                <Details item={item} />
              </Modal>
            )
          : mode &&
            (mode !== "edit" || item) && (
              <InventoryForm {...{ mode, item, items, select, close }} />
            )}
    </div>
  );
}
