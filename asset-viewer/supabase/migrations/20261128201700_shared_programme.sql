begin;
-- Immutable programme snapshots. Source PDF bytes are never uploaded by this workflow.
create table public.programme_revisions(
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 revision_no integer not null check(revision_no>0),
 reference text not null check(length(trim(reference)) between 1 and 120),
 source_name text not null check(length(source_name) between 1 and 255),
 source_sha256 text not null check(source_sha256 ~ '^[0-9a-f]{64}$'),
 engine text not null check(length(engine) between 1 and 100),
 warning_count integer not null check(warning_count between 0 and 100000),
 row_count integer not null check(row_count between 1 and 10000),
 review_note text not null check(length(trim(review_note)) between 1 and 2000),
 created_by uuid not null,
 created_at timestamptz not null default now(),
 unique(project_id,revision_no),unique(project_id,id)
);
create table public.programme_activity_rows(
 project_id uuid not null,
 revision_id uuid not null,
 row_no integer not null check(row_no between 1 and 10000),
 activity_id text not null check(length(activity_id)<=200),
 name text not null check(length(trim(name)) between 1 and 2000),
 kind text not null check(kind in ('Activity','Start milestone','Finish milestone','Summary / WBS','Candidate')),
 milestone text not null check(length(milestone)<=200),
 duration text not null check(length(duration)<=200),
 start_date date, finish_date date, baseline_start date, baseline_finish date,
 page integer not null check(page between 1 and 100),
 source_y numeric not null check(source_y between 0 and 100000),
 indent_units numeric check(indent_units between -100 and 1000),
 layout text not null check(layout in ('Primavera P6','Generic table')),
 start_raw text not null check(length(start_raw)<=200),
 finish_raw text not null check(length(finish_raw)<=200),
 baseline_start_raw text not null check(length(baseline_start_raw)<=200),
 baseline_finish_raw text not null check(length(baseline_finish_raw)<=200),
 review text not null check(length(review)<=2000),
 primary key(revision_id,row_no),
 unique(project_id,revision_id,row_no),
 foreign key(project_id,revision_id) references public.programme_revisions(project_id,id) on delete restrict,
 check(start_date is not null or finish_date is not null)
);
create index programme_activity_project_idx on public.programme_activity_rows(project_id,revision_id,row_no);
create table public.programme_current(
 project_id uuid primary key references public.projects(id) on delete restrict,
 revision_id uuid not null,
 designated_by uuid not null,
 designated_at timestamptz not null default now(),
 foreign key(project_id,revision_id) references public.programme_revisions(project_id,id) on delete restrict
);
do $$declare t text;begin
 foreach t in array array['programme_revisions','programme_activity_rows','programme_current'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy programme_project_read on public.%I for select to authenticated using(workspace_private.project_access(project_id,false))',t);
 end loop;
end;$$;
-- Audit one event per immutable revision, plus each current designation.
create trigger sw_audit_change after insert on public.programme_revisions for each row execute function workspace_private.audit_project_change();
create trigger sw_audit_change after insert or update on public.programme_current for each row execute function workspace_private.audit_project_change();

create function workspace_private.import_programme_revision(pid uuid,ref text,filename text,sha text,engine_version text,warnings integer,note text,items jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid; n integer; count_rows integer; project_status text;
begin
 if auth.uid() is null or not workspace_private.project_access(pid,true) then raise exception 'Project editor required' using errcode='42501';end if;
 select status into project_status from public.projects where id=pid for update;
 if project_status is distinct from 'active' or not workspace_private.project_access(pid,true) then raise exception 'Active project editor required' using errcode='42501';end if;
 if jsonb_typeof(items) is distinct from 'array' or octet_length(items::text)>4194304 then raise exception 'Programme payload must be an array up to 4 MiB';end if;
 count_rows:=jsonb_array_length(items);
 if count_rows not between 1 and 10000 then raise exception 'Programme must contain 1 to 10000 rows';end if;
 select coalesce(max(revision_no),0)+1 into n from public.programme_revisions where project_id=pid;
 insert into public.programme_revisions(project_id,revision_no,reference,source_name,source_sha256,engine,warning_count,row_count,review_note,created_by)
 values(pid,n,trim(ref),filename,sha,engine_version,warnings,count_rows,trim(note),auth.uid()) returning id into rid;
 insert into public.programme_activity_rows(project_id,revision_id,row_no,activity_id,name,kind,milestone,duration,start_date,finish_date,baseline_start,baseline_finish,page,source_y,indent_units,layout,start_raw,finish_raw,baseline_start_raw,baseline_finish_raw,review)
 select pid,rid,ord::integer,coalesce(x->>'id',''),x->>'name',coalesce(x->>'kind','Candidate'),coalesce(x->>'milestone',''),coalesce(x->>'duration',''),
 nullif(x->>'start','')::date,nullif(x->>'finish','')::date,nullif(x->>'baselineStart','')::date,nullif(x->>'baselineFinish','')::date,
 (x->>'page')::integer,(x->>'sourceY')::numeric,(x->>'indentUnits')::numeric,coalesce(x->>'layout','Generic table'),
 coalesce(x->>'startRaw',''),coalesce(x->>'finishRaw',''),coalesce(x->>'baselineStartRaw',''),coalesce(x->>'baselineFinishRaw',''),coalesce(x->>'review','')
 from jsonb_array_elements(items) with ordinality as a(x,ord);
 return rid;
end;$$;
revoke all on function workspace_private.import_programme_revision(uuid,text,text,text,text,integer,text,jsonb) from public,anon;
grant execute on function workspace_private.import_programme_revision(uuid,text,text,text,text,integer,text,jsonb) to authenticated;
create function public.import_programme_revision(pid uuid,ref text,filename text,sha text,engine_version text,warnings integer,note text,items jsonb)
returns uuid language sql security invoker set search_path='' as $$select workspace_private.import_programme_revision(pid,ref,filename,sha,engine_version,warnings,note,items);$$;
revoke all on function public.import_programme_revision(uuid,text,text,text,text,integer,text,jsonb) from public,anon;
grant execute on function public.import_programme_revision(uuid,text,text,text,text,integer,text,jsonb) to authenticated;

create function workspace_private.designate_programme_revision(pid uuid,rid uuid,expected uuid)
returns void language plpgsql security definer set search_path='' as $$
declare oid uuid; status_value text; current_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501';end if;
 select organisation_id,status into oid,status_value from public.projects where id=pid for update;
 if oid is null or status_value<>'active' or not workspace_private.org_member(oid,true) then raise exception 'Active project organisation administrator required' using errcode='42501';end if;
 select revision_id into current_id from public.programme_current where project_id=pid;
 if current_id is distinct from expected then raise exception 'Current programme changed; refresh and retry' using errcode='40001';end if;
 if not exists(select 1 from public.programme_revisions where project_id=pid and id=rid) then raise exception 'Revision not found in this project';end if;
 if current_id=rid then return;end if;
 insert into public.programme_current(project_id,revision_id,designated_by,designated_at) values(pid,rid,auth.uid(),now())
 on conflict(project_id) do update set revision_id=excluded.revision_id,designated_by=excluded.designated_by,designated_at=excluded.designated_at;
end;$$;
revoke all on function workspace_private.designate_programme_revision(uuid,uuid,uuid) from public,anon;
grant execute on function workspace_private.designate_programme_revision(uuid,uuid,uuid) to authenticated;
create function public.designate_programme_revision(pid uuid,rid uuid,expected uuid)
returns void language sql security invoker set search_path='' as $$select workspace_private.designate_programme_revision(pid,rid,expected);$$;
revoke all on function public.designate_programme_revision(uuid,uuid,uuid) from public,anon;
grant execute on function public.designate_programme_revision(uuid,uuid,uuid) to authenticated;
commit;
