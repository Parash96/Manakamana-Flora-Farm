"use client";

import { useState } from "react";
import { sendCustomerReset } from "../customerActions";
import { btnGhost, card, errorText, okText } from "./ui";

export type CustomerRow = {
  id: string;
  email: string;
  name: string;
  phone: string;
  verified: boolean;
  google: boolean;
  orders: number;
  createdAt: string;
};

function Row({ c }: { c: CustomerRow }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  async function send() {
    setBusy(true);
    setNote(null);
    try {
      const res = await sendCustomerReset(c.id);
      setNote(res.ok ? { ok: true, text: "Reset email sent." } : { ok: false, text: res.error });
    } catch {
      setNote({ ok: false, text: "Could not send. Try again." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <tr className="border-t border-base/10 align-top">
      <td className="px-3 py-3 font-medium break-all">{c.email}</td>
      <td className="px-3 py-3">{c.name}</td>
      <td className="px-3 py-3">{c.phone || "-"}</td>
      <td className="px-3 py-3">{c.verified ? "Yes" : "No"}{c.google ? " (Google)" : ""}</td>
      <td className="px-3 py-3 tabular-nums">{c.orders}</td>
      <td className="px-3 py-3 whitespace-nowrap">{c.createdAt.slice(0, 10)}</td>
      <td className="px-3 py-3">
        <button type="button" onClick={send} disabled={busy} className={btnGhost}>
          {busy ? "Sending…" : "Send reset email"}
        </button>
        {note && <p role="status" className={`mt-2 ${note.ok ? okText : errorText}`}>{note.text}</p>}
      </td>
    </tr>
  );
}

export function CustomersList({ customers }: { customers: CustomerRow[] }) {
  if (customers.length === 0) return <p className="py-8 text-center text-base/70">No customer accounts yet.</p>;
  return (
    <div className={`${card} overflow-x-auto p-0`}>
      <table className="w-full min-w-[56rem] text-left text-sm">
        <thead className="text-base/70">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">Email</th>
            <th scope="col" className="px-3 py-2 font-medium">Name</th>
            <th scope="col" className="px-3 py-2 font-medium">Phone</th>
            <th scope="col" className="px-3 py-2 font-medium">Verified</th>
            <th scope="col" className="px-3 py-2 font-medium">Orders</th>
            <th scope="col" className="px-3 py-2 font-medium">Created</th>
            <th scope="col" className="px-3 py-2 font-medium"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>{customers.map((c) => <Row key={c.id} c={c} />)}</tbody>
      </table>
    </div>
  );
}
