import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Award, Briefcase, CheckCircle2, Code2, ExternalLink, FileText, Globe,
  GraduationCap, Mail, MapPin, Phone, ShieldCheck, X,
} from 'lucide-react';
import { api, Badge, formatLabel, formatSalary } from '@hiresphere/shared-ui';

export const CandidateDetailDrawer: React.FC<{
  candidateId: string | null;
  onClose: () => void;
}> = ({ candidateId, onClose }) => {
  const q = useQuery({
    queryKey: ['ats-cand-detail', candidateId],
    queryFn: () => api.get(`/ats/candidates/${candidateId}`),
    enabled: !!candidateId,
  });

  if (!candidateId) return null;
  const c = q.data?.data;

  return (
    <div
      className="fixed inset-0 z-[95] flex justify-end bg-black/45 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl h-full border-l shadow-2xl flex flex-col overflow-hidden"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Cover Header */}
        <div
          className="h-28 w-full relative shrink-0"
          style={
            c?.cover_url
              ? undefined
              : { background: 'linear-gradient(125deg, #2563EB 0%, #4F46E5 55%, #0F172A 100%)' }
          }
        >
          {c?.cover_url && (
            <>
              <img src={c.cover_url} alt={c.full_name} className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/25 to-transparent" />
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/45 text-white flex items-center justify-center hover:bg-black/65 transition"
            title="Close profile"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 pb-8 space-y-5 text-xs">
          {q.isLoading ? (
            <div className="py-16 text-center" style={{ color: 'var(--hs-muted)' }}>Loading full candidate profile...</div>
          ) : q.isError || !c ? (
            <div className="py-16 text-center space-y-2" style={{ color: 'var(--hs-rose)' }}>
              <div className="font-bold">Could not load candidate details</div>
              <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                {(q.error as any)?.message || 'This profile may be private or unavailable.'}
              </div>
            </div>
          ) : (
            <>
              {/* Identity Block */}
              <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-3 -mt-10">
                <div className="flex items-end gap-3.5 min-w-0">
                  <div
                    className="w-20 h-20 rounded-2xl border-4 shadow-md overflow-hidden flex items-center justify-center text-xl font-extrabold text-white shrink-0 relative z-10"
                    style={{
                      borderColor: 'var(--hs-surface-solid)',
                      background: 'linear-gradient(135deg, var(--hs-saffron), var(--hs-orchid))',
                    }}
                  >
                    {c.avatar_url ? (
                      <img src={c.avatar_url} alt={c.full_name} className="w-full h-full object-cover" />
                    ) : (
                      (c.full_name || 'C').slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="pb-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-xl font-extrabold truncate">{c.full_name}</h2>
                      {c.is_verified && <Badge tone="jade"><ShieldCheck className="w-3 h-3" /> Verified</Badge>}
                    </div>
                    <p className="text-xs font-semibold truncate" style={{ color: 'var(--hs-muted)' }}>
                      {c.headline || c.current_designation || 'Candidate'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pb-1">
                  <div className="text-right px-3 py-1.5 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <div className="text-[9.5px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Resume Score</div>
                    <div className="font-mono-num text-sm font-extrabold" style={{ color: 'var(--hs-jade)' }}>{c.resume_score}/100</div>
                  </div>
                  <div className="text-right px-3 py-1.5 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <div className="text-[9.5px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Profile</div>
                    <div className="font-mono-num text-sm font-extrabold">{c.completion_percentage}%</div>
                  </div>
                </div>
              </div>

              {/* Meta & Contact Strip */}
              <div
                className="grid sm:grid-cols-2 gap-2.5 p-3.5 rounded-2xl border"
                style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
              >
                <div className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 opacity-60 shrink-0" /> <span>{c.city || '—'}{c.country ? `, ${c.country}` : ''}</span></div>
                <div className="flex items-center gap-2"><Briefcase className="w-3.5 h-3.5 opacity-60 shrink-0" /> <span><strong>{c.total_experience_years} yrs</strong> exp · Notice: <strong>{c.notice_period_days}d</strong></span></div>
                {c.email && <div className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 opacity-60 shrink-0" /> <span className="font-mono-num truncate">{c.email}</span></div>}
                {c.mobile && <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 opacity-60 shrink-0" /> <span className="font-mono-num">{c.mobile}</span></div>}
                {c.current_employer && (
                  <div className="sm:col-span-2 flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--hs-jade)' }} />
                    <span>Currently at <strong>{c.current_employer}</strong>{c.current_designation ? ` as ${c.current_designation}` : ''}</span>
                  </div>
                )}
              </div>

              {/* Links */}
              {(c.portfolio_url || c.github_url || c.linkedin_url || c.website_url) && (
                <div className="flex flex-wrap gap-2">
                  {[
                    ['LinkedIn', c.linkedin_url],
                    ['GitHub', c.github_url],
                    ['Portfolio', c.portfolio_url],
                    ['Website', c.website_url],
                  ].filter(([, url]) => !!url).map(([lbl, url]) => (
                    <a
                      key={lbl}
                      href={String(url)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-bold hover:opacity-80"
                      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }}
                    >
                      <Globe className="w-3 h-3" /> {lbl} <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  ))}
                </div>
              )}

              {/* Summary */}
              {c.summary && (
                <section className="space-y-1.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Career Summary</h3>
                  <p className="leading-relaxed text-[12.5px] whitespace-pre-line">{c.summary}</p>
                </section>
              )}

              {/* Skills */}
              <section className="space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                  Skills ({(c.skills || []).length})
                </h3>
                {(c.skills || []).length === 0 ? (
                  <p style={{ color: 'var(--hs-muted)' }}>No skills listed.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {c.skills.map((s: any) => (
                      <span
                        key={s.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold"
                        style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                      >
                        <span>{s.name}</span>
                        {s.proficiency && (
                          <span className="text-[9.5px] uppercase font-bold opacity-60">{s.proficiency}</span>
                        )}
                        {s.years ? <span className="font-mono-num text-[10px]" style={{ color: 'var(--hs-jade)' }}>{s.years}y</span> : null}
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {/* Experience Timeline */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--hs-muted)' }}>
                  <Briefcase className="w-3.5 h-3.5" /> Work Experience ({(c.experiences || []).length})
                </h3>
                {(c.experiences || []).length === 0 ? (
                  <p style={{ color: 'var(--hs-muted)' }}>No work history added yet.</p>
                ) : (
                  <div className="space-y-2.5 border-l-2 pl-4" style={{ borderColor: 'var(--hs-border)' }}>
                    {c.experiences.map((e: any) => (
                      <div key={e.id} className="p-3 rounded-xl border space-y-1 relative" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
                        <span className="w-2.5 h-2.5 rounded-full absolute -left-[22px] top-4" style={{ backgroundColor: e.is_current ? 'var(--hs-jade)' : 'var(--hs-border)' }} />
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div>
                            <div className="font-extrabold text-sm">{e.designation}</div>
                            <div className="text-[11.5px] font-semibold" style={{ color: 'var(--hs-saffron)' }}>
                              {e.company_name}{e.location ? ` · ${e.location}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {e.is_current && <Badge tone="jade">Current</Badge>}
                            <span className="font-mono-num text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>
                              {e.start_date || '—'} → {e.is_current ? 'Present' : (e.end_date || '—')}
                            </span>
                          </div>
                        </div>
                        {e.description && <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--hs-muted)' }}>{e.description}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Education */}
              {(c.education || []).length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--hs-muted)' }}>
                    <GraduationCap className="w-3.5 h-3.5" /> Education
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {c.education.map((ed: any) => (
                      <div key={ed.id} className="p-3 rounded-xl border space-y-0.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                        <div className="font-bold">{ed.qualification}{ed.field_of_study ? ` · ${ed.field_of_study}` : ''}</div>
                        <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{ed.college || ed.university}</div>
                        <div className="text-[10.5px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>
                          {ed.passing_year || ''}{ed.grade ? ` · Grade: ${ed.grade}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Projects */}
              {(c.projects || []).length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--hs-muted)' }}>
                    <Code2 className="w-3.5 h-3.5" /> Projects
                  </h3>
                  <div className="space-y-2">
                    {c.projects.map((p: any) => (
                      <div key={p.id} className="p-3 rounded-xl border space-y-1" style={{ borderColor: 'var(--hs-border)' }}>
                        <div className="flex items-center justify-between gap-2">
                          <strong>{p.title}</strong>
                          {p.project_url && (
                            <a href={p.project_url} target="_blank" rel="noreferrer" className="text-[11px] font-bold hover:underline inline-flex items-center gap-1" style={{ color: 'var(--hs-saffron)' }}>
                              Link <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                        {p.description && <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{p.description}</p>}
                        {(p.tech_stack || []).length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">{p.tech_stack.map((t: string) => <Badge key={t} tone="indigo">{t}</Badge>)}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Certifications */}
              {(c.certifications || []).length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--hs-muted)' }}>
                    <Award className="w-3.5 h-3.5" /> Certifications
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {c.certifications.map((cert: any) => (
                      <div key={cert.id} className="p-2.5 rounded-xl border text-[11px]" style={{ borderColor: 'var(--hs-border)' }}>
                        <div className="font-bold">{cert.name}</div>
                        <div style={{ color: 'var(--hs-muted)' }}>{cert.issuer}{cert.issue_year ? ` · ${cert.issue_year}` : ''}</div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Preferences */}
              {c.preferences && (
                <section className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Job Preferences</h3>
                  <div className="p-3.5 rounded-xl border grid sm:grid-cols-2 gap-2 text-[11.5px]" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <div>Role: <strong>{c.preferences.desired_designation || '—'}</strong></div>
                    <div>Expected CTC: <strong className="font-mono-num">{c.preferences.expected_salary_min ? formatSalary(c.preferences.expected_salary_min, c.preferences.expected_salary_max, c.preferences.currency) : '—'}</strong></div>
                    <div>Work Modes: <strong>{(c.preferences.work_modes || []).map(formatLabel).join(', ') || '—'}</strong></div>
                    <div>Relocate: <strong>{c.preferences.open_to_relocate ? 'Yes' : 'No'}</strong></div>
                  </div>
                </section>
              )}

              {/* Resumes & Cover Letters */}
              {(c.resumes || []).length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--hs-muted)' }}>
                    <FileText className="w-3.5 h-3.5" /> Resumes &amp; Documents ({c.resumes.length})
                  </h3>
                  <div className="space-y-1.5">
                    {c.resumes.map((r: any) => (
                      <div key={r.id} className="p-2.5 rounded-xl border flex items-center justify-between gap-2" style={{ borderColor: 'var(--hs-border)' }}>
                        <div className="min-w-0">
                          <div className="font-bold truncate flex items-center gap-1.5">
                            <span>{r.title}</span>
                            {r.is_primary && <Badge tone="jade">Primary</Badge>}
                            <Badge tone="neutral">{r.doc_type === 'cover_letter' ? 'Cover Letter' : 'Resume'}</Badge>
                          </div>
                          {r.filename && <div className="text-[10.5px] font-mono-num truncate" style={{ color: 'var(--hs-muted)' }}>{r.filename}</div>}
                        </div>
                        {r.ats_score ? <Badge tone="indigo">ATS {r.ats_score}</Badge> : null}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
