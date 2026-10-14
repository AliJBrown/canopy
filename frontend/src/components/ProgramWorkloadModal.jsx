import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { X, Users, AlertTriangle, ChevronDown, ChevronRight, ExternalLink } from 'lucide-react';
import { getChecklistItems } from '../api/checklistItems';
import { Avatar } from './Badge';

const THRESHOLD_OPTIONS = [3, 5, 8];

export default function ProgramWorkloadModal({ programId, programName, clientName, stages, onClose }) {
  const [threshold, setThreshold] = useState(5);
  const [includeDone, setIncludeDone] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['checklist-items', programId, 'all'],
    queryFn: () => getChecklistItems(programId),
  });

  const stageById = useMemo(() => {
    const m = {};
    (stages || []).forEach(s => { m[s.id] = s; });
    return m;
  }, [stages]);

  const tickets = useMemo(() => (
    items.filter(i => i.item_type === 'ticket' && i.ticket_id_full)
      .filter(i => includeDone || i.ticket_status !== 'done')
  ), [items, includeDone]);

  const assignees = useMemo(() => {
    const map = new Map();
    tickets.forEach(t => {
      const key = t.assignee_id || 'unassigned';
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          name: t.assignee_id ? t.assignee_name : 'Unassigned',
          color: t.assignee_color,
          avatar_url: t.assignee_avatar_url,
          tickets: [],
        });
      }
      map.get(key).tickets.push(t);
    });

    return Array.from(map.values()).map(a => {
      const totalPoints = a.tickets.reduce((s, t) => s + (t.ticket_story_points || 0), 0);
      const highEffort = a.tickets.filter(t => (t.ticket_story_points || 0) >= threshold);
      const stageCounts = new Map();
      a.tickets.forEach(t => stageCounts.set(t.stage_id, (stageCounts.get(t.stage_id) || 0) + 1));
      return {
        ...a,
        totalPoints,
        highEffortCount: highEffort.length,
        highEffortTickets: highEffort,
        stageBreakdown: Array.from(stageCounts.entries()).map(([stageId, count]) => ({
          stageId, count, stage: stageById[stageId],
        })),
      };
    }).sort((a, b) => b.highEffortCount - a.highEffortCount || b.totalPoints - a.totalPoints);
  }, [tickets, threshold, stageById]);

  const maxPoints = Math.max(...assignees.map(a => a.totalPoints), 1);
  const overloaded = assignees.filter(a => a.id !== 'unassigned' && a.highEffortCount >= 2);

  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 flex-shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Users size={16} className="text-indigo-500 flex-shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-800 truncate">Workload — {programName}</h2>
              {clientName && <p className="text-xs text-slate-500 truncate">{clientName}</p>}
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 rounded p-1 hover:bg-slate-100 flex-shrink-0">
            <X size={16} />
          </button>
        </div>

        <div className="flex-shrink-0 px-6 py-3 border-b border-slate-100 flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Flag effort &ge;</span>
            <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
              {THRESHOLD_OPTIONS.map(t => (
                <button key={t} onClick={() => setThreshold(t)}
                  className={`px-2 py-1 rounded-md text-xs font-medium transition-colors ${
                    threshold === t ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                  }`}>{t}pt</button>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer">
            <input type="checkbox" checked={includeDone} onChange={e => setIncludeDone(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-400" />
            Include completed tickets
          </label>
        </div>

        {overloaded.length > 0 && (
          <div className="flex-shrink-0 mx-6 mt-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2">
            <AlertTriangle size={14} className="text-amber-500 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-700">
              {overloaded.map(a => a.name).join(', ')} {overloaded.length === 1 ? 'is' : 'are'} carrying 2+ high-effort tickets
              (&ge;{threshold}pt) across this program's stages at once.
            </p>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {isLoading ? (
            <div className="text-center text-slate-400 text-sm py-8">Loading...</div>
          ) : assignees.length === 0 ? (
            <div className="text-center text-slate-400 text-sm py-8">No tickets linked to this program yet.</div>
          ) : (
            <div className="space-y-2">
              {assignees.map(a => {
                const expanded = expandedId === a.id;
                const pct = (a.totalPoints / maxPoints) * 100;
                return (
                  <div key={a.id} className={`border rounded-xl overflow-hidden ${
                    a.highEffortCount >= 2 ? 'border-amber-200' : 'border-slate-100'
                  }`}>
                    <button onClick={() => setExpandedId(expanded ? null : a.id)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50 transition-colors text-left">
                      {expanded ? <ChevronDown size={14} className="text-slate-400 flex-shrink-0" /> : <ChevronRight size={14} className="text-slate-400 flex-shrink-0" />}
                      {a.id === 'unassigned' ? (
                        <span className="w-6 h-6 rounded-full bg-slate-200 flex-shrink-0" />
                      ) : (
                        <Avatar user={a} size="sm" />
                      )}
                      <span className="text-sm font-medium text-slate-800 flex-shrink-0">{a.name}</span>

                      <div className="flex items-center gap-1 flex-wrap min-w-0">
                        {a.stageBreakdown.map(sb => (
                          <span key={sb.stageId} className="inline-flex items-center gap-1 text-[10px] bg-slate-100 text-slate-500 rounded-full px-2 py-0.5 flex-shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: sb.stage?.color || '#94a3b8' }} />
                            {sb.stage?.name || 'Unknown'} &times;{sb.count}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-3 ml-auto flex-shrink-0">
                        {a.highEffortCount > 0 && (
                          <span className={`inline-flex items-center justify-center text-xs font-semibold px-2 py-0.5 rounded-full ${
                            a.highEffortCount >= 2 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {a.highEffortCount} high-effort
                          </span>
                        )}
                        <div className="flex items-center gap-1.5 w-28">
                          <div className="flex-1 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div className="h-full bg-indigo-400 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs font-medium text-slate-600 w-10 text-right">{a.totalPoints}pt</span>
                        </div>
                      </div>
                    </button>

                    {expanded && (
                      <div className="border-t border-slate-100 divide-y divide-slate-50">
                        {a.tickets
                          .slice()
                          .sort((x, y) => (y.ticket_story_points || 0) - (x.ticket_story_points || 0))
                          .map(t => (
                            <div key={t.id} className="flex items-center gap-2.5 px-3 py-2 pl-9 group">
                              <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: stageById[t.stage_id]?.color || '#94a3b8' }} />
                              <Link
                                to={`/p/${t.ticket_project_key}/board?ticket=${t.ticket_id_full}`}
                                className="flex-1 text-sm min-w-0 flex items-center gap-1.5 text-slate-700 hover:text-indigo-600 truncate">
                                <span className="text-[10px] font-mono text-slate-400 flex-shrink-0">
                                  {t.ticket_project_key}-{t.ticket_number}
                                </span>
                                <span className="truncate">{t.ticket_title}</span>
                                <ExternalLink size={10} className="flex-shrink-0 opacity-0 group-hover:opacity-100" />
                              </Link>
                              <span className="text-[10px] text-slate-400 flex-shrink-0">{stageById[t.stage_id]?.name}</span>
                              {(t.ticket_story_points || 0) >= threshold && (
                                <span className="text-xs font-semibold text-amber-700 bg-amber-50 rounded-full px-1.5 py-0.5 flex-shrink-0">
                                  {t.ticket_story_points}pt
                                </span>
                              )}
                              {!(t.ticket_story_points >= threshold) && t.ticket_story_points != null && (
                                <span className="text-xs text-slate-400 flex-shrink-0">{t.ticket_story_points}pt</span>
                              )}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
