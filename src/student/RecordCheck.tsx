import { useCallback, useEffect, useState } from "react";
import type { Me } from "../App";
import { supabase } from "../lib/supabase";
import { errMsg } from "../lib/util";
import { groupItems, type RecordItem, type RecordReply } from "../lib/recordCheck";
import { Empty, Loading, useToast } from "../ui/kit";

/** preview: 선생님이 학생 화면을 미리 볼 때. 제출을 눌러도 화면만 바뀌고 저장하지 않는다. */
export default function RecordCheckStudent({ me, onHome, preview = false }: { me: Pick<Me, "id">; onHome: () => void; preview?: boolean }) {
  const toast = useToast();
  const [items, setItems] = useState<RecordItem[] | null>(null);
  const [reply, setReply] = useState<RecordReply | null>(null);
  const [mode, setMode] = useState<"list" | "write" | "done">("list");
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [{ data: row }, { data: saved }] = await Promise.all([
      supabase.from("record_check_items").select("items").eq("student_id", me.id).maybeSingle(),
      supabase.from("record_check_replies").select("*").eq("student_id", me.id).maybeSingle(),
    ]);
    const r = preview ? null : saved;
    setItems((row?.items as RecordItem[]) ?? []);
    setReply(r as RecordReply | null);
    setMemo(r?.memo ?? "");
    if (r) setMode("done");
  }, [me.id, preview]);
  useEffect(() => { load(); }, [load]);

  const submit = async (status: "ok" | "issue") => {
    if (preview) {
      setReply({ student_id: me.id, status, memo: status === "ok" ? "" : memo.trim(), replied_at: "", handled: false });
      return setMode("done");
    }
    setBusy(true);
    const { error } = await supabase.rpc("submit_record_check", { _status: status, _memo: status === "ok" ? "" : memo.trim() });
    setBusy(false);
    if (error) return toast(errMsg(error), "err");
    await load();
    setMode("done");
    scrollTo(0, 0);
  };

  if (!items) return <Loading />;
  if (!items.length) return <section className="card"><Empty>지금은 확인할 내용이 없어요.</Empty></section>;

  if (mode === "done" && reply) return (
    <section className="card py-9 text-center">
      <span className="ill mx-auto size-20 bg-mint"><i className="ti ti-check text-5xl" aria-hidden="true" /></span>
      <h1 className="mt-4 text-3xl">제출했어요</h1>
      <p className="mt-2 text-sm text-muted">{reply.status === "ok" ? "모두 맞다고 확인했어요." : "적어 준 내용은 선생님이 확인할게요."}<br />12월 31일까지는 다시 고칠 수 있어요.</p>
      {reply.status === "issue" && <p className="mt-4 whitespace-pre-wrap rounded-xl bg-pink px-4 py-3 text-left text-[15px]">{reply.memo}</p>}
      <div className="mt-6 flex justify-center gap-2">
        <button className="btn-outline" onClick={() => setMode("list")}>다시 확인하기</button>
        <button className="btn" onClick={onHome}>홈으로</button>
      </div>
    </section>
  );

  return (
    <>
      <div>
        <h1 className="text-3xl">생기부 활동 확인</h1>
        <p className="mt-1 text-sm text-muted">선생님이 기록한 내 활동이에요. 쭉 읽고 틀리거나 빠진 것이 있는지 봐 주세요. 12월 31일(목)까지예요.</p>
      </div>
      <section className="card space-y-4">
        {groupItems(items).map((g) => (
          <div key={g.group}>
            <h2 className="text-brand">{g.group}</h2>
            <dl className="divide-y divide-line">
              {g.items.map((it, i) => (
                <div key={i} className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-3 py-2">
                  <dt className="text-xs leading-snug text-muted">{it.name}</dt>
                  <dd className="whitespace-pre-line text-[15px] font-semibold leading-snug">{it.topic}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </section>
      {mode !== "write" ? (
        <div className="space-y-2">
          <button className="btn w-full py-3.5 text-base" disabled={busy} onClick={() => submit("ok")}>모두 맞아요</button>
          <button className="btn-outline w-full py-3.5 text-base" disabled={busy} onClick={() => setMode("write")}>다른 점이 있어요</button>
        </div>
      ) : (
        <section className="card">
          <label className="label" htmlFor="rc-memo">다르거나 빠진 활동을 적어 주세요</label>
          <textarea id="rc-memo" className="input" rows={4} maxLength={1000} autoFocus value={memo} onChange={(e) => setMemo(e.target.value)}
            placeholder="예: 저는 식품영양학과가 아니라 간호학과를 체험했어요." />
          <div className="mt-3 flex gap-2">
            <button className="btn-outline" onClick={() => setMode("list")}>취소</button>
            <button className="btn flex-1" disabled={busy || !memo.trim()} onClick={() => submit("issue")}>제출하기</button>
          </div>
        </section>
      )}
    </>
  );
}
