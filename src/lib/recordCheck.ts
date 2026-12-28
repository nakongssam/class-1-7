/** 생기부 활동 확인: 활동 이름과 주제 키워드만 담는다 (특기사항 문장·평가는 넣지 않음) */
export type RecordItem = { group: string; name: string; topic: string };
export type RecordReply = { student_id: string; status: "ok" | "issue"; memo: string; replied_at: string; handled: boolean };

export function groupItems(items: RecordItem[]) {
  const out: { group: string; items: RecordItem[] }[] = [];
  items.forEach((it) => {
    const last = out[out.length - 1];
    if (last?.group === it.group) last.items.push(it);
    else out.push({ group: it.group, items: [it] });
  });
  return out;
}
