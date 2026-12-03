import React, { useState } from 'react';
import { Edit3, Save, X, Plus, Trash2, Mail, User } from 'lucide-react';
import { ClubInfo, LeadershipEntry, UserProfile } from '../../types/portal';
import { SafeImage } from '../common/SafeImage';
import { FileUploader } from '../common/FileUploader';
import { saveClubInfo } from '../../services/portalService';

export function ClubAboutSection({
  club,
  canEdit,
  actor,
  onUpdated,
}: {
  club: ClubInfo;
  canEdit: boolean;
  actor: UserProfile | null;
  onUpdated: (updated: ClubInfo) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ClubInfo>(club);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [newObjective, setNewObjective] = useState('');

  const [leaderName, setLeaderName] = useState('');
  const [leaderRole, setLeaderRole] = useState('');
  const [leaderYear, setLeaderYear] = useState('III Year');
  const [leaderDept, setLeaderDept] = useState('CSE');
  const [leaderTarget, setLeaderTarget] = useState<'leadership' | 'bearers'>('leadership');

  const handleOpenEdit = () => {
    setDraft(JSON.parse(JSON.stringify(club)));
    setEditing(true);
    setError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    setSaving(true);
    setError('');
    try {
      await saveClubInfo(club.id, draft, actor);
      onUpdated(draft);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save club information.');
    } finally {
      setSaving(false);
    }
  };

  const addObjective = () => {
    if (!newObjective.trim()) return;
    setDraft({
      ...draft,
      objectives: [...(draft.objectives || []), newObjective.trim()],
    });
    setNewObjective('');
  };

  const addLeader = () => {
    if (!leaderName.trim() || !leaderRole.trim()) return;
    const entry: LeadershipEntry = {
      name: leaderName.trim(),
      designation: leaderRole.trim(),
      academicYear: leaderYear,
      department: leaderDept,
    };
    if (leaderTarget === 'leadership') {
      setDraft({ ...draft, clubLeadership: [...(draft.clubLeadership || []), entry] });
    } else {
      setDraft({ ...draft, officeBearers: [...(draft.officeBearers || []), entry] });
    }
    setLeaderName('');
    setLeaderRole('');
  };

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">About {club.name}</h2>
          <p className="text-sm text-slate-600 mt-1">
            Institutional mandate, governance, faculty supervision, and student leadership.
          </p>
        </div>
        {canEdit && !editing && (
          <button
            type="button"
            onClick={handleOpenEdit}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Edit Club Information
          </button>
        )}
      </div>

      {editing ? (
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h3 className="text-base font-semibold text-slate-900">
              Update Club Profile &amp; Governance
            </h3>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-lg">
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tagline
              </label>
              <input
                type="text"
                value={draft.tagline}
                onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Official Contact Email
              </label>
              <input
                type="email"
                value={draft.contactEmail || ''}
                onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Club Introduction &amp; Welcome Message
            </label>
            <textarea
              rows={3}
              value={draft.welcomeMessage}
              onChange={(e) => setDraft({ ...draft, welcomeMessage: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Club Description
            </label>
            <textarea
              rows={3}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mission</label>
              <textarea
                rows={3}
                value={draft.mission}
                onChange={(e) => setDraft({ ...draft, mission: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vision</label>
              <textarea
                rows={3}
                value={draft.vision}
                onChange={(e) => setDraft({ ...draft, vision: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">Objectives</label>
            <div className="space-y-2">
              {(draft.objectives || []).map((obj, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={obj}
                    onChange={(e) => {
                      const next = [...draft.objectives];
                      next[idx] = e.target.value;
                      setDraft({ ...draft, objectives: next });
                    }}
                    className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        objectives: draft.objectives.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newObjective}
                onChange={(e) => setNewObjective(e.target.value)}
                placeholder="Add new objective..."
                className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={addObjective}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-800 rounded-lg hover:bg-slate-200"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-4">
            <h4 className="text-sm font-semibold text-slate-900">Faculty Coordinator</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                type="text"
                placeholder="Faculty Coordinator Name"
                value={draft.facultyCoordinator?.name || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    facultyCoordinator: { ...draft.facultyCoordinator, name: e.target.value },
                  })
                }
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Designation"
                value={draft.facultyCoordinator?.designation || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    facultyCoordinator: {
                      ...draft.facultyCoordinator,
                      designation: e.target.value,
                    },
                  })
                }
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="email"
                placeholder="Faculty Email"
                value={draft.facultyCoordinator?.email || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    facultyCoordinator: { ...draft.facultyCoordinator, email: e.target.value },
                  })
                }
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <FileUploader
                bucket="profiles"
                label="Faculty Coordinator Photograph"
                currentUrl={draft.facultyCoordinator?.photoUrl}
                onUploaded={(res) =>
                  setDraft({
                    ...draft,
                    facultyCoordinator: { ...draft.facultyCoordinator, photoUrl: res.url },
                  })
                }
                onClear={() =>
                  setDraft({
                    ...draft,
                    facultyCoordinator: { ...draft.facultyCoordinator, photoUrl: '' },
                  })
                }
              />
            </div>
            <textarea
              rows={2}
              placeholder="Faculty Coordinator Bio / Message"
              value={draft.facultyCoordinator?.bio || ''}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  facultyCoordinator: { ...draft.facultyCoordinator, bio: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-4">
            <h4 className="text-sm font-semibold text-slate-900">
              Club Leadership &amp; Office Bearers
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              <select
                value={leaderTarget}
                onChange={(e) => setLeaderTarget(e.target.value as 'leadership' | 'bearers')}
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
              >
                <option value="leadership">Club Leadership</option>
                <option value="bearers">Office Bearers</option>
              </select>
              <input
                type="text"
                placeholder="Member Name"
                value={leaderName}
                onChange={(e) => setLeaderName(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Designation (e.g. President)"
                value={leaderRole}
                onChange={(e) => setLeaderRole(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Year (e.g. IV Year)"
                value={leaderYear}
                onChange={(e) => setLeaderYear(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={addLeader}
                className="px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Add Entry
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="font-semibold text-slate-700 mb-2">Club Leadership</p>
                {(draft.clubLeadership || []).map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between py-1.5 border-b border-slate-100"
                  >
                    <span>
                      {item.name} · {item.designation} ({item.academicYear})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          clubLeadership: draft.clubLeadership.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <div>
                <p className="font-semibold text-slate-700 mb-2">Office Bearers</p>
                {(draft.officeBearers || []).map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between py-1.5 border-b border-slate-100"
                  >
                    <span>
                      {item.name} · {item.designation} ({item.academicYear})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          officeBearers: draft.officeBearers.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-8">
          {/* G. Club Introduction */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
            <p className="text-xs font-semibold text-slate-500">01. Club Introduction</p>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
              {club.description}
            </p>
            <p className="text-sm text-slate-600 leading-relaxed pt-2">{club.welcomeMessage}</p>
          </div>

          {/* A. Mission & B. Vision */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
              <p className="text-xs font-semibold text-slate-500">02. Mission</p>
              <h3 className="text-lg font-semibold text-slate-900">Club Mission</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{club.mission}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
              <p className="text-xs font-semibold text-slate-500">03. Vision</p>
              <h3 className="text-lg font-semibold text-slate-900">Club Vision</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{club.vision}</p>
            </div>
          </div>

          {/* C. Objectives */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold text-slate-500">04. Objectives</p>
              <h3 className="text-lg font-semibold text-slate-900 mt-1">Core Objectives</h3>
            </div>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(club.objectives || []).map((obj, idx) => (
                <li
                  key={idx}
                  className="text-sm text-slate-700 p-3 rounded-lg bg-slate-50 border border-slate-100"
                >
                  <span className="font-mono text-xs text-slate-400 mr-2">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  {obj}
                </li>
              ))}
            </ul>
          </div>

          {/* D. Faculty Coordinator */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <p className="text-xs font-semibold text-slate-500">05. Faculty Coordinator</p>
            <div className="flex flex-col sm:flex-row items-start gap-5">
              {club.facultyCoordinator?.photoUrl ? (
                <SafeImage
                  src={club.facultyCoordinator.photoUrl}
                  alt={club.facultyCoordinator.name}
                  className="w-20 h-20 rounded-xl object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-20 h-20 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                  <User className="w-8 h-8 text-slate-400" />
                </div>
              )}
              <div className="space-y-1.5">
                <h3 className="text-lg font-semibold text-slate-900">
                  {club.facultyCoordinator?.name || 'To be updated by Faculty Coordinator'}
                </h3>
                <p className="text-xs font-medium text-slate-600">
                  {club.facultyCoordinator?.designation} · {club.facultyCoordinator?.department}
                </p>
                {club.facultyCoordinator?.email && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                    <Mail className="w-3.5 h-3.5" />
                    {club.facultyCoordinator.email}
                  </p>
                )}
                <p className="text-sm text-slate-600 leading-relaxed pt-1">
                  {club.facultyCoordinator?.bio}
                </p>
              </div>
            </div>
          </div>

          {/* E. Club Leadership & F. Office Bearers */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-500">06. Club Leadership</p>
                <h3 className="text-base font-semibold text-slate-900 mt-1">Student Leads</h3>
              </div>
              {!club.clubLeadership || club.clubLeadership.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No leadership appointments added yet. Authorized coordinators can add them via
                  Edit Club Information.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {club.clubLeadership.map((m, i) => (
                    <div key={i} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{m.name}</p>
                        <p className="text-xs text-slate-500">
                          {m.designation} · {m.department}
                        </p>
                      </div>
                      <span className="text-xs text-slate-500 font-mono">{m.academicYear}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-500">07. Office Bearers</p>
                <h3 className="text-base font-semibold text-slate-900 mt-1">Executive Team</h3>
              </div>
              {!club.officeBearers || club.officeBearers.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No office bearers listed yet. Authorized coordinators can update this roster.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {club.officeBearers.map((m, i) => (
                    <div key={i} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{m.name}</p>
                        <p className="text-xs text-slate-500">
                          {m.designation} · {m.department}
                        </p>
                      </div>
                      <span className="text-xs text-slate-500 font-mono">{m.academicYear}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
