"use client";

import { useState } from "react";
import { formatYen } from "@/lib/format";
import type { Checklist, Memo, VisitLog } from "@/lib/types";

type Tab = "logs" | "checklist" | "memo";

export default function RecordsPanel({
  campSiteId,
  logs,
  checklists,
  memos,
  onChange,
}: {
  campSiteId: string;
  logs: VisitLog[];
  checklists: Checklist[];
  memos: Memo[];
  onChange: () => void;
}) {
  const [tab, setTab] = useState<Tab>("logs");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 text-sm border-b border-black/10 dark:border-white/10">
        {(
          [
            ["logs", `行った記録 (${logs.length})`],
            ["checklist", "持ち物チェックリスト"],
            ["memo", `メモ (${memos.length})`],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3 py-2 -mb-px border-b-2 ${
              tab === key ? "border-blue-600 font-medium" : "border-transparent text-black/50 dark:text-white/50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "logs" && <LogsTab campSiteId={campSiteId} logs={logs} onChange={onChange} />}
      {tab === "checklist" && <ChecklistTab campSiteId={campSiteId} checklists={checklists} onChange={onChange} />}
      {tab === "memo" && <MemoTab campSiteId={campSiteId} memos={memos} onChange={onChange} />}
    </div>
  );
}

function LogsTab({ campSiteId, logs, onChange }: { campSiteId: string; logs: VisitLog[]; onChange: () => void }) {
  const [visitDate, setVisitDate] = useState("");
  const [nights, setNights] = useState("1");
  const [totalCost, setTotalCost] = useState("");
  const [rating, setRating] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!visitDate) return;
    setSubmitting(true);
    try {
      await fetch(`/api/campsites/${campSiteId}/logs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitDate,
          nights: Number(nights) || 1,
          totalCost: totalCost ? Number(totalCost) : null,
          rating: rating ? Number(rating) : null,
          notes: notes || null,
        }),
      });
      setVisitDate("");
      setNights("1");
      setTotalCost("");
      setRating("");
      setNotes("");
      onChange();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    await fetch(`/api/logs/${id}`, { method: "DELETE" });
    onChange();
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={handleSubmit} className="border border-black/10 dark:border-white/10 rounded-lg p-3 flex flex-wrap gap-3 items-end text-xs">
        <label className="flex flex-col gap-1">
          訪問日
          <input type="date" className="input" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} required />
        </label>
        <label className="flex flex-col gap-1">
          泊数
          <input type="number" min={1} className="input w-16" value={nights} onChange={(e) => setNights(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          実際のトータルコスト(円)
          <input className="input w-32" value={totalCost} onChange={(e) => setTotalCost(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          評価(1-5)
          <input type="number" min={1} max={5} className="input w-16" value={rating} onChange={(e) => setRating(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 flex-1 min-w-40">
          メモ
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <button type="submit" disabled={submitting} className="border border-black/20 dark:border-white/20 rounded px-3 py-1.5">
          記録する
        </button>
      </form>

      <ul className="flex flex-col gap-2">
        {logs.map((log) => (
          <li key={log.id} className="border border-black/10 dark:border-white/10 rounded-lg p-3 text-sm flex justify-between items-start">
            <div>
              <div className="font-medium">
                {new Date(log.visitDate).toLocaleDateString("ja-JP")}（{log.nights}泊）
                {log.rating != null && <span className="ml-2">{"★".repeat(log.rating)}</span>}
              </div>
              {log.totalCost != null && <div className="text-xs text-black/60 dark:text-white/60">実コスト: {formatYen(log.totalCost)}</div>}
              {log.notes && <div className="text-xs mt-1">{log.notes}</div>}
            </div>
            <button onClick={() => handleDelete(log.id)} className="text-xs text-red-500">
              削除
            </button>
          </li>
        ))}
        {logs.length === 0 && <p className="text-xs text-black/40">まだ記録がありません。</p>}
      </ul>
    </div>
  );
}

function ChecklistTab({
  campSiteId,
  checklists,
  onChange,
}: {
  campSiteId: string;
  checklists: Checklist[];
  onChange: () => void;
}) {
  const [newItemLabel, setNewItemLabel] = useState<Record<string, string>>({});

  async function toggleItem(itemId: string, checked: boolean) {
    await fetch(`/api/checklist-items/${itemId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checked }),
    });
    onChange();
  }

  async function deleteItem(itemId: string) {
    await fetch(`/api/checklist-items/${itemId}`, { method: "DELETE" });
    onChange();
  }

  async function addItem(checklistId: string) {
    const label = newItemLabel[checklistId]?.trim();
    if (!label) return;
    await fetch(`/api/checklists/${checklistId}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label }),
    });
    setNewItemLabel((prev) => ({ ...prev, [checklistId]: "" }));
    onChange();
  }

  async function createChecklist() {
    await fetch(`/api/campsites/${campSiteId}/checklists`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "持ち物チェックリスト", items: [] }),
    });
    onChange();
  }

  return (
    <div className="flex flex-col gap-4">
      {checklists.map((checklist) => (
        <div key={checklist.id} className="border border-black/10 dark:border-white/10 rounded-lg p-3">
          <div className="font-medium text-sm mb-2">{checklist.name}</div>
          <ul className="flex flex-col gap-1">
            {checklist.items.map((item) => (
              <li key={item.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={item.checked} onChange={(e) => toggleItem(item.id, e.target.checked)} />
                <span className={item.checked ? "line-through text-black/40 dark:text-white/40" : ""}>{item.label}</span>
                <button onClick={() => deleteItem(item.id)} className="ml-auto text-xs text-red-500">
                  削除
                </button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2 mt-2">
            <input
              className="input flex-1 text-xs"
              placeholder="持ち物を追加"
              value={newItemLabel[checklist.id] ?? ""}
              onChange={(e) => setNewItemLabel((prev) => ({ ...prev, [checklist.id]: e.target.value }))}
              onKeyDown={(e) => e.key === "Enter" && addItem(checklist.id)}
            />
            <button onClick={() => addItem(checklist.id)} className="text-xs border border-black/20 dark:border-white/20 rounded px-2">
              追加
            </button>
          </div>
        </div>
      ))}
      {checklists.length === 0 && (
        <button onClick={createChecklist} className="self-start text-xs border border-black/20 dark:border-white/20 rounded px-3 py-1.5">
          + チェックリストを作成
        </button>
      )}
    </div>
  );
}

function MemoTab({ campSiteId, memos, onChange }: { campSiteId: string; memos: Memo[]; onChange: () => void }) {
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setSubmitting(true);
    try {
      await fetch(`/api/campsites/${campSiteId}/memos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      setBody("");
      onChange();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    await fetch(`/api/memos/${id}`, { method: "DELETE" });
    onChange();
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <textarea
          className="input flex-1"
          rows={2}
          placeholder="感想・備忘録を書く"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <button type="submit" disabled={submitting} className="border border-black/20 dark:border-white/20 rounded px-3 self-start py-1.5 text-sm">
          追加
        </button>
      </form>
      <ul className="flex flex-col gap-2">
        {memos.map((memo) => (
          <li key={memo.id} className="border border-black/10 dark:border-white/10 rounded-lg p-3 text-sm flex justify-between gap-3">
            <div>
              <div className="text-xs text-black/40 mb-1">{new Date(memo.createdAt).toLocaleString("ja-JP")}</div>
              <div className="whitespace-pre-wrap">{memo.body}</div>
            </div>
            <button onClick={() => handleDelete(memo.id)} className="text-xs text-red-500 shrink-0">
              削除
            </button>
          </li>
        ))}
        {memos.length === 0 && <p className="text-xs text-black/40">まだメモがありません。</p>}
      </ul>
    </div>
  );
}
