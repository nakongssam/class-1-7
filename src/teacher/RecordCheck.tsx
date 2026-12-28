import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { downloadCsv, errMsg } from "../lib/util";
import type { RecordReply } from "../lib/recordCheck";
import RecordCheckStudent from "../student/RecordCheck";
import { Empty, Loading, SkyDeco, Progress, Section, Tabs, useToast } from "../ui/kit";

type Row = { id: string; student_no: string; name: string; role: string; reply?: RecordReply };
const VIEWS = ["이의 있음", "미제출", "모두 맞음", "전체"] as const;
type View = (typeof VIEWS)[number];

export default function RecordCheckTeacher() {
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [view, setView] = useState<View>("이의 있음");
  const load = useCallback(async () => {
    const [{ data: st }, { data: it }, { data: rp }, { data: cs }] = await Promise.all([
      supabase.from("students").select("id, student_no, name, role").in("role", ["student", "test"]).eq("active", true).order("student_no"),
      supabase.from("record_check_items").select("student_id"),
      supabase.from("record_check_replies").select("*"),
      supabase.from("class_settings").select("record_check_open").eq("id", 1).maybeSingle(),
    ]);
    setOpen(!!cs?.record_check_open);
    const has = new Set((it ?? []).map((x) => x.student_id));
    const by = new Map(((rp ?? []) as RecordReply[]).map((r) => [r.student_id, r]));
    setRows((st ?? []).filter((s) => has.has(s.id)).map((s) => ({ ...s, reply: by.get(s.id) })));
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!rows) return <Loading />;

  const kind = (r: Row): View => (!r.reply ? "미제출" : r.reply.status === "ok" ? "모두 맞음" : "이의 있음");
  const of = (v: View) => (v === "전체" ? rows : rows.filter((r) => kind(r) === v));
  const real = rows.filter((r) => r.role === "student");
  const issues = of("이의 있음");
  const left = issues.filter((r) => r.role === "student" && !r.reply!.handled).length;
  const done = real.filter((r) => r.reply).length;
  const no = (r: Row) => Number(r.student_no.slice(-2));

  const handle = async (r: Row) => {
    const { error } = await supabase.from("record_check_replies").update({ handled: !r.reply!.handled }).eq("student_id", r.id);
    if (error) return toast(errMsg(error), "err");
    load();
  };
  const toggleOpen = async () => {
    if (!confirm(open ? "학생 화면에서 생기부 확인을 닫을까요?" : "학생 모두에게 생기부 확인을 열까요? 홈 화면에 바로 보입니다.")) return;
    const { error } = await supabase.from("class_settings").update({ record_check_open: !open }).eq("id", 1);
    if (error) return toast(errMsg(error), "err");
    toast(open ? "닫았어요." : "학생에게 열었어요.");
    load();
  };
  const copyMissing = async () => {
    await navigator.clipboard.writeText(`생기부 활동 확인 아직 안 한 사람: ${of("미제출").filter((r) => r.role === "student").map((r) => `${no(r)}번 ${r.name}`).join(", ")}`)
      .then(() => toast("미제출 명단을 복사했어요."), () => toast("복사하지 못했어요.", "err"));
  };

  return (
    <>
      <Section title="생기부 활동 확인" right={
        <div className="flex gap-2">
          <button className="btn btn-sm" onClick={() => setPreview((real[0] ?? rows[0])?.id ?? null)} disabled={!rows.length}>학생 화면 미리보기</button>
          <button className="btn-outline btn-sm" onClick={() => downloadCsv("1-7_생기부활동확인.csv", [["번호", "이름", "확인 여부", "이의 내용", "처리"], ...real.map((r) => [no(r), r.name, kind(r), r.reply?.memo, r.reply?.handled ? "O" : ""])])}>CSV</button>
        </div>}>
        <p className="mb-2"><b className="text-3xl font-black">{done}</b><span className="text-muted"> / {real.length}명 제출</span>
          <span className="ml-4 text-sm">처리할 이의 <b className="text-rose">{left}건</b></span></p>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span className={open ? "chip" : "chip-gray"}>{open ? "학생에게 열림" : "학생에게 닫힘"}</span>
          {!open && <span className="text-muted">테스트 계정에서만 보여요.</span>}
          <button className="btn-outline btn-sm" onClick={toggleOpen}>{open ? "닫기" : "학생에게 열기"}</button>
        </div>
        <Progress value={real.length ? (done / real.length) * 100 : 0} />
      </Section>
      <Tabs tabs={VIEWS} value={view} onChange={setView} badges={{ "이의 있음": left }} />
      <Section title={`${view} ${of(view).length}명`} right={view === "미제출" && of(view).length > 0 && <button className="btn-outline btn-sm" onClick={copyMissing}>명단 복사</button>}>
        {!of(view).length ? <Empty>해당하는 학생이 없어요.</Empty> : view === "이의 있음" ? (
          <ul className="divide-y divide-line">
            {issues.map((r) => (
              <li key={r.id} className={`grid items-center gap-2 py-3 sm:grid-cols-[120px_minmax(0,1fr)_auto] sm:gap-4 ${r.reply!.handled ? "opacity-60" : ""}`}>
                <span className="font-semibold"><span className="mr-1.5 text-sm text-muted">{no(r)}</span><button className="underline-offset-4 hover:underline" title="학생 화면 미리보기" onClick={() => setPreview(r.id)}>{r.name}</button>{r.role === "test" && <span className="chip-warn ml-1">테스트</span>}</span>
                <span className="whitespace-pre-wrap text-[15px]">{r.reply!.memo}</span>
                <button className="btn-outline btn-sm justify-self-start" onClick={() => handle(r)}>{r.reply!.handled ? "처리함 (되돌리기)" : "처리 완료로 표시"}</button>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {of(view).map((r) => (
              <li key={r.id} className="rounded-xl border border-line px-3 py-2">
                <span className="mr-1.5 text-xs text-muted">{no(r)}</span><button className="text-sm font-bold underline-offset-4 hover:underline" title="학생 화면 미리보기" onClick={() => setPreview(r.id)}>{r.name}</button>{r.role === "test" && <span className="chip-warn ml-1">테스트</span>}<br />
                <span className={kind(r) === "모두 맞음" ? "chip" : kind(r) === "이의 있음" ? "chip-red" : "chip-gray"}>{kind(r)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {preview && <Preview rows={rows} id={preview} onChange={setPreview} onClose={() => setPreview(null)} />}
    </>
  );
}

/** 학생에게 보일 화면을 한 명씩 넘겨 보기 (학생 화면과 같은 컴포넌트, 저장 안 함) */
function Preview({ rows, id, onChange, onClose }: { rows: Row[]; id: string; onChange: (id: string) => void; onClose: () => void }) {
  const [round, setRound] = useState(0);
  const i = rows.findIndex((r) => r.id === id);
  const prev = rows[i - 1], next = rows[i + 1];
  const label = (r: Row) => `${Number(r.student_no.slice(-2))}번 ${r.name}${r.role === "test" ? " (테스트)" : ""}`;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (/^(TEXTAREA|INPUT|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      if (e.key === "ArrowLeft" && prev) onChange(prev.id);
      if (e.key === "ArrowRight" && next) onChange(next.id);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [prev, next, onChange, onClose]);
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center gap-3 bg-ink/70 p-3" role="dialog" aria-modal="true" aria-label="학생 화면 미리보기" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-[420px] rounded-2xl bg-paper p-3">
        <div className="flex items-center gap-2">
          <button className="btn-outline btn-sm" disabled={!prev} onClick={() => prev && onChange(prev.id)}>이전</button>
          <select className="input min-w-0 flex-1 !py-1.5 text-center" aria-label="학생 고르기" value={id} onChange={(e) => onChange(e.target.value)}>
            {rows.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
          </select>
          <button className="btn-outline btn-sm" disabled={!next} onClick={() => next && onChange(next.id)}>다음</button>
          <button className="btn btn-sm" onClick={onClose}>닫기</button>
        </div>
        <p className="mt-2 text-center text-xs text-muted">미리보기예요. 버튼을 눌러 봐도 제출되지 않아요.</p>
      </div>
      <div key={`${id}-${round}`} className="relative min-h-0 w-full max-w-[420px] flex-1 overflow-y-auto overscroll-contain rounded-3xl bg-paper [transform:translateZ(0)]">
        <SkyDeco />
        <div className="relative space-y-4 px-5 py-6">
          <RecordCheckStudent me={{ id }} preview onHome={() => setRound((n) => n + 1)} />
        </div>
      </div>
    </div>
  );
}
