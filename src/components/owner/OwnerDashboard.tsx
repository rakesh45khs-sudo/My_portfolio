import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  Check,
  Eye,
  FileText,
  FolderGit2,
  GraduationCap,
  Inbox,
  KeyRound,
  LogOut,
  Mail,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  User,
  Wrench,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { THEME_PRESETS, useTheme } from '../../context/ThemeContext';
import type {
  CertificateItem,
  ContactMessage,
  EducationItem,
  OwnerPortfolioResponse,
  PortfolioData,
  ProjectItem,
  SkillCategory,
  SkillItem,
} from '../../types/portfolio';
import { SKILL_ICON_OPTIONS } from '../../utils/icons';
import { formatDisplayDate, isSafeLink } from '../../utils/url';
import { PublicPortfolio } from '../PublicPortfolio';

interface OwnerDashboardProps {
  token: string;
  ownerEmail: string;
  envManaged: boolean;
  onLogout: () => void;
  onExitToPublic: () => void;
  onPublishedUpdate: (published: PortfolioData) => void;
}

type DashboardTab =
  | 'hero'
  | 'about'
  | 'skills'
  | 'projects'
  | 'education'
  | 'certificates'
  | 'resume'
  | 'theme'
  | 'inbox';

export const OwnerDashboard: React.FC<OwnerDashboardProps> = ({
  token,
  ownerEmail,
  envManaged,
  onLogout,
  onExitToPublic,
  onPublishedUpdate,
}) => {
  const { applyBrandTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<DashboardTab>('hero');
  const [draft, setDraft] = useState<PortfolioData | null>(null);
  const [hasUnpublished, setHasUnpublished] = useState(false);
  const [publishedAt, setPublishedAt] = useState('');
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Local inputs for adding interests, skills, password change
  const [newInterest, setNewInterest] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const authHeaders = useCallback(
    () => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    [token],
  );

  const loadOwnerData = useCallback(async () => {
    setLoading(true);
    try {
      const [portRes, msgRes] = await Promise.all([
        fetch('/api/owner/portfolio', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/owner/messages', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (portRes.status === 401) {
        onLogout();
        return;
      }
      const portData = (await portRes.json()) as OwnerPortfolioResponse;
      setDraft(portData.draft);
      setHasUnpublished(portData.hasUnpublishedChanges);
      setPublishedAt(portData.publishedAt);

      if (msgRes.ok) {
        const msgData = (await msgRes.json()) as ContactMessage[];
        setMessages(msgData);
      }
    } catch {
      showToast('error', 'Failed to load owner portfolio state.');
    } finally {
      setLoading(false);
    }
  }, [token, onLogout]);

  useEffect(() => {
    loadOwnerData();
  }, [loadOwnerData]);

  useEffect(() => {
    if (draft) {
      applyBrandTheme(draft.theme);
    }
  }, [draft, applyBrandTheme]);

  const saveDraft = async (nextDraft: PortfolioData, silent = false) => {
    setDraft(nextDraft);
    setSaving(true);
    try {
      const res = await fetch('/api/owner/draft', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(nextDraft),
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = (await res.json()) as OwnerPortfolioResponse;
      if (res.ok) {
        setDraft(data.draft);
        setHasUnpublished(data.hasUnpublishedChanges);
        if (!silent) showToast('success', 'Draft saved.');
      } else {
        showToast('error', 'Could not save draft.');
      }
    } catch {
      showToast('error', 'Network error while saving draft.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!draft) return;
    setPublishing(true);
    try {
      const res = await fetch('/api/owner/publish', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(draft),
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = (await res.json()) as OwnerPortfolioResponse;
      if (res.ok) {
        setDraft(data.draft);
        setHasUnpublished(false);
        setPublishedAt(data.publishedAt);
        onPublishedUpdate(data.published);
        showToast('success', 'Changes saved and published live!');
      } else {
        showToast('error', 'Failed to publish changes.');
      }
    } catch {
      showToast('error', 'Network error while publishing.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDiscardDraft = async () => {
    try {
      const res = await fetch('/api/owner/discard-draft', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as OwnerPortfolioResponse;
        setDraft(data.draft);
        setHasUnpublished(false);
        showToast('success', 'Reverted draft to currently published version.');
      }
    } catch {
      showToast('error', 'Could not discard draft.');
    }
  };

  const uploadFile = async (
    file: File,
    kind: 'avatar' | 'project' | 'certificate' | 'resume',
  ): Promise<{ url: string; filename: string; fileType: 'image' | 'pdf' } | null> => {
    setUploadingKey(kind);
    try {
      const fd = new FormData();
      fd.append('kind', kind);
      fd.append('file', file);
      const res = await fetch('/api/owner/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = (await res.json()) as {
        url?: string;
        filename?: string;
        fileType?: 'image' | 'pdf';
        error?: string;
      };
      if (!res.ok || !data.url) {
        showToast('error', data.error || 'Upload failed.');
        return null;
      }
      return {
        url: data.url,
        filename: data.filename || file.name,
        fileType: data.fileType || 'image',
      };
    } catch {
      showToast('error', 'Upload failed due to network error.');
      return null;
    } finally {
      setUploadingKey(null);
    }
  };

  if (loading || !draft) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300">
        Loading Owner Dashboard...
      </div>
    );
  }

  if (previewOpen) {
    return (
      <div className="min-h-screen bg-white dark:bg-zinc-950">
        <div className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-3 border-b border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950 px-4 py-2.5">
          <div className="flex items-center gap-3 text-xs font-semibold text-amber-950 dark:text-amber-100">
            <Eye className="h-4 w-4" />
            Live Draft Preview — Inspecting unpublished changes
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-900 dark:text-white cursor-pointer"
            >
              Back to Editor
            </button>
            <button
              type="button"
              onClick={async () => {
                await handlePublish();
                setPreviewOpen(false);
              }}
              className="min-h-[36px] px-4 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Publish Now
            </button>
          </div>
        </div>
        <PublicPortfolio portfolio={draft} />
      </div>
    );
  }

  const unreadCount = messages.filter((m) => !m.isRead).length;

  const tabs: Array<{ id: DashboardTab; label: string; icon: React.ReactNode }> = [
    { id: 'hero', label: 'Hero & Contact', icon: <User className="h-4 w-4" /> },
    { id: 'about', label: 'About & Goals', icon: <Sparkles className="h-4 w-4" /> },
    { id: 'skills', label: 'Skills', icon: <Wrench className="h-4 w-4" /> },
    { id: 'projects', label: 'Projects', icon: <FolderGit2 className="h-4 w-4" /> },
    { id: 'education', label: 'Education', icon: <GraduationCap className="h-4 w-4" /> },
    { id: 'certificates', label: 'Certificates', icon: <Award className="h-4 w-4" /> },
    { id: 'resume', label: 'Resume PDF', icon: <FileText className="h-4 w-4" /> },
    { id: 'theme', label: 'Theme & Sections', icon: <Palette className="h-4 w-4" /> },
    {
      id: 'inbox',
      label: `Inbox${unreadCount > 0 ? ` (${unreadCount})` : ''}`,
      icon: <Inbox className="h-4 w-4" />,
    },
  ];

  // Mutator helpers
  const updateProfile = (patch: Partial<PortfolioData['profile']>) => {
    setDraft({ ...draft, profile: { ...draft.profile, ...patch } });
  };

  const moveProject = (index: number, dir: -1 | 1) => {
    const next = [...draft.projects].sort((a, b) => a.order - b.order);
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= next.length) return;
    const temp = next[index];
    next[index] = next[targetIdx];
    next[targetIdx] = temp;
    const reordered = next.map((p, i) => ({ ...p, order: i }));
    saveDraft({ ...draft, projects: reordered });
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/owner/change-password', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast('error', data.error || 'Could not update password.');
      } else {
        setCurrentPassword('');
        setNewPassword('');
        showToast('success', 'Owner password updated successfully.');
      }
    } catch {
      showToast('error', 'Failed to update password.');
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* Sticky Top Control Bar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExitToPublic}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4" />
              Public Site
            </button>
            <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">|</span>
            <div className="truncate">
              <span className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                Owner Studio
              </span>
              <span className="hidden sm:inline ml-2 text-xs text-zinc-500 dark:text-zinc-400">
                {ownerEmail}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasUnpublished && (
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="hidden md:inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Discard
              </button>
            )}

            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-900 dark:text-white hover:border-rose-300 cursor-pointer whitespace-nowrap"
            >
              <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Preview Draft
            </button>

            <button
              type="button"
              onClick={() => saveDraft(draft)}
              disabled={saving}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Draft'}
            </button>

            <button
              type="button"
              onClick={handlePublish}
              disabled={publishing}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold text-white shadow-xs hover:opacity-90 cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <Check className="h-3.5 w-3.5" />
              {publishing ? 'Publishing...' : 'Save & Publish'}
            </button>

            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out"
              className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-rose-600 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700">
          <span className={toast.type === 'success' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
            {toast.text}
          </span>
        </div>
      )}

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        {/* Status summary strip */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-5 py-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-zinc-600 dark:text-zinc-400">
            <span className="font-semibold text-zinc-900 dark:text-white">
              {hasUnpublished ? 'Unpublished draft changes pending' : 'All changes published live'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Last published: {formatDisplayDate(publishedAt)}</span>
          </div>
          <span className="text-zinc-500 dark:text-zinc-400">
            Edits stay in draft until you click Save & Publish
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Sidebar Navigation */}
          <aside className="lg:col-span-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 space-y-1">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer text-left ${
                    active
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-semibold'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  {tab.icon}
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </aside>

          {/* Main Editor Surface */}
          <div className="lg:col-span-9 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 space-y-6">
            {/* TAB: HERO & CONTACT */}
            {activeTab === 'hero' && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                    Hero, Profile Photo & Contact Info
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Update your name, hero copy, profile portrait, contact channels, and social URLs.
                  </p>
                </div>

                {/* Profile Photo Upload */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-5 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950">
                  <img
                    src={draft.profile.profilePhotoUrl}
                    alt={draft.profile.name}
                    referrerPolicy="no-referrer"
                    className="h-20 w-20 rounded-2xl object-cover border border-zinc-200 dark:border-zinc-800"
                  />
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">Profile Photo</p>
                    <label className="inline-flex items-center gap-2 min-h-[38px] px-4 py-1.5 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingKey === 'avatar' ? 'Uploading...' : 'Upload New Photo'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const uploaded = await uploadFile(f, 'avatar');
                          if (uploaded) {
                            const updated = {
                              ...draft,
                              profile: { ...draft.profile, profilePhotoUrl: uploaded.url },
                            };
                            await saveDraft(updated);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Full Name</label>
                    <input
                      type="text"
                      value={draft.profile.name}
                      onChange={(e) => updateProfile({ name: e.target.value })}
                      className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Hero Greeting</label>
                    <input
                      type="text"
                      value={draft.profile.heroGreeting}
                      onChange={(e) => updateProfile({ heroGreeting: e.target.value })}
                      className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Hero Main Headline</label>
                  <input
                    type="text"
                    value={draft.profile.heroHeadline}
                    onChange={(e) => updateProfile({ heroHeadline: e.target.value })}
                    className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Hero Subtitle</label>
                  <input
                    type="text"
                    value={draft.profile.heroSubheadline}
                    onChange={(e) => updateProfile({ heroSubheadline: e.target.value })}
                    className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Professional Title</label>
                  <input
                    type="text"
                    value={draft.profile.professionalTitle}
                    onChange={(e) => updateProfile({ professionalTitle: e.target.value })}
                    className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Email</label>
                    <input
                      type="email"
                      value={draft.profile.email}
                      onChange={(e) => updateProfile({ email: e.target.value })}
                      className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Phone</label>
                    <input
                      type="text"
                      value={draft.profile.phone}
                      onChange={(e) => updateProfile({ phone: e.target.value })}
                      className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Location</label>
                    <input
                      type="text"
                      value={draft.profile.location}
                      onChange={(e) => updateProfile({ location: e.target.value })}
                      className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-3 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.profile.showPhonePublic}
                    onChange={(e) => updateProfile({ showPhonePublic: e.target.checked })}
                    className="h-4 w-4 accent-rose-600"
                  />
                  <div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Display Phone Number Publicly
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Hidden by default for privacy. When disabled, your phone number is stripped from public API responses and generated PDF resumes.
                    </p>
                  </div>
                </label>

                <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-4">
                  <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                    Social Media Links
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">GitHub URL</label>
                      <input
                        type="url"
                        value={draft.profile.githubUrl}
                        onChange={(e) => updateProfile({ githubUrl: e.target.value })}
                        placeholder="https://github.com/..."
                        className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">LinkedIn URL</label>
                      <input
                        type="url"
                        value={draft.profile.linkedinUrl}
                        onChange={(e) => updateProfile({ linkedinUrl: e.target.value })}
                        placeholder="https://linkedin.com/in/..."
                        className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Website URL</label>
                      <input
                        type="url"
                        value={draft.profile.websiteUrl}
                        onChange={(e) => updateProfile({ websiteUrl: e.target.value })}
                        placeholder="https://..."
                        className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: ABOUT & INTERESTS */}
            {activeTab === 'about' && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                    About Me, Career Objective & Interests
                  </h2>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Introduction</label>
                  <textarea
                    rows={3}
                    value={draft.profile.aboutIntro}
                    onChange={(e) => updateProfile({ aboutIntro: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Technical Journey</label>
                  <textarea
                    rows={4}
                    value={draft.profile.aboutJourney}
                    onChange={(e) => updateProfile({ aboutJourney: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3.5 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Career Objective</label>
                    <textarea
                      rows={4}
                      value={draft.profile.careerObjective}
                      onChange={(e) => updateProfile({ careerObjective: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Career Goal</label>
                    <textarea
                      rows={4}
                      value={draft.profile.careerGoal}
                      onChange={(e) => updateProfile({ careerGoal: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                    Areas of Interest
                  </label>
                  <div className="space-y-2">
                    {draft.profile.areasOfInterest.map((item, idx) => (
                      <div key={`${item}-${idx}`} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item}
                          onChange={(e) => {
                            const next = [...draft.profile.areasOfInterest];
                            next[idx] = e.target.value;
                            updateProfile({ areasOfInterest: next });
                          }}
                          className="flex-1 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateProfile({
                              areasOfInterest: draft.profile.areasOfInterest.filter((_, i) => i !== idx),
                            })
                          }
                          aria-label="Remove interest"
                          className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={newInterest}
                      onChange={(e) => setNewInterest(e.target.value)}
                      placeholder="Add area of interest..."
                      className="flex-1 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newInterest.trim()) return;
                        updateProfile({
                          areasOfInterest: [...draft.profile.areasOfInterest, newInterest.trim()],
                        });
                        setNewInterest('');
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: SKILLS */}
            {activeTab === 'skills' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                      Technical & Soft Skills
                    </h2>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Add, edit, categorize, or remove skills displayed in your Skills section.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const newSkill: SkillItem = {
                        id: `skill-${Date.now()}`,
                        name: 'New Skill',
                        category: 'Technical',
                        focusNote: '',
                        iconKey: 'code',
                      };
                      setDraft({ ...draft, skills: [newSkill, ...draft.skills] });
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  >
                    <Plus className="h-4 w-4" />
                    Add Skill
                  </button>
                </div>

                <div className="space-y-4">
                  {draft.skills.map((skill, idx) => (
                    <div
                      key={skill.id}
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 bg-zinc-50/50 dark:bg-zinc-950/60"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          value={skill.name}
                          onChange={(e) => {
                            const next = [...draft.skills];
                            next[idx] = { ...skill, name: e.target.value };
                            setDraft({ ...draft, skills: next });
                          }}
                          placeholder="Skill name"
                          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm font-medium"
                        />
                        <select
                          value={skill.category}
                          onChange={(e) => {
                            const next = [...draft.skills];
                            next[idx] = { ...skill, category: e.target.value as SkillCategory };
                            setDraft({ ...draft, skills: next });
                          }}
                          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                        >
                          <option value="Technical">Technical</option>
                          <option value="Cloud & Data">Cloud & Data</option>
                          <option value="Development">Development</option>
                          <option value="Soft Skills">Soft Skills</option>
                        </select>
                        <div className="flex items-center gap-2">
                          <select
                            value={skill.iconKey}
                            onChange={(e) => {
                              const next = [...draft.skills];
                              next[idx] = { ...skill, iconKey: e.target.value };
                              setDraft({ ...draft, skills: next });
                            }}
                            className="flex-1 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                          >
                            {SKILL_ICON_OPTIONS.map((opt) => (
                              <option key={opt.key} value={opt.key}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                skills: draft.skills.filter((s) => s.id !== skill.id),
                              })
                            }
                            aria-label={`Delete ${skill.name}`}
                            className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={skill.focusNote}
                        onChange={(e) => {
                          const next = [...draft.skills];
                          next[idx] = { ...skill, focusNote: e.target.value };
                          setDraft({ ...draft, skills: next });
                        }}
                        placeholder="Brief real-world focus note..."
                        className="w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB: PROJECTS */}
            {activeTab === 'projects' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                      Projects Showcase Manager
                    </h2>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Add, edit, delete, upload images, reorder cards, and attach GitHub or Live Demo links.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const newProj: ProjectItem = {
                        id: `proj-${Date.now()}`,
                        title: 'New Project',
                        summary: '',
                        description: '',
                        imageUrl: '',
                        technologies: ['Python'],
                        githubUrl: '',
                        liveUrl: '',
                        isPlaceholder: false,
                        category: 'Software Engineering',
                        order: draft.projects.length,
                      };
                      setDraft({ ...draft, projects: [...draft.projects, newProj] });
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  >
                    <Plus className="h-4 w-4" />
                    Add Project
                  </button>
                </div>

                <div className="space-y-5">
                  {[...draft.projects]
                    .sort((a, b) => a.order - b.order)
                    .map((proj, idx) => (
                      <div
                        key={proj.id}
                        className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 bg-zinc-50/50 dark:bg-zinc-950/60"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="font-mono text-xs font-semibold text-zinc-500">
                            Slot 0{idx + 1}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => moveProject(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Move project up"
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveProject(idx, 1)}
                              disabled={idx === draft.projects.length - 1}
                              aria-label="Move project down"
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  projects: draft.projects
                                    .filter((p) => p.id !== proj.id)
                                    .map((p, i) => ({ ...p, order: i })),
                                })
                              }
                              aria-label="Delete project"
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                              Project Title
                            </label>
                            <input
                              type="text"
                              value={proj.title}
                              onChange={(e) => {
                                const next = draft.projects.map((p) =>
                                  p.id === proj.id ? { ...p, title: e.target.value } : p,
                                );
                                setDraft({ ...draft, projects: next });
                              }}
                              className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                              Category
                            </label>
                            <input
                              type="text"
                              value={proj.category}
                              onChange={(e) => {
                                const next = draft.projects.map((p) =>
                                  p.id === proj.id ? { ...p, category: e.target.value } : p,
                                );
                                setDraft({ ...draft, projects: next });
                              }}
                              className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                            Short Summary
                          </label>
                          <input
                            type="text"
                            value={proj.summary}
                            onChange={(e) => {
                              const next = draft.projects.map((p) =>
                                p.id === proj.id ? { ...p, summary: e.target.value } : p,
                              );
                              setDraft({ ...draft, projects: next });
                            }}
                            className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                            Full Description
                          </label>
                          <textarea
                            rows={3}
                            value={proj.description}
                            onChange={(e) => {
                              const next = draft.projects.map((p) =>
                                p.id === proj.id ? { ...p, description: e.target.value } : p,
                              );
                              setDraft({ ...draft, projects: next });
                            }}
                            className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 text-sm"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                              Technologies (comma-separated)
                            </label>
                            <input
                              type="text"
                              value={proj.technologies.join(', ')}
                              onChange={(e) => {
                                const techs = e.target.value
                                  .split(',')
                                  .map((t) => t.trim())
                                  .filter(Boolean);
                                const next = draft.projects.map((p) =>
                                  p.id === proj.id ? { ...p, technologies: techs } : p,
                                );
                                setDraft({ ...draft, projects: next });
                              }}
                              className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                              GitHub URL
                            </label>
                            <input
                              type="url"
                              value={proj.githubUrl}
                              onChange={(e) => {
                                const next = draft.projects.map((p) =>
                                  p.id === proj.id ? { ...p, githubUrl: e.target.value } : p,
                                );
                                setDraft({ ...draft, projects: next });
                              }}
                              placeholder="https://github.com/..."
                              className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                              Live Demo URL
                            </label>
                            <input
                              type="url"
                              value={proj.liveUrl}
                              onChange={(e) => {
                                const next = draft.projects.map((p) =>
                                  p.id === proj.id ? { ...p, liveUrl: e.target.value } : p,
                                );
                                setDraft({ ...draft, projects: next });
                              }}
                              placeholder="https://..."
                              className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                          <div className="flex items-center gap-3">
                            {isSafeLink(proj.imageUrl) && (
                              <img
                                src={proj.imageUrl}
                                alt={proj.title}
                                referrerPolicy="no-referrer"
                                className="h-12 w-16 rounded-lg object-cover border border-zinc-200 dark:border-zinc-800"
                              />
                            )}
                            <label className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold cursor-pointer">
                              <Upload className="h-3.5 w-3.5" />
                              Upload Cover Image
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  const uploaded = await uploadFile(f, 'project');
                                  if (uploaded) {
                                    const next = draft.projects.map((p) =>
                                      p.id === proj.id ? { ...p, imageUrl: uploaded.url } : p,
                                    );
                                    await saveDraft({ ...draft, projects: next });
                                  }
                                }}
                              />
                            </label>
                          </div>

                          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={proj.isPlaceholder}
                              onChange={(e) => {
                                const next = draft.projects.map((p) =>
                                  p.id === proj.id ? { ...p, isPlaceholder: e.target.checked } : p,
                                );
                                setDraft({ ...draft, projects: next });
                              }}
                              className="h-4 w-4 accent-rose-600"
                            />
                            Mark as Editable Placeholder
                          </label>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* TAB: EDUCATION */}
            {activeTab === 'education' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                      Education Timeline
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const edu: EducationItem = {
                        id: `edu-${Date.now()}`,
                        institution: '',
                        degree: '',
                        field: '',
                        specialization: '',
                        timeframe: '',
                        location: '',
                        highlights: '',
                      };
                      setDraft({ ...draft, education: [...draft.education, edu] });
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  >
                    <Plus className="h-4 w-4" />
                    Add Academic Entry
                  </button>
                </div>

                <div className="space-y-5">
                  {draft.education.map((edu, idx) => (
                    <div
                      key={edu.id}
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 bg-zinc-50/50 dark:bg-zinc-950/60"
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-mono text-xs text-zinc-500">Entry 0{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              education: draft.education.filter((x) => x.id !== edu.id),
                            })
                          }
                          className="text-rose-600 text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <input
                          type="text"
                          value={edu.institution}
                          onChange={(e) => {
                            const next = [...draft.education];
                            next[idx] = { ...edu, institution: e.target.value };
                            setDraft({ ...draft, education: next });
                          }}
                          placeholder="Institution (e.g. REVA University)"
                          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                        />
                        <input
                          type="text"
                          value={edu.degree}
                          onChange={(e) => {
                            const next = [...draft.education];
                            next[idx] = { ...edu, degree: e.target.value };
                            setDraft({ ...draft, education: next });
                          }}
                          placeholder="Degree (e.g. B.Tech)"
                          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                        />
                        <input
                          type="text"
                          value={edu.field}
                          onChange={(e) => {
                            const next = [...draft.education];
                            next[idx] = { ...edu, field: e.target.value };
                            setDraft({ ...draft, education: next });
                          }}
                          placeholder="Field of Study"
                          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                        />
                        <input
                          type="text"
                          value={edu.specialization}
                          onChange={(e) => {
                            const next = [...draft.education];
                            next[idx] = { ...edu, specialization: e.target.value };
                            setDraft({ ...draft, education: next });
                          }}
                          placeholder="Specialization (e.g. AI & ML)"
                          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                        />
                        <input
                          type="text"
                          value={edu.timeframe}
                          onChange={(e) => {
                            const next = [...draft.education];
                            next[idx] = { ...edu, timeframe: e.target.value };
                            setDraft({ ...draft, education: next });
                          }}
                          placeholder="Year / Timeframe"
                          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                        />
                        <input
                          type="text"
                          value={edu.location}
                          onChange={(e) => {
                            const next = [...draft.education];
                            next[idx] = { ...edu, location: e.target.value };
                            setDraft({ ...draft, education: next });
                          }}
                          placeholder="Location"
                          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                        />
                      </div>
                      <textarea
                        rows={3}
                        value={edu.highlights}
                        onChange={(e) => {
                          const next = [...draft.education];
                          next[idx] = { ...edu, highlights: e.target.value };
                          setDraft({ ...draft, education: next });
                        }}
                        placeholder="Coursework & academic focus..."
                        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 text-sm"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB: CERTIFICATES */}
            {activeTab === 'certificates' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                      Certificates & Achievements
                    </h2>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Upload certificate images or PDFs with issuing organization, dates, and verification links.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const cert: CertificateItem = {
                        id: `cert-${Date.now()}`,
                        title: 'New Certificate',
                        issuer: '',
                        issueDate: '',
                        verificationUrl: '',
                        fileUrl: '',
                        fileType: 'image',
                      };
                      setDraft({ ...draft, certificates: [cert, ...draft.certificates] });
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  >
                    <Plus className="h-4 w-4" />
                    Add Certificate
                  </button>
                </div>

                {draft.certificates.length === 0 ? (
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 py-8 text-center border border-dashed border-zinc-300 dark:border-zinc-800 rounded-xl">
                    No certificates added yet. Click "Add Certificate" to upload your first credential.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {draft.certificates.map((cert, idx) => (
                      <div
                        key={cert.id}
                        className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 bg-zinc-50/50 dark:bg-zinc-950/60"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <input
                            type="text"
                            value={cert.title}
                            onChange={(e) => {
                              const next = [...draft.certificates];
                              next[idx] = { ...cert, title: e.target.value };
                              setDraft({ ...draft, certificates: next });
                            }}
                            placeholder="Certificate Title"
                            className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                          />
                          <input
                            type="text"
                            value={cert.issuer}
                            onChange={(e) => {
                              const next = [...draft.certificates];
                              next[idx] = { ...cert, issuer: e.target.value };
                              setDraft({ ...draft, certificates: next });
                            }}
                            placeholder="Issuing Organization"
                            className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                          />
                          <input
                            type="text"
                            value={cert.issueDate}
                            onChange={(e) => {
                              const next = [...draft.certificates];
                              next[idx] = { ...cert, issueDate: e.target.value };
                              setDraft({ ...draft, certificates: next });
                            }}
                            placeholder="Date (e.g. Dec 2026)"
                            className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                          />
                          <input
                            type="url"
                            value={cert.verificationUrl}
                            onChange={(e) => {
                              const next = [...draft.certificates];
                              next[idx] = { ...cert, verificationUrl: e.target.value };
                              setDraft({ ...draft, certificates: next });
                            }}
                            placeholder="Verification URL (https://...)"
                            className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-sm"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <label className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold cursor-pointer">
                              <Upload className="h-3.5 w-3.5" />
                              Upload Image or PDF
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  const uploaded = await uploadFile(f, 'certificate');
                                  if (uploaded) {
                                    const next = [...draft.certificates];
                                    next[idx] = {
                                      ...cert,
                                      fileUrl: uploaded.url,
                                      fileType: uploaded.fileType,
                                    };
                                    await saveDraft({ ...draft, certificates: next });
                                  }
                                }}
                              />
                            </label>
                            {cert.fileUrl && (
                              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                                File attached ({cert.fileType.toUpperCase()})
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                certificates: draft.certificates.filter((c) => c.id !== cert.id),
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: RESUME PDF */}
            {activeTab === 'resume' && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                    Resume PDF Management
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Upload your own custom PDF resume or use the dynamic PDF generated automatically from your verified portfolio data.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 bg-zinc-50/70 dark:bg-zinc-950">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                        Active File: {draft.profile.resumeFilename}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        {draft.profile.isCustomResumeUploaded
                          ? 'Using custom uploaded PDF document'
                          : 'Using dynamically generated PDF from your current portfolio details'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--accent-primary)' }}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingKey === 'resume' ? 'Uploading PDF...' : 'Upload & Replace PDF'}
                        <input
                          type="file"
                          accept="application/pdf"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const uploaded = await uploadFile(f, 'resume');
                            if (uploaded) {
                              const updated: PortfolioData = {
                                ...draft,
                                profile: {
                                  ...draft.profile,
                                  resumeUrl: uploaded.url,
                                  resumeFilename: uploaded.filename,
                                  resumeUpdatedAt: new Date().toISOString().slice(0, 10),
                                  isCustomResumeUploaded: true,
                                },
                              };
                              await saveDraft(updated);
                              showToast('success', 'Resume PDF uploaded to draft. Click Save & Publish to make it live.');
                            }
                          }}
                        />
                      </label>

                      {draft.profile.isCustomResumeUploaded && (
                        <button
                          type="button"
                          onClick={() =>
                            saveDraft({
                              ...draft,
                              profile: {
                                ...draft.profile,
                                resumeUrl: '/api/resume/preview',
                                resumeFilename: 'Rakesh_DK_Resume.pdf',
                                resumeUpdatedAt: new Date().toISOString().slice(0, 10),
                                isCustomResumeUploaded: false,
                              },
                            })
                          }
                          className="min-h-[40px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                        >
                          Use Auto-Generated PDF
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: THEME & VISIBILITY */}
            {activeTab === 'theme' && (
              <div className="space-y-8">
                <div>
                  <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                    Theme Colors & Section Visibility
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Customize your portfolio color palette and toggle which sections appear on the public website.
                  </p>
                </div>

                {/* Curated Color Presets */}
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Curated Palettes</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {THEME_PRESETS.map((preset) => {
                      const active = draft.theme.presetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              theme: {
                                presetId: preset.id,
                                primaryColor: preset.primaryColor,
                                secondaryColor: preset.secondaryColor,
                                pinkTintColor: preset.pinkTintColor,
                              },
                            })
                          }
                          className={`flex items-center justify-between p-4 rounded-xl border text-left transition-all cursor-pointer ${
                            active
                              ? 'border-rose-500 bg-rose-50/40 dark:bg-rose-950/20'
                              : 'border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                            {preset.label}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="h-5 w-5 rounded-full border border-zinc-200" style={{ backgroundColor: preset.primaryColor }} />
                            <span className="h-5 w-5 rounded-full border border-zinc-200" style={{ backgroundColor: preset.secondaryColor }} />
                            <span className="h-5 w-5 rounded-full border border-zinc-200" style={{ backgroundColor: preset.pinkTintColor }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Color Pickers */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Primary Accent (Red / Rose)
                    </label>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="color"
                        value={draft.theme.primaryColor}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            theme: { ...draft.theme, presetId: 'custom', primaryColor: e.target.value },
                          })
                        }
                        className="h-10 w-12 rounded-lg border border-zinc-200 dark:border-zinc-700 cursor-pointer"
                      />
                      <span className="font-mono text-xs">{draft.theme.primaryColor}</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Secondary Accent (Emerald)
                    </label>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="color"
                        value={draft.theme.secondaryColor}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            theme: { ...draft.theme, presetId: 'custom', secondaryColor: e.target.value },
                          })
                        }
                        className="h-10 w-12 rounded-lg border border-zinc-200 dark:border-zinc-700 cursor-pointer"
                      />
                      <span className="font-mono text-xs">{draft.theme.secondaryColor}</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Soft Gradient Tint
                    </label>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="color"
                        value={draft.theme.pinkTintColor}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            theme: { ...draft.theme, presetId: 'custom', pinkTintColor: e.target.value },
                          })
                        }
                        className="h-10 w-12 rounded-lg border border-zinc-200 dark:border-zinc-700 cursor-pointer"
                      />
                      <span className="font-mono text-xs">{draft.theme.pinkTintColor}</span>
                    </div>
                  </div>
                </div>

                {/* Section Visibility Toggles */}
                <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                  <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Website Section Visibility
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(
                      [
                        ['about', 'About Me'],
                        ['skills', 'Skills'],
                        ['projects', 'Projects Showcase'],
                        ['education', 'Education Timeline'],
                        ['certificates', 'Certifications & Achievements'],
                        ['resume', 'Resume Section'],
                        ['contact', 'Contact Section'],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center justify-between p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                      >
                        <span className="text-sm font-medium text-zinc-900 dark:text-white">{label}</span>
                        <input
                          type="checkbox"
                          checked={draft.visibility[key]}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              visibility: { ...draft.visibility, [key]: e.target.checked },
                            })
                          }
                          className="h-4 w-4 accent-rose-600"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB: INBOX & SECURITY */}
            {activeTab === 'inbox' && (
              <div className="space-y-8">
                <div>
                  <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                    Contact Messages Inbox
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Messages submitted through your public portfolio contact form.
                  </p>
                </div>

                {messages.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center text-sm text-zinc-500">
                    No contact messages received yet.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-xl border p-5 space-y-2 ${
                          msg.isRead
                            ? 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50'
                            : 'border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/20'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-white">
                            <Mail className="h-4 w-4 text-rose-600" />
                            {msg.subject}
                          </div>
                          <span className="font-mono text-xs text-zinc-500">
                            {formatDisplayDate(msg.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">
                          From: {msg.name} ({msg.email})
                        </p>
                        <p className="text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-line pt-1">
                          {msg.message}
                        </p>
                        <div className="pt-3 flex items-center gap-3">
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/owner/messages/${msg.id}`, {
                                method: 'PATCH',
                                headers: authHeaders(),
                                body: JSON.stringify({ isRead: !msg.isRead }),
                              });
                              setMessages((prev) =>
                                prev.map((m) => (m.id === msg.id ? { ...m, isRead: !m.isRead } : m)),
                              );
                            }}
                            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            {msg.isRead ? 'Mark Unread' : 'Mark as Read'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/owner/messages/${msg.id}`, {
                                method: 'DELETE',
                                headers: { Authorization: `Bearer ${token}` },
                              });
                              setMessages((prev) => prev.filter((m) => m.id !== msg.id));
                            }}
                            className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {!envManaged && (
                  <form
                    onSubmit={handlePasswordChange}
                    className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-4 max-w-md"
                  >
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-rose-600" />
                      <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                        Change Owner Password
                      </h3>
                    </div>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Current password"
                      className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                    />
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (min 8 chars)"
                      className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    >
                      Update Password
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
