-- 019: 생기부 활동 확인
-- 학생별 활동 이름·주제 키워드. 학생 정보이므로 값은 저장소에 올리지 않고 DB에만 넣는다.
create table public.record_check_items (
  student_id uuid primary key references public.students(id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
create table public.record_check_replies (
  student_id uuid primary key references public.students(id) on delete cascade,
  status text not null check (status in ('ok','issue')),
  memo text not null default '' check (length(memo) <= 1000),
  handled boolean not null default false,
  replied_at timestamptz not null default now()
);
alter table public.class_settings add column record_check_open boolean not null default false;
alter table public.record_check_items enable row level security;
alter table public.record_check_replies enable row level security;
revoke all on public.record_check_items, public.record_check_replies from anon;
grant select, insert, update, delete on public.record_check_items, public.record_check_replies to authenticated;

-- 닫혀 있을 때는 테스트 계정만 볼 수 있다
create function public.can_record_check() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select record_check_open from class_settings where id = 1), false)
      or exists (select 1 from students where id = my_student_id() and role = 'test')
$$;
revoke all on function public.can_record_check() from public, anon;
grant execute on function public.can_record_check() to authenticated;

create policy "own items while open" on public.record_check_items for select to authenticated
  using (student_id = public.my_student_id() and public.can_record_check());
create policy "teacher manages items" on public.record_check_items for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy "own reply" on public.record_check_replies for select to authenticated
  using (student_id = public.my_student_id());
create policy "teacher manages replies" on public.record_check_replies for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());

-- 학생은 이 함수로만 제출한다 (본인 것만, 열려 있을 때만). 다시 제출하면 처리 표시가 풀린다.
create function public.submit_record_check(_status text, _memo text default '') returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_student_id();
begin
  if me is null then raise exception '다시 로그인해 주세요.'; end if;
  if not can_record_check() then raise exception '확인 기간이 아니에요.'; end if;
  if not exists (select 1 from record_check_items where student_id = me) then raise exception '확인할 내용이 없어요.'; end if;
  if _status is null or _status not in ('ok','issue') then raise exception '다시 시도해 주세요.'; end if;
  if _status = 'issue' and length(trim(coalesce(_memo, ''))) = 0 then raise exception '다른 점을 적어 주세요.'; end if;
  insert into record_check_replies (student_id, status, memo) values (me, _status, case when _status = 'ok' then '' else trim(_memo) end)
  on conflict (student_id) do update set status = excluded.status, memo = excluded.memo, handled = false, replied_at = now();
end $$;
revoke all on function public.submit_record_check(text, text) from public, anon;
grant execute on function public.submit_record_check(text, text) to authenticated;
