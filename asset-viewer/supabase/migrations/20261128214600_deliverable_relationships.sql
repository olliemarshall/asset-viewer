begin;
-- Revision-aware links, not approvals. Preserve the historical association on removal.
create table public.deliverable_relationships(
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 deliverable_id uuid not null,
 deliverable_revision text not null check(length(deliverable_revision) between 1 and 100),
 drawing_id uuid,
 scheme_id uuid,
 record_id uuid,
 target_version integer,
 relation text not null check(relation in ('design','supporting_document','issue','evidence')),
 note text not null default '' check(length(note)<=1000),
 created_by uuid not null,
 created_at timestamptz not null default now(),
 removed_by uuid,
 removed_at timestamptz,
 foreign key(deliverable_id,project_id) references public.assurance_records(id,project_id) on delete restrict,
 foreign key(record_id,project_id) references public.assurance_records(id,project_id) on delete restrict,
 foreign key(drawing_id,scheme_id) references public.drawings(id,scheme_id) on delete restrict,
 foreign key(scheme_id,project_id) references public.schemes(id,project_id) on delete restrict,
 check((removed_at is null)=(removed_by is null)),
 check((drawing_id is not null and scheme_id is not null and record_id is null and target_version is null and relation in ('design','supporting_document')) or
 (record_id is not null and drawing_id is null and scheme_id is null and target_version is not null and target_version>0 and relation in ('issue','evidence'))),
 check(record_id is null or record_id<>deliverable_id)
);
create unique index deliverable_drawing_active on public.deliverable_relationships(deliverable_id,deliverable_revision,drawing_id,relation) where removed_at is null and drawing_id is not null;
create unique index deliverable_record_active on public.deliverable_relationships(deliverable_id,deliverable_revision,record_id,relation) where removed_at is null and record_id is not null;
create index deliverable_relationship_project_idx on public.deliverable_relationships(project_id,id);
create index deliverable_relationship_drawing_idx on public.deliverable_relationships(drawing_id) where drawing_id is not null;
create index deliverable_relationship_record_idx on public.deliverable_relationships(record_id) where record_id is not null;
alter table public.deliverable_relationships enable row level security;
revoke all on public.deliverable_relationships from public,anon,authenticated;
grant select on public.deliverable_relationships to authenticated;
create policy deliverable_relationship_read on public.deliverable_relationships for select to authenticated using(workspace_private.project_access(project_id,false));
create trigger sw_audit_change after insert or update on public.deliverable_relationships for each row execute function workspace_private.audit_project_change();

create function workspace_private.add_deliverable_relationship(pid uuid,did uuid,expected_version integer,drawing uuid,record uuid,relationship text,remarks text)
returns uuid language plpgsql security definer set search_path='' as $$
declare d public.assurance_records%rowtype; t public.assurance_records%rowtype; s uuid; lid uuid; rev text; target_ver integer;
begin
 if auth.uid() is null or not workspace_private.project_access(pid,true) then raise exception 'Project editor required' using errcode='42501';end if;
 perform 1 from public.projects where id=pid and status='active' for update;
 if not found or not workspace_private.project_access(pid,true) then raise exception 'Active project editor required' using errcode='42501';end if;
 select * into d from public.assurance_records where id=did and project_id=pid and kind='deliverable' and status<>'withdrawn' for update;
 if not found then raise exception 'Deliverable not available';end if;
 if d.version is distinct from expected_version then raise exception 'Deliverable changed; refresh and retry' using errcode='40001';end if;
 rev:=trim(coalesce(d.details->>'revision',''));
 if length(rev) not between 1 and 100 then raise exception 'Save a deliverable revision before linking';end if;
 if (drawing is null)=(record is null) then raise exception 'Select exactly one target';end if;
 if drawing is not null then
  if relationship is null or relationship not in ('design','supporting_document') then raise exception 'Invalid document relationship';end if;
  select dr.scheme_id into s from public.drawings dr join public.schemes sc on sc.id=dr.scheme_id where dr.id=drawing and sc.project_id=pid and dr.upload_status='ready';
  if not found or not workspace_private.drawing_scheme_access(s,false) then raise exception 'Stored drawing not available in project';end if;
 else
  if relationship is null or relationship not in ('issue','evidence') then raise exception 'Invalid assurance relationship';end if;
  select * into t from public.assurance_records where id=record and project_id=pid and kind in ('tq','rfi','variation','idc','idr','hazard','change','ecc','ecmp') and status<>'withdrawn' for share;
  if not found then raise exception 'Assurance record not available in project';end if;
  target_ver:=t.version;
 end if;
 insert into public.deliverable_relationships(project_id,deliverable_id,deliverable_revision,drawing_id,scheme_id,record_id,target_version,relation,note,created_by)
 values(pid,did,rev,drawing,s,record,target_ver,relationship,trim(coalesce(remarks,'')),auth.uid()) returning id into lid;
 return lid;
end;$$;
revoke all on function workspace_private.add_deliverable_relationship(uuid,uuid,integer,uuid,uuid,text,text) from public,anon;
grant execute on function workspace_private.add_deliverable_relationship(uuid,uuid,integer,uuid,uuid,text,text) to authenticated;
create function public.add_deliverable_relationship(pid uuid,did uuid,expected_version integer,drawing uuid,record uuid,relationship text,remarks text)
returns uuid language sql security invoker set search_path='' as $$select workspace_private.add_deliverable_relationship(pid,did,expected_version,drawing,record,relationship,remarks);$$;
revoke all on function public.add_deliverable_relationship(uuid,uuid,integer,uuid,uuid,text,text) from public,anon;
grant execute on function public.add_deliverable_relationship(uuid,uuid,integer,uuid,uuid,text,text) to authenticated;
create function workspace_private.remove_deliverable_relationship(pid uuid,lid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not workspace_private.project_access(pid,true) then raise exception 'Project editor required' using errcode='42501';end if;
 perform 1 from public.projects where id=pid and status='active' for update;
 if not found or not workspace_private.project_access(pid,true) then raise exception 'Active project editor required' using errcode='42501';end if;
 update public.deliverable_relationships set removed_at=clock_timestamp(),removed_by=auth.uid() where project_id=pid and id=lid and removed_at is null;
 if not found then raise exception 'Active link not found';end if;
end;$$;
revoke all on function workspace_private.remove_deliverable_relationship(uuid,uuid) from public,anon;
grant execute on function workspace_private.remove_deliverable_relationship(uuid,uuid) to authenticated;
create function public.remove_deliverable_relationship(pid uuid,lid uuid)
returns void language sql security invoker set search_path='' as $$select workspace_private.remove_deliverable_relationship(pid,lid);$$;
revoke all on function public.remove_deliverable_relationship(uuid,uuid) from public,anon;
grant execute on function public.remove_deliverable_relationship(uuid,uuid) to authenticated;
commit;
