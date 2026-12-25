import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { updateSupabaseProfileDetails } from '../lib/supabase';
import type { UserProfile } from '../types';
import { enableDialogLightDismissFallback } from '../utils/format';

interface ProfileModalProps {
  open: boolean;
  user: UserProfile | null;
  onClose: () => void;
  onSaved: (updated: UserProfile) => void;
}

const EXPERIENCE_OPTIONS = [
  'Fresher (0 yrs)',
  '0–1 year',
  '1–3 years',
  '3–5 years',
  '5–8 years',
  '8+ years',
];

export function ProfileModal({ open, user, onClose, onSaved }: ProfileModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [collegeName, setCollegeName] = useState(user?.collegeName || '');
  const [companyName, setCompanyName] = useState(user?.companyName || '');
  const [experienceYears, setExperienceYears] = useState(user?.experienceYears || EXPERIENCE_OPTIONS[0]);
  const [techStackText, setTechStackText] = useState((user?.techStack || []).join(', '));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && user) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, user]);

  useEffect(() => {
    return enableDialogLightDismissFallback(dialogRef.current);
  }, []);

  if (!user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSaving(true);
    const stackArr = techStackText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);

    try {
      if (!user.isDemoUser) {
        const { error } = await updateSupabaseProfileDetails(user.id, {
          fullName: fullName.trim(),
          phone: phone.trim(),
          collegeName: collegeName.trim(),
          companyName: companyName.trim(),
          experienceYears,
          techStack: stackArr,
        });
        if (error) {
          setErrorMsg(error);
          return;
        }
      }

      onSaved({
        ...user,
        fullName: fullName.trim(),
        phone: phone.trim(),
        collegeName: collegeName.trim(),
        companyName: companyName.trim(),
        experienceYears,
        techStack: stackArr,
        profileCompleted: true,
      });
      dialogRef.current?.close();
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="profile-dialog"
      aria-labelledby="profile-dialog-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <div>
          <h1 id="profile-dialog-title" className="dialog-title">
            Complete your profile
          </h1>
          <p className="dialog-subtitle">
            Signed in as {user.email} · Takes 20 seconds so we tailor alerts and roles.
          </p>
        </div>
        <button
          type="button"
          className="dialog-close"
          aria-label="Close profile form"
          onClick={() => dialogRef.current?.close()}
        >
          <X size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="dialog-body">
        <div className="form-grid-2">
          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="prof-name">Full name</label>
            <input
              id="prof-name"
              type="text"
              className="form-input"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="prof-phone">Phone number</label>
            <input
              id="prof-phone"
              type="tel"
              className="form-input"
              required
              placeholder="+91 98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="prof-college">College name</label>
            <input
              id="prof-college"
              type="text"
              className="form-input"
              required
              placeholder="IIT / NIT / University"
              value={collegeName}
              onChange={(e) => setCollegeName(e.target.value)}
            />
          </div>
          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="prof-company">Company name (optional)</label>
            <input
              id="prof-company"
              type="text"
              className="form-input"
              placeholder="Current company or Student"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="prof-exp">Years of experience</label>
            <select
              id="prof-exp"
              className="form-input"
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
            >
              {EXPERIENCE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="prof-stack">Tech stack (comma-separated)</label>
            <input
              id="prof-stack"
              type="text"
              className="form-input"
              required
              placeholder="Java, Spring Boot, Python, React"
              value={techStackText}
              onChange={(e) => setTechStackText(e.target.value)}
            />
          </div>
        </div>

        {errorMsg && (
          <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.84rem' }}>
            {errorMsg}
          </p>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => dialogRef.current?.close()}
          >
            Later
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
