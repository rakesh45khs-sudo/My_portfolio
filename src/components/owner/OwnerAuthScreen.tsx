import { AlertCircle, ArrowLeft, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import React, { useState } from 'react';
import type { OwnerAuthStatus } from '../../types/portfolio';

interface OwnerAuthScreenProps {
  authStatus: OwnerAuthStatus;
  hasBackendApi?: boolean;
  onAuthenticated: (token: string) => void;
  onBackToPortfolio: () => void;
}

export const OwnerAuthScreen: React.FC<OwnerAuthScreenProps> = ({
  authStatus,
  hasBackendApi = true,
  onAuthenticated,
  onBackToPortfolio,
}) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (authStatus.setupRequired) {
      if (password.length < 8) {
        setError('Please choose a password of at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setError('Please enter your owner password.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = authStatus.setupRequired ? '/api/owner/setup' : '/api/owner/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setError(data.error || 'Authentication failed.');
      } else {
        onAuthenticated(data.token);
      }
    } catch {
      setError('Network error while connecting to authentication server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-gradient-to-b from-rose-50/60 via-white to-emerald-50/30 dark:from-zinc-950 dark:via-zinc-950 dark:to-zinc-900 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 shadow-xl">
        <button
          type="button"
          onClick={onBackToPortfolio}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white mb-6 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Public Portfolio
        </button>

        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            {authStatus.setupRequired ? <KeyRound className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
              {authStatus.setupRequired ? 'Claim Owner Account' : 'Owner Dashboard Sign In'}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{authStatus.ownerEmail}</p>
          </div>
        </div>

        <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
          {!hasBackendApi
            ? 'This site is running in static mode (such as GitHub Pages). Owner authentication and live CMS edits require running the full-stack server.'
            : authStatus.setupRequired
              ? 'One-time owner setup: create your private password to lock and manage your portfolio dashboard. Public registration is disabled.'
              : 'Authenticate to edit portfolio content, upload media or certificates, customize theme colors, and publish changes.'}
        </p>

        {!hasBackendApi ? (
          <div className="mt-6 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
            To edit portfolio content and push updates to GitHub Pages, run the app locally with <code className="font-mono font-semibold">npm run dev</code> or edit <code className="font-mono font-semibold">src/data/defaultPortfolio.ts</code> and push to your repository.
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="owner-password" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              {authStatus.setupRequired ? 'Create Owner Password (min 8 chars)' : 'Owner Password'}
            </label>
            <input
              id="owner-password"
              type="password"
              required
              autoComplete={authStatus.setupRequired ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter secure password"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-4 py-2.5 text-sm text-zinc-950 dark:text-white focus:border-rose-500 focus:outline-none"
            />
          </div>

          {authStatus.setupRequired && (
            <div>
              <label htmlFor="owner-password-confirm" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Confirm Owner Password
              </label>
              <input
                id="owner-password-confirm"
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-4 py-2.5 text-sm text-zinc-950 dark:text-white focus:border-rose-500 focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-800 dark:text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold text-white shadow-xs hover:opacity-90 disabled:opacity-60 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <ShieldCheck className="h-4 w-4" />
            {submitting
              ? 'Verifying...'
              : authStatus.setupRequired
                ? 'Set Owner Password & Enter'
                : 'Sign In to Dashboard'}
          </button>
        </form>
        )}
      </div>
    </div>
  );
};
