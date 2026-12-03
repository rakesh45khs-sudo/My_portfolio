import { Check, CheckCircle2, Copy, Github, Globe, Linkedin, Mail, MapPin, Phone, Send, AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';
import React, { useState } from 'react';
import type { PortfolioProfile } from '../types/portfolio';
import { isSafeLink } from '../utils/url';

interface ContactSectionProps {
  profile: PortfolioProfile;
  hasBackendApi?: boolean;
}

export const ContactSection: React.FC<ContactSectionProps> = ({ profile, hasBackendApi = true }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const openMailClientFallback = () => {
    const mailSubject = encodeURIComponent(`[Portfolio] ${subject.trim()}`);
    const mailBody = encodeURIComponent(
      `From: ${name.trim()} (${email.trim()})\n\n${message.trim()}`,
    );
    window.location.href = `mailto:${profile.email}?subject=${mailSubject}&body=${mailBody}`;
    setStatus({
      type: 'success',
      text: `Opening your email client to send directly to ${profile.email}.`,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);

    if (name.trim().length < 2) {
      setStatus({ type: 'error', text: 'Please enter your name (at least 2 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setStatus({ type: 'error', text: 'Please enter a valid email address.' });
      return;
    }
    if (subject.trim().length < 2) {
      setStatus({ type: 'error', text: 'Please enter a message subject.' });
      return;
    }
    if (message.trim().length < 10) {
      setStatus({ type: 'error', text: 'Please write at least 10 characters in your message.' });
      return;
    }

    if (!hasBackendApi) {
      openMailClientFallback();
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          subject: subject.trim(),
          message: message.trim(),
          company: honeypot,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        openMailClientFallback();
        return;
      }
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setStatus({ type: 'error', text: data.error || 'Could not send message. Please try again.' });
      } else {
        setStatus({
          type: 'success',
          text: data.message || 'Message sent successfully!',
        });
        setName('');
        setEmail('');
        setSubject('');
        setMessage('');
      }
    } catch {
      openMailClientFallback();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="contact"
      className="py-20 sm:py-24 bg-gradient-to-b from-rose-50/45 via-white to-rose-50/30 dark:from-[#09090d] dark:via-[#050507] dark:to-[#050507] border-t border-zinc-200/70 dark:border-zinc-800/70"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45 }}
          className="max-w-2xl"
        >
          <p className="font-mono text-xs font-medium tracking-wider uppercase" style={{ color: 'var(--accent-primary)' }}>
            07. Contact
          </p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white text-balance">
            Let's connect on software projects, internships, or AI & ML collaborations.
          </h2>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Contact Details & Social Channels */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-5 space-y-5"
          >
            <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-6 sm:p-8 shadow-xs space-y-6">
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Direct Email</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <a
                    href={`mailto:${profile.email}`}
                    className="inline-flex items-center gap-2 font-display text-base font-semibold text-zinc-950 dark:text-white hover:underline break-all"
                  >
                    <Mail className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                    {profile.email}
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    aria-label="Copy email address"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    {copiedEmail ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Location</p>
                <p className="mt-1.5 inline-flex items-center gap-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  <MapPin className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  {profile.location}
                </p>
              </div>

              {profile.showPhonePublic && profile.phone && (
                <div>
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Phone</p>
                  <a
                    href={`tel:${profile.phone}`}
                    className="mt-1.5 inline-flex items-center gap-2 font-mono text-sm font-medium text-zinc-800 dark:text-zinc-200 tabular-nums hover:underline"
                  >
                    <Phone className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    {profile.phone}
                  </a>
                </div>
              )}

              <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Social Profiles</p>
                <div className="flex flex-wrap gap-3">
                  {isSafeLink(profile.githubUrl) ? (
                    <a
                      href={profile.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:border-rose-400"
                    >
                      <Github className="h-4 w-4" />
                      GitHub
                    </a>
                  ) : null}

                  {isSafeLink(profile.linkedinUrl) ? (
                    <a
                      href={profile.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:border-emerald-500"
                    >
                      <Linkedin className="h-4 w-4" />
                      LinkedIn
                    </a>
                  ) : null}

                  {isSafeLink(profile.websiteUrl) ? (
                    <a
                      href={profile.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:border-rose-400"
                    >
                      <Globe className="h-4 w-4" />
                      Website
                    </a>
                  ) : null}

                  {!isSafeLink(profile.githubUrl) && !isSafeLink(profile.linkedinUrl) && !isSafeLink(profile.websiteUrl) && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      GitHub and LinkedIn links can be added anytime from the Owner Dashboard.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </motion.div>

          {/* Contact Form */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="lg:col-span-7"
          >
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-6 sm:p-8 shadow-xs space-y-5"
            >
              {/* Honeypot field for bot filtering */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="contact-company">Company</label>
                <input
                  id="contact-company"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Your Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your name"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 px-4 py-2.5 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Email Address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 px-4 py-2.5 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:border-rose-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-subject" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Subject
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Internship opportunity, collaboration, or question"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 px-4 py-2.5 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share details about your inquiry..."
                  className="mt-1.5 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 px-4 py-3 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:border-rose-500 focus:outline-none resize-y"
                />
              </div>

              {status && (
                <div
                  role="alert"
                  className={`flex items-start gap-2.5 rounded-xl p-3.5 text-sm ${
                    status.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-900'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-900'
                  }`}
                >
                  {status.type === 'success' ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  )}
                  <span>{status.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-xl text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
                style={{
                  background: 'linear-gradient(135deg, var(--accent-primary) 0%, #be123c 100%)',
                }}
              >
                <Send className="h-4 w-4" />
                {submitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
