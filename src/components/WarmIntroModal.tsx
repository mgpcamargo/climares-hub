import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Mail, MessageCircle, X } from 'lucide-react';
import { AXIS_MAP } from '../data/axes';
import { generateWarmIntro } from '../engine/bridgeEngine';
import { UI } from '../i18n';
import { Lang, LatentBridge, Researcher } from '../types';
import { ResearcherAvatar } from './ResearcherAvatar';

const SENDER_STORAGE_KEY = 'climares_hub_sender_id';

interface WarmIntroModalProps {
  isOpen: boolean;
  researchers: Researcher[];
  initialFromId?: string | null;
  to: Researcher | null;
  bridge: LatentBridge | null;
  defaultLang: Lang;
  onClose: () => void;
}

export const WarmIntroModal: React.FC<WarmIntroModalProps> = ({
  isOpen,
  researchers,
  initialFromId,
  to,
  bridge,
  defaultLang,
  onClose,
}) => {
  const [senderId, setSenderId] = useState<string>(() => {
    if (initialFromId) return initialFromId;
    try {
      return localStorage.getItem(SENDER_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialFromId) {
      setSenderId(initialFromId);
    }
  }, [initialFromId]);

  const sortedResearchers = useMemo(
    () => [...researchers].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [researchers]
  );

  const fromResearcher = useMemo(
    () => researchers.find((r) => r.id === senderId) || null,
    [researchers, senderId]
  );

  useEffect(() => {
    if (!to) return;
    const generated = generateWarmIntro(fromResearcher, to, bridge, defaultLang, researchers);
    setSubject(generated.subject);
    setBody(generated.body);
  }, [fromResearcher, to, bridge, defaultLang, researchers]);

  if (!isOpen || !to) return null;

  const t = UI[defaultLang].intro;
  const toAxis = AXIS_MAP[to.primaryAxis];

  const handleSelectSender = (id: string) => {
    setSenderId(id);
    try {
      if (id) localStorage.setItem(SENDER_STORAGE_KEY, id);
      else localStorage.removeItem(SENDER_STORAGE_KEY);
    } catch {}
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(`${subject}\n\n${body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const mailtoHref = `mailto:${encodeURIComponent(to.email || '')}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${subject}\n\n${body}`)}`;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
      <div className="animate-modal w-full max-w-xl bg-white dark:bg-[#0B1118] text-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl border border-slate-900/10 dark:border-white/10 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ResearcherAvatar researcher={to} size="sm" />
            <div>
              <div className="text-[10px] font-mono-code uppercase tracking-widest text-slate-400">
                {t.title}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <h3 className="font-display font-bold text-sm">{to.name}</h3>
                <span
                  className="px-1.5 py-0.2 rounded text-[10px] font-mono-code font-bold text-white"
                  style={{ backgroundColor: toAxis.color }}
                >
                  {toAxis.code} · {to.unit}
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          {/* Sender Selector */}
          <div>
            <label className="block text-[10px] font-mono-code uppercase tracking-widest text-slate-400 mb-1">
              {t.senderLabel}
            </label>
            <select
              value={senderId}
              onChange={(e) => handleSelectSender(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white"
            >
              <option value="">{t.senderGuest}</option>
              {sortedResearchers
                .filter((r) => r.id !== to.id)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({AXIS_MAP[r.primaryAxis].code} · {r.unit})
                  </option>
                ))}
            </select>
          </div>

          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 text-xs font-semibold"
          />
          <textarea
            rows={8}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 text-xs leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-900/15 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{t.copiedText}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  {t.copyText}
                </>
              )}
            </button>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {t.openWhatsApp}
            </a>
            <a
              href={mailtoHref}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-teal-600 text-white hover:bg-teal-500"
            >
              <Mail className="w-3.5 h-3.5" />
              {t.openEmail}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
