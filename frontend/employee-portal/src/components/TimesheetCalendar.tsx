import React, { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus, Save, Table2, Trash2,
} from 'lucide-react';
import { api, Badge, Button, Card, formatLabel, useToast } from '@hiresphere/shared-ui';

interface Props {
  memberId?: string;
  myProjects: any[];
  timesheets: any[];
  onRefresh: () => void;
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toIso(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMonday(date: Date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function addDays(date: Date, n: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

export const TimesheetCalendar: React.FC<Props> = ({ memberId, myProjects, timesheets, onRefresh }) => {
  const { toast } = useToast();
  const todayIso = toIso(new Date());

  const [mode, setMode] = useState<'week' | 'month' | 'list'>('week');
  const [weekStart, setWeekStart] = useState<Date>(() => getMonday(new Date()));
  const [monthCursor, setMonthCursor] = useState<Date>(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });

  // Employee-added project rows on the weekly calendar
  const [addedCodes, setAddedCodes] = useState<string[]>(() =>
    myProjects.slice(0, 2).map((p) => p.code)
  );
  const [pickCode, setPickCode] = useState<string>('');

  // Draft hours keyed by `${project_code}|${iso}`
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingWeek, setSavingWeek] = useState(false);

  // Quick day-entry modal state (for Month calendar click)
  const [dayModal, setDayModal] = useState<string | null>(null);
  const [modalCode, setModalCode] = useState<string>(myProjects[0]?.code || '');
  const [modalHours, setModalHours] = useState('8');
  const [modalTask, setModalTask] = useState('Daily project work');

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  // Merge logged timesheets with project rows added by the employee
  const activeProjectCodes = useMemo(() => {
    const set = new Set<string>(addedCodes);
    weekDays.forEach((wd) => {
      const iso = toIso(wd);
      timesheets.forEach((t) => {
        if (t.work_date === iso && t.project_code) set.add(t.project_code);
      });
    });
    if (set.size === 0 && myProjects.length > 0) {
      set.add(myProjects[0].code);
    }
    return Array.from(set);
  }, [addedCodes, weekDays, timesheets, myProjects]);

  const projectByCode = useMemo(() => {
    const m: Record<string, any> = {};
    myProjects.forEach((p) => { m[p.code] = p; });
    return m;
  }, [myProjects]);

  // Sum already-saved hours per `${code}|${iso}`
  const savedHoursMap = useMemo(() => {
    const m: Record<string, number> = {};
    timesheets.forEach((t) => {
      const k = `${t.project_code}|${t.work_date}`;
      m[k] = Number(((m[k] || 0) + Number(t.hours || 0)).toFixed(1));
    });
    return m;
  }, [timesheets]);

  const dayTotalSaved = (iso: string) =>
    timesheets
      .filter((t) => t.work_date === iso)
      .reduce((acc, t) => acc + Number(t.hours || 0), 0);

  const rowTotalWeek = (code: string) =>
    weekDays.reduce((acc, wd) => {
      const iso = toIso(wd);
      const k = `${code}|${iso}`;
      const dVal = drafts[k] !== undefined && drafts[k] !== '' ? Number(drafts[k]) : 0;
      return acc + (savedHoursMap[k] || 0) + (isNaN(dVal) ? 0 : dVal);
    }, 0);

  const grandTotalWeek = weekDays.reduce((acc, wd) => {
    const iso = toIso(wd);
    const saved = dayTotalSaved(iso);
    const added = activeProjectCodes.reduce((s, code) => {
      const v = drafts[`${code}|${iso}`];
      const n = v !== undefined && v !== '' ? Number(v) : 0;
      return s + (isNaN(n) ? 0 : n);
    }, 0);
    return acc + saved + added;
  }, 0);

  const handleAddProjectRow = () => {
    const target = pickCode || myProjects.find((p) => !activeProjectCodes.includes(p.code))?.code;
    if (!target) {
      toast('All assigned project codes are already added to the calendar.', 'info');
      return;
    }
    if (!addedCodes.includes(target)) {
      setAddedCodes((prev) => [...prev, target]);
      toast(`Added project ${target} to your timesheet calendar.`, 'success');
    }
    setPickCode('');
  };

  const handleSaveWeek = async () => {
    const entries = Object.entries(drafts)
      .map(([k, v]) => {
        const [project_code, work_date] = k.split('|');
        const hours = Number(v);
        return { project_code, work_date, hours };
      })
      .filter((e) => !isNaN(e.hours) && e.hours > 0);

    if (entries.length === 0) {
      toast('Enter hours in at least one day cell before saving.', 'info');
      return;
    }
    setSavingWeek(true);
    try {
      for (const e of entries) {
        await api.post('/employers/hrms/timesheets', {
          member_id: memberId,
          project_code: e.project_code,
          task: 'Calendar timesheet entry',
          work_date: e.work_date,
          hours: e.hours,
        });
      }
      setDrafts({});
      toast(`Saved ${entries.length} timesheet entr${entries.length === 1 ? 'y' : 'ies'}!`, 'success');
      onRefresh();
    } catch (err: any) {
      toast(err.message || 'Failed to save timesheet entries', 'error');
    } finally {
      setSavingWeek(false);
    }
  };

  const quickAddMut = useMutation({
    mutationFn: () =>
      api.post('/employers/hrms/timesheets', {
        member_id: memberId,
        project_code: modalCode || myProjects[0]?.code,
        task: modalTask || 'Daily project work',
        work_date: dayModal,
        hours: Number(modalHours),
      }),
    onSuccess: (r) => {
      toast(r.message, 'success');
      setDayModal(null);
      setModalTask('Daily project work');
      setModalHours('8');
      onRefresh();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  // Month grid builder
  const monthCells = useMemo(() => {
    const y = monthCursor.getFullYear();
    const m = monthCursor.getMonth();
    const first = new Date(y, m, 1);
    const last = new Date(y, m + 1, 0);
    const startPad = first.getDay() === 0 ? 6 : first.getDay() - 1;
    const cells: (Date | null)[] = [];
    for (let i = 0; i < startPad; i++) cells.push(null);
    for (let d = 1; d <= last.getDate(); d++) cells.push(new Date(y, m, d));
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [monthCursor]);

  const draftCount = Object.values(drafts).filter((v) => v && Number(v) > 0).length;

  return (
    <div className="space-y-3.5">
      {/* Toolbar: Mode Switcher + Add Project Row */}
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl border gap-0.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
          {([
            { id: 'week', label: 'Week Calendar', icon: <CalendarIcon className="w-3.5 h-3.5" /> },
            { id: 'month', label: 'Month View', icon: <CalendarIcon className="w-3.5 h-3.5" /> },
            { id: 'list', label: 'Log Table', icon: <Table2 className="w-3.5 h-3.5" /> },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMode(t.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition"
              style={
                mode === t.id
                  ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(15,23,42,0.1)' }
                  : { color: 'var(--hs-muted)' }
              }
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {myProjects.length > 0 && mode === 'week' && (
            <>
              <select
                value={pickCode}
                onChange={(e) => setPickCode(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border text-xs font-bold outline-none"
                style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
              >
                <option value="">Select assigned project…</option>
                {myProjects.map((p) => (
                  <option key={p.id} value={p.code}>{p.code} — {p.name}</option>
                ))}
              </select>
              <Button size="sm" variant="outline" onClick={handleAddProjectRow}>
                <Plus className="w-3.5 h-3.5" /> Add Project Row
              </Button>
            </>
          )}
          {mode === 'week' && (
            <Button size="sm" variant="jade" loading={savingWeek} disabled={draftCount === 0} onClick={handleSaveWeek}>
              <Save className="w-3.5 h-3.5" /> Save Week {draftCount > 0 ? `(${draftCount})` : ''}
            </Button>
          )}
        </div>
      </Card>

      {mode === 'week' && (
        <Card className="p-0 overflow-hidden">
          <div className="px-4 py-3 border-b flex items-center justify-between gap-2 flex-wrap" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setWeekStart((d) => addDays(d, -7))} className="p-1.5 rounded-lg border bg-white hover:bg-slate-50" style={{ borderColor: 'var(--hs-border)' }}>
                <ChevronLeft className="w-4 h-4" />
              </button>
              <Button size="sm" variant="outline" onClick={() => setWeekStart(getMonday(new Date()))}>Today</Button>
              <button type="button" onClick={() => setWeekStart((d) => addDays(d, 7))} className="p-1.5 rounded-lg border bg-white hover:bg-slate-50" style={{ borderColor: 'var(--hs-border)' }}>
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="ml-2 text-xs font-extrabold">
                {weekDays[0].toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} – {weekDays[6].toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
              </span>
            </div>
            <div className="text-xs font-bold">
              Week Total: <span className="font-mono-num text-sm text-emerald-700">{grandTotalWeek.toFixed(1)}h</span> / 40h
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-xs border-collapse">
              <thead>
                <tr className="border-b text-[10.5px] uppercase font-bold" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                  <th className="px-4 py-2.5 text-left w-[240px]">Project Code &amp; Name</th>
                  {weekDays.map((wd, i) => {
                    const iso = toIso(wd);
                    const isToday = iso === todayIso;
                    const isWeekend = i >= 5;
                    return (
                      <th
                        key={iso}
                        className="px-2 py-2.5 text-center"
                        style={{
                          backgroundColor: isToday ? 'rgba(15,118,110,0.10)' : isWeekend ? 'var(--hs-surface-alt)' : undefined,
                          color: isToday ? '#0F766E' : undefined,
                        }}
                      >
                        <div>{DAY_NAMES[i]}</div>
                        <div className="font-mono-num text-[11px] font-extrabold">{wd.getDate()}</div>
                      </th>
                    );
                  })}
                  <th className="px-3 py-2.5 text-right w-[82px]">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {activeProjectCodes.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                      No project codes assigned yet. Ask your Reporting Manager to assign a Project Code.
                    </td>
                  </tr>
                ) : activeProjectCodes.map((code) => {
                  const pr = projectByCode[code];
                  return (
                    <tr key={code} className="align-middle">
                      <td className="px-4 py-3">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-num text-[10.5px] font-extrabold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">{code}</span>
                              {pr && <Badge tone={pr.billable ? 'jade' : 'neutral'}>{pr.billable ? 'Bill' : 'Int'}</Badge>}
                            </div>
                            <div className="font-bold truncate mt-1" title={pr?.name || code}>{pr?.name || code}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAddedCodes((prev) => prev.filter((c) => c !== code))}
                            className="p-1 rounded hover:bg-rose-50 text-rose-500 opacity-60 hover:opacity-100"
                            title="Hide row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      {weekDays.map((wd, i) => {
                        const iso = toIso(wd);
                        const k = `${code}|${iso}`;
                        const saved = savedHoursMap[k] || 0;
                        const isWeekend = i >= 5;
                        return (
                          <td
                            key={iso}
                            className="px-1.5 py-2.5 text-center"
                            style={{ backgroundColor: isWeekend ? 'var(--hs-surface-alt)' : undefined }}
                          >
                            {saved > 0 && (
                              <div className="text-[10px] font-mono-num font-bold text-emerald-700 mb-0.5">
                                {saved}h saved
                              </div>
                            )}
                            <input
                              type="number"
                              min={0}
                              max={24}
                              step={0.5}
                              placeholder="+0"
                              value={drafts[k] ?? ''}
                              onChange={(e) => setDrafts((p) => ({ ...p, [k]: e.target.value }))}
                              className="w-16 text-center font-mono-num font-bold py-1.5 rounded-lg border outline-none focus:ring-2 focus:ring-teal-500/30"
                              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: drafts[k] ? '#0F766E' : 'var(--hs-border)' }}
                            />
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-right font-mono-num font-extrabold text-sm">
                        {rowTotalWeek(code).toFixed(1)}h
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t font-extrabold" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                  <td className="px-4 py-2.5">Daily Total</td>
                  {weekDays.map((wd) => {
                    const iso = toIso(wd);
                    const total = dayTotalSaved(iso) + activeProjectCodes.reduce((s, code) => {
                      const n = Number(drafts[`${code}|${iso}`] || 0);
                      return s + (isNaN(n) ? 0 : n);
                    }, 0);
                    return (
                      <td key={iso} className="px-2 py-2.5 text-center font-mono-num" style={{ color: total >= 8 ? '#047857' : 'var(--hs-ink)' }}>
                        {total.toFixed(1)}h
                      </td>
                    );
                  })}
                  <td className="px-3 py-2.5 text-right font-mono-num text-emerald-700">{grandTotalWeek.toFixed(1)}h</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}

      {mode === 'month' && (
        <Card className="p-0 overflow-hidden">
          <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))} className="p-1.5 rounded-lg border bg-white" style={{ borderColor: 'var(--hs-border)' }}>
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-extrabold text-sm min-w-[140px] text-center">
                {monthCursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </span>
              <button type="button" onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))} className="p-1.5 rounded-lg border bg-white" style={{ borderColor: 'var(--hs-border)' }}>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Click any date to add project hours</span>
          </div>
          <div className="grid grid-cols-7 border-b text-[10px] font-bold uppercase text-center" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
            {DAY_NAMES.map((dn) => <div key={dn} className="py-2">{dn}</div>)}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y" style={{ borderColor: 'var(--hs-border)' }}>
            {monthCells.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} className="h-24" style={{ backgroundColor: 'var(--hs-surface-alt)' }} />;
              const iso = toIso(cell);
              const dayLogs = timesheets.filter((t) => t.work_date === iso);
              const total = dayLogs.reduce((a, b) => a + Number(b.hours || 0), 0);
              const isToday = iso === todayIso;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    if (myProjects.length === 0) {
                      toast('Ask your Reporting Manager to assign a Project Code first.', 'info');
                      return;
                    }
                    setModalCode(myProjects[0]?.code || '');
                    setDayModal(iso);
                  }}
                  className="h-24 p-2 text-left flex flex-col justify-between transition hover:bg-teal-50/50"
                  style={{ backgroundColor: isToday ? 'rgba(15,118,110,0.08)' : undefined }}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className={`text-xs font-extrabold font-mono-num ${isToday ? 'px-1.5 py-0.5 rounded bg-teal-600 text-white' : ''}`}>
                      {cell.getDate()}
                    </span>
                    {total > 0 && <span className="text-[10px] font-mono-num font-bold text-emerald-700">{total}h</span>}
                  </div>
                  <div className="space-y-0.5 overflow-hidden">
                    {dayLogs.slice(0, 2).map((dl) => (
                      <div key={dl.id} className="text-[9.5px] font-mono-num truncate px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                        {dl.project_code} · {dl.hours}h
                      </div>
                    ))}
                    {dayLogs.length > 2 && <div className="text-[9px] font-bold opacity-60">+{dayLogs.length - 2} more</div>}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {mode === 'list' && (
        <Card className="p-0 overflow-hidden">
          <table className="w-full table-fixed text-xs text-left border-collapse">
            <thead>
              <tr className="border-b uppercase text-[10px] font-bold" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <th className="px-4 py-2.5 w-[13%]">Date</th>
                <th className="px-2 py-2.5 w-[16%]">Project Code</th>
                <th className="px-2 py-2.5 w-[22%]">Project</th>
                <th className="px-2 py-2.5 w-[24%]">Task</th>
                <th className="px-2 py-2.5 w-[10%] text-right">Hours</th>
                <th className="px-4 py-2.5 w-[15%] text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {timesheets.map((ts) => (
                <tr key={ts.id}>
                  <td className="px-4 py-3 font-mono-num">{ts.work_date}</td>
                  <td className="px-2 py-3"><span className="font-mono-num text-[10.5px] font-bold px-2 py-0.5 rounded bg-slate-100">{ts.project_code || '—'}</span></td>
                  <td className="px-2 py-3 font-bold truncate">{ts.project}</td>
                  <td className="px-2 py-3 truncate" style={{ color: 'var(--hs-muted)' }}>{ts.task}</td>
                  <td className="px-2 py-3 text-right font-mono-num font-bold">{ts.hours}h</td>
                  <td className="px-4 py-3 text-center"><Badge tone={ts.status === 'approved' ? 'jade' : 'indigo'}>{formatLabel(ts.status)}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {dayModal && (
        <div className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setDayModal(null)}>
          <div className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }} onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b font-extrabold text-sm flex justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              <span>Log Hours · {dayModal}</span>
              <button type="button" onClick={() => setDayModal(null)}>✕</button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <select value={modalCode} onChange={(e) => setModalCode(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                {myProjects.map((p) => <option key={p.id} value={p.code}>{p.code} — {p.name}</option>)}
              </select>
              <input value={modalTask} onChange={(e) => setModalTask(e.target.value)} placeholder="Task description" className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
              <input type="number" step="0.5" min="0.5" max="24" value={modalHours} onChange={(e) => setModalHours(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-mono-num" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setDayModal(null)}>Cancel</Button>
                <Button size="sm" variant="jade" loading={quickAddMut.isPending} onClick={() => quickAddMut.mutate()}>Save Entry</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
