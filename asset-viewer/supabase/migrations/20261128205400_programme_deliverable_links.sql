begin;
create table public.programme_deliverable_links (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 revision_id uuid not null,
 row_no integer not null,
 deliverable_id uuid not null,
 purpose text not null check(purpose in ('submission','acceptance')),
 date_basis text not null check(date_basis in ('start','finish')),
 created_by uuid not null,
 created_at timestamptz not null default now(),
 removed_at timestamptz,
 removed_by uuid,
 foreign key(project_id,revision_id,row_no) references public.programme_activity_rows(project_id,revision_id,row_no) on delete restrict,
 foreign key(deliverable_id,project_id) references public.assurance_records(id,project_id) on delete restrict,
 check((removed_at is null)=(removed_by is null))
);
create unique index programme_link_active_unique on public.programme_deliverable_links(project_id,revision_id,row_no,deliverable_id,purpose) where removed_at is null;
create index programme_link_deliverable_idx on public.programme_deliverable_links(project_id,deliverable_id);
alter table public.programme_deliverable_links enable row level security;
revoke all on public.programme_deliverable_links from public,anon,authenticated;
grant select on public.programme_deliverable_links to authenticated;
create policy programme_link_read on public.programme_deliverable_links for select to authenticated using(workspace_private.project_access(project_id,false));
create trigger sw_audit_change after insert or update on public.programme_deliverable_links for each row execute function workspace_private.audit_project_change();

create function workspace_private.link_programme_deliverable(pid uuid,rid uuid,source_row integer,did uuid,link_purpose text,basis text,new_reference text,new_title text,copy_date boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.programme_activity_rows%rowtype; d uuid; lid uuid; target date; pstatus text;
begin
 if auth.uid() is null or not workspace_private.project_access(pid,true) then raise exception 'Project editor required' using errcode='42501';end if;
 select status into pstatus from public.projects where id=pid for update;
 if pstatus is distinct from 'active' or not workspace_private.project_access(pid,true) then raise exception 'Active project editor required' using errcode='42501';end if;
 if not exists(select 1 from public.programme_current where project_id=pid and revision_id=rid) then raise exception 'Programme is no longer current; refresh before linking' using errcode='40001';end if;
 select * into a from public.programme_activity_rows where project_id=pid and revision_id=rid and row_no=source_row;
 if not found or a.kind='Summary / WBS' then raise exception 'Select an activity or milestone in the current programme';end if;
 if link_purpose is null or link_purpose not in ('submission','acceptance') or basis is null or basis not in ('start','finish') then raise exception 'Choose a purpose and date basis';end if;
 target:=case when basis='start' then a.start_date else a.finish_date end;
 if target is null then raise exception 'The selected programme date is blank';end if;
 if did is null then
  if new_reference is null or new_title is null then raise exception 'Enter a document reference and title';end if;
  insert into public.assurance_records(project_id,kind,reference,title,status,details)
  values(pid,'deliverable',trim(new_reference),trim(new_title),'draft',
   case when copy_date is true then jsonb_build_object(case when link_purpose='submission' then 'planned_submission' else 'planned_acceptance' end,target::text) else '{}'::jsonb end)
  returning id into d;
 else
  select id into d from public.assurance_records where id=did and project_id=pid and kind='deliverable' and status<>'withdrawn';
  if not found then raise exception 'Deliverable not available in this project';end if;
 end if;
 insert into public.programme_deliverable_links(project_id,revision_id,row_no,deliverable_id,purpose,date_basis,created_by)
 values(pid,rid,source_row,d,link_purpose,basis,auth.uid()) returning id into lid;
 return d;
end;$$;
revoke all on function workspace_private.link_programme_deliverable(uuid,uuid,integer,uuid,text,text,text,text,boolean) from public,anon;
grant execute on function workspace_private.link_programme_deliverable(uuid,uuid,integer,uuid,text,text,text,text,boolean) to authenticated;
create function public.link_programme_deliverable(pid uuid,rid uuid,source_row integer,did uuid,link_purpose text,basis text,new_reference text,new_title text,copy_date boolean)
returns uuid language sql security invoker set search_path='' as $$select workspace_private.link_programme_deliverable(pid,rid,source_row,did,link_purpose,basis,new_reference,new_title,copy_date);$$;
revoke all on function public.link_programme_deliverable(uuid,uuid,integer,uuid,text,text,text,text,boolean) from public,anon;
grant execute on function public.link_programme_deliverable(uuid,uuid,integer,uuid,text,text,text,text,boolean) to authenticated;

create function workspace_private.remove_programme_deliverable_link(pid uuid,lid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not workspace_private.project_access(pid,true) or not exists(select 1 from public.projects where id=pid and status='active') then raise exception 'Active project editor required' using errcode='42501';end if;
 update public.programme_deliverable_links set removed_at=clock_timestamp(),removed_by=auth.uid() where project_id=pid and id=lid and removed_at is null;
 if not found then raise exception 'Active link not found';end if;
end;$$;
revoke all on function workspace_private.remove_programme_deliverable_link(uuid,uuid) from public,anon;
grant execute on function workspace_private.remove_programme_deliverable_link(uuid,uuid) to authenticated;
create function public.remove_programme_deliverable_link(pid uuid,lid uuid)
returns void language sql security invoker set search_path='' as $$select workspace_private.remove_programme_deliverable_link(pid,lid);$$;
revoke all on function public.remove_programme_deliverable_link(uuid,uuid) from public,anon;
grant execute on function public.remove_programme_deliverable_link(uuid,uuid) to authenticated;

-- Empty-only folder deletion. Existing RESTRICT foreign keys prevent deleting a
-- folder containing a document, child folder, or master asset (for root folders).
-- No PDF/storage deletion and no cascading deletion are granted.
grant delete on public.drawing_folders to authenticated;
create policy folders_delete_empty on public.drawing_folders for delete to authenticated
using(workspace_private.drawing_scheme_access(scheme_id,true));
grant delete on public.schemes to authenticated;
create policy scheme_delete_empty on public.schemes for delete to authenticated
using(workspace_private.project_access(project_id,true) and exists(select 1 from public.projects p where p.id=project_id and p.status='active'));

commit;
