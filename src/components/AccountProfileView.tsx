import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { BD_LOCATIONS } from '../lib/bdLocations';
import { getContrastTextColor, hexToRgba } from '../lib/colorUtils';
import { compressImageToWebP, uploadOrEncodeWebP } from '../lib/imageCompressor';
import {
  deleteStorageFilesByUrls,
  formatSupabaseError,
  supabase,
  updateSellerStore,
} from '../lib/supabase';
import { Language, normalizePhoneDigits, StoreRecord } from '../types/vexiso';
import { WhiteSelectOption, WhiteSelectSheet } from './WhiteSelectSheet';

interface AccountProfileViewProps {
  store: StoreRecord;
  lang: Language;
  session: Session | null;
  onStoreUpdated: (updated: StoreRecord) => void;
  onSignOut: () => void;
  onErrorToast?: (title: string, message: string) => void;
}

export function AccountProfileView({
  store,
  lang,
  session,
  onStoreUpdated,
  onSignOut,
  onErrorToast,
}: AccountProfileViewProps) {
  const authUser = session?.user ?? null;
  const hasAuthSession = Boolean(authUser);
  const brandColor = store.primary_color || '#F85606';
  const brandContrast = getContrastTextColor(brandColor);

  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [avatarUrl, setAvatarUrl] = useState<string>(store.owner_avatar_url || '');
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const [ownerName, setOwnerName] = useState<string>(store.owner_name || '');
  const [ownerEmail, setOwnerEmail] = useState<string>(
    store.owner_email || authUser?.email || ''
  );
  const [ownerPhone, setOwnerPhone] = useState<string>(
    store.owner_phone || authUser?.phone || ''
  );
  const [ownerAltPhone, setOwnerAltPhone] = useState<string>(store.owner_alt_phone || '');

  const [ownerDivision, setOwnerDivision] = useState<string>(store.owner_division || '');
  const [ownerDistrict, setOwnerDistrict] = useState<string>(store.owner_district || '');
  const [ownerAddress, setOwnerAddress] = useState<string>(store.owner_address || '');

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [emailVerificationNotice, setEmailVerificationNotice] = useState<string | null>(null);

  // Security & Password state (never persisted to stores or localStorage)
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [sendingResetEmail, setSendingResetEmail] = useState(false);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [securitySuccess, setSecuritySuccess] = useState<string | null>(null);

  // Sync local form state when switching stores
  useEffect(() => {
    setAvatarUrl(store.owner_avatar_url || '');
    setAvatarLoadFailed(false);
    setOwnerName(store.owner_name || '');
    setOwnerEmail(store.owner_email || authUser?.email || '');
    setOwnerPhone(store.owner_phone || authUser?.phone || '');
    setOwnerAltPhone(store.owner_alt_phone || '');
    setOwnerDivision(store.owner_division || '');
    setOwnerDistrict(store.owner_district || '');
    setOwnerAddress(store.owner_address || '');
  }, [store.id]);

  // Verification status derived strictly from active Supabase Auth user
  const isEmailVerified = useMemo(() => {
    if (!authUser) return false;
    const confirmedAt =
      authUser.email_confirmed_at ||
      (authUser as { confirmed_at?: string | null }).confirmed_at;
    if (!confirmedAt) return false;
    const cleanInput = ownerEmail.trim().toLowerCase();
    const cleanAuth = (authUser.email || '').trim().toLowerCase();
    return Boolean(cleanInput && cleanAuth && cleanInput === cleanAuth);
  }, [authUser, ownerEmail]);

  const isPhoneVerified = useMemo(() => {
    if (!authUser || !authUser.phone_confirmed_at) return false;
    const cleanInput = normalizePhoneDigits(ownerPhone);
    const cleanAuth = normalizePhoneDigits(authUser.phone || '');
    return Boolean(cleanInput && cleanAuth && cleanInput === cleanAuth);
  }, [authUser, ownerPhone]);

  // Division & District WhiteSelectSheet options
  const divisionOptions: WhiteSelectOption[] = useMemo(
    () =>
      BD_LOCATIONS.map((div) => ({
        value: div.name,
        label: div.name,
        description:
          lang === 'bn'
            ? `${div.districts.length}টি জেলা`
            : `${div.districts.length} districts`,
      })),
    [lang]
  );

  const districtOptions: WhiteSelectOption[] = useMemo(() => {
    if (ownerDivision) {
      const divObj = BD_LOCATIONS.find(
        (d) => d.name.toLowerCase() === ownerDivision.trim().toLowerCase()
      );
      if (divObj) {
        return divObj.districts.map((dist) => ({
          value: dist.name,
          label: dist.name,
        }));
      }
    }
    return BD_LOCATIONS.flatMap((div) =>
      div.districts.map((dist) => ({
        value: dist.name,
        label: dist.name,
        meta: div.name,
      }))
    );
  }, [ownerDivision]);

  const handleDivisionChange = (nextDiv: string) => {
    setOwnerDivision(nextDiv);
    setProfileSuccess(null);
    const divObj = BD_LOCATIONS.find((d) => d.name === nextDiv);
    if (divObj && ownerDistrict) {
      const stillValid = divObj.districts.some((dist) => dist.name === ownerDistrict);
      if (!stillValid) setOwnerDistrict('');
    }
  };

  const handleDistrictChange = (nextDist: string) => {
    setOwnerDistrict(nextDist);
    setProfileSuccess(null);
    if (!ownerDivision) {
      const parentDiv = BD_LOCATIONS.find((div) =>
        div.districts.some((dist) => dist.name === nextDist)
      );
      if (parentDiv) setOwnerDivision(parentDiv.name);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProfileError(null);
    setProfileSuccess(null);
    setAvatarBusy(true);
    const previousAvatarUrl = avatarUrl.trim();

    try {
      const compressed = await compressImageToWebP(file, {
        maxWidth: 512,
        maxHeight: 512,
        targetMaxKB: 75,
        initialQuality: 0.78,
      });
      const uploaded = await uploadOrEncodeWebP(compressed, store.id, 'avatars');

      const updated = await updateSellerStore(store.id, {
        owner_avatar_url: uploaded.url,
      });
      onStoreUpdated(updated);
      setAvatarLoadFailed(false);
      setAvatarUrl(updated.owner_avatar_url || uploaded.url);

      if (previousAvatarUrl && previousAvatarUrl !== uploaded.url) {
        await deleteStorageFilesByUrls([previousAvatarUrl]).catch(() => {});
      }

      setProfileSuccess(
        lang === 'bn'
          ? 'প্রোফাইল ছবি সফলভাবে আপডেট হয়েছে।'
          : 'Profile photo updated.'
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setProfileError(msg);
      onErrorToast?.(
        lang === 'bn' ? 'ছবি আপলোড ব্যর্থ হয়েছে' : 'Avatar Upload Failed',
        msg
      );
    } finally {
      setAvatarBusy(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    const previousAvatarUrl = avatarUrl.trim();
    if (!previousAvatarUrl) return;

    setProfileError(null);
    setProfileSuccess(null);
    setAvatarBusy(true);

    try {
      const updated = await updateSellerStore(store.id, {
        owner_avatar_url: null,
      });
      onStoreUpdated(updated);
      setAvatarUrl('');
      setAvatarLoadFailed(false);

      await deleteStorageFilesByUrls([previousAvatarUrl]).catch(() => {});

      setProfileSuccess(
        lang === 'bn' ? 'প্রোফাইল ছবি মুছে ফেলা হয়েছে।' : 'Profile photo removed.'
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setProfileError(msg);
      onErrorToast?.(
        lang === 'bn' ? 'ছবি মুছতে সমস্যা হয়েছে' : 'Could Not Remove Avatar',
        msg
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setEmailVerificationNotice(null);

    const cleanName = ownerName.trim();
    const cleanEmail = ownerEmail.trim();
    const cleanPhone = ownerPhone.trim();
    const cleanAltPhone = ownerAltPhone.trim();
    const cleanDivision = ownerDivision.trim();
    const cleanDistrict = ownerDistrict.trim();
    const cleanAddress = ownerAddress.trim();

    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setProfileError(
        lang === 'bn'
          ? 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।'
          : 'Please enter a valid email address.'
      );
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await updateSellerStore(store.id, {
        owner_avatar_url: avatarUrl.trim() || null,
        owner_name: cleanName || null,
        owner_email: cleanEmail || null,
        owner_phone: cleanPhone || null,
        owner_alt_phone: cleanAltPhone || null,
        owner_division: cleanDivision || null,
        owner_district: cleanDistrict || null,
        owner_address: cleanAddress || null,
      });
      onStoreUpdated(updated);

      const authEmailChanged =
        Boolean(authUser) &&
        Boolean(cleanEmail) &&
        cleanEmail.toLowerCase() !== (authUser?.email || '').trim().toLowerCase();

      if (authEmailChanged) {
        const { error: authErr } = await supabase.auth.updateUser({
          email: cleanEmail,
        });
        if (authErr) {
          throw authErr;
        }
        setEmailVerificationNotice(
          lang === 'bn'
            ? `"${cleanEmail}" ঠিকানায় একটি কনফার্মেশন ইমেইল পাঠানো হয়েছে। ইমেইল পরিবর্তন নিশ্চিত করতে অনুগ্রহ করে ইনবক্সের লিংকে ক্লিক করুন।`
            : `A confirmation link has been sent to ${cleanEmail}. Please open your inbox and confirm to verify the new email address.`
        );
      }

      setProfileSuccess(
        lang === 'bn'
          ? 'আপনার ব্যক্তিগত প্রোফাইল তথ্য সফলভাবে সংরক্ষণ করা হয়েছে।'
          : 'Your private owner profile has been saved.'
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setProfileError(msg);
      onErrorToast?.(
        lang === 'bn' ? 'প্রোফাইল সংরক্ষণ ব্যর্থ হয়েছে' : 'Profile Save Failed',
        msg
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityError(null);
    setSecuritySuccess(null);

    if (!hasAuthSession) {
      setSecurityError(
        lang === 'bn'
          ? 'পাসওয়ার্ড পরিবর্তন করতে Supabase Auth ইমেইল/পাসওয়ার্ড অ্যাকাউন্ট দিয়ে লগইন থাকা প্রয়োজন।'
          : 'Password changes require an active Supabase Auth email/password sign-in session.'
      );
      return;
    }

    if (newPassword.length < 8) {
      setSecurityError(
        lang === 'bn'
          ? 'নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।'
          : 'New password must be at least 8 characters long.'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setSecurityError(
        lang === 'bn'
          ? 'নতুন পাসওয়ার্ড ও কনফার্ম পাসওয়ার্ড মিলছে না।'
          : 'New password and confirmation password do not match.'
      );
      return;
    }

    setUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) throw error;

      setNewPassword('');
      setConfirmPassword('');
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setSecuritySuccess(
        lang === 'bn'
          ? 'আপনার অ্যাকাউন্টের পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।'
          : 'Your account password has been updated.'
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setSecurityError(msg);
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleSendResetEmail = async () => {
    setSecurityError(null);
    setSecuritySuccess(null);

    if (!hasAuthSession) {
      setSecurityError(
        lang === 'bn'
          ? 'পাসওয়ার্ড রিসেট ইমেইল পাঠাতে Supabase Auth অ্যাকাউন্টে লগইন থাকা প্রয়োজন।'
          : 'Sending a password reset email requires an active Supabase Auth account session.'
      );
      return;
    }

    const targetEmail = (authUser?.email || ownerEmail || '').trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setSecurityError(
        lang === 'bn'
          ? 'পাসওয়ার্ড রিসেট লিংক পাঠানোর জন্য একটি সঠিক ইমেইল ঠিকানা প্রয়োজন।'
          : 'A valid email address is required to send a password reset email.'
      );
      return;
    }

    setSendingResetEmail(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      });
      if (error) throw error;

      setSecuritySuccess(
        lang === 'bn'
          ? `"${targetEmail}" ইমেইলে পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। অনুগ্রহ করে ইনবক্স চেক করুন।`
          : `Password reset email sent to ${targetEmail}. Please check your inbox.`
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setSecurityError(msg);
    } finally {
      setSendingResetEmail(false);
    }
  };

  const avatarInitials = useMemo(() => {
    const source = (ownerName || store.name || 'V').trim();
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  }, [ownerName, store.name]);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Page Title & Private Isolation Note */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: hexToRgba(brandColor, 0.12),
            color: brandColor,
          }}
        >
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="min-w-0 space-y-1">
          <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {lang === 'bn' ? 'আমার অ্যাকাউন্ট ও প্রোফাইল' : 'Account & Profile'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {lang === 'bn'
              ? 'এটি আপনার ব্যক্তিগত ও গোপন মালিক প্রোফাইল। এখানকার কোনো তথ্য আপনার পাবলিক অনলাইন দোকান বা কাস্টমারের কাছে দেখানো হবে না।'
              : 'Private seller account details for your workspace only. None of this information is ever displayed on your public storefront or shown to customers.'}
          </p>
        </div>
      </div>

      {/* Feedback Alerts */}
      {profileError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{profileError}</span>
        </div>
      )}

      {emailVerificationNotice && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 flex items-start gap-2.5 text-sm text-amber-900 dark:text-amber-200">
          <Mail className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>{emailVerificationNotice}</span>
        </div>
      )}

      {profileSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/70 flex items-start gap-2.5 text-sm text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{profileSuccess}</span>
        </div>
      )}

      <form onSubmit={handleSaveProfile} className="space-y-5">
        {/* 1. Owner Avatar Card */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'প্রোফাইল ছবি (অ্যাভাটার)' : 'Owner Avatar'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'bn'
                  ? 'বর্গাকার ছবি স্বয়ংক্রিয়ভাবে অপ্টিমাইজ হয়ে সংরক্ষিত হবে'
                  : 'Square photo automatically compressed to WebP (512×512)'}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div
              className="w-20 h-20 rounded-2xl border border-slate-200 overflow-hidden flex items-center justify-center shrink-0 relative bg-slate-50"
              style={
                !avatarUrl || avatarLoadFailed
                  ? { backgroundColor: brandColor, color: brandContrast }
                  : undefined
              }
            >
              {avatarUrl && !avatarLoadFailed ? (
                <img
                  src={avatarUrl}
                  alt={ownerName || 'Owner avatar'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarLoadFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-display text-xl font-bold tracking-tight">
                  {avatarInitials}
                </span>
              )}
              {avatarBusy && (
                <div className="absolute inset-0 bg-slate-950/50 flex items-center justify-center text-white">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => avatarInputRef.current?.click()}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                <Camera className="w-4 h-4 text-slate-600" />
                <span>
                  {avatarUrl
                    ? lang === 'bn'
                      ? 'ছবি পরিবর্তন করুন'
                      : 'Replace Photo'
                    : lang === 'bn'
                      ? 'ছবি আপলোড করুন'
                      : 'Upload Photo'}
                </span>
              </button>

              {avatarUrl && (
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={handleRemoveAvatar}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'মুছে ফেলুন' : 'Remove'}</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 2. Personal Contact Card */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'ব্যক্তিগত যোগাযোগের তথ্য' : 'Personal Contact'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'মালিকের নাম, ভেরিফাইড ইমেইল ও ব্যক্তিগত মোবাইল নম্বর'
                  : 'Owner name, verified email, and private phone numbers'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full Name */}
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="owner-full-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn' ? 'পুরো নাম (Full Name)' : 'Full Name'}
              </label>
              <input
                id="owner-full-name"
                type="text"
                value={ownerName}
                onChange={(e) => {
                  setOwnerName(e.target.value);
                  setProfileSuccess(null);
                }}
                placeholder={lang === 'bn' ? 'যেমন: মো. আরিফুল ইসলাম' : 'e.g., Md. Ariful Islam'}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400"
              />
            </div>

            {/* Email Address + Status Badge */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="owner-email" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn' ? 'ইমেইল ঠিকানা' : 'Email Address'}
                </label>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                    isEmailVerified
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {isEmailVerified ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <AlertCircle className="w-3 h-3" />
                  )}
                  <span>
                    {isEmailVerified
                      ? lang === 'bn'
                        ? 'ভেরিফাইড'
                        : 'Verified'
                      : lang === 'bn'
                        ? 'ভেরিফাইড নয়'
                        : 'Not Verified'}
                  </span>
                </span>
              </div>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="owner-email"
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => {
                    setOwnerEmail(e.target.value);
                    setProfileSuccess(null);
                  }}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400"
                />
              </div>
            </div>

            {/* Mobile Number + Status Badge */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="owner-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'}
                </label>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                    isPhoneVerified
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {isPhoneVerified ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <AlertCircle className="w-3 h-3" />
                  )}
                  <span>
                    {isPhoneVerified
                      ? lang === 'bn'
                        ? 'ভেরিফাইড'
                        : 'Verified'
                      : lang === 'bn'
                        ? 'ভেরিফাইড নয়'
                        : 'Not Verified'}
                  </span>
                </span>
              </div>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="owner-phone"
                  type="tel"
                  value={ownerPhone}
                  onChange={(e) => {
                    setOwnerPhone(e.target.value);
                    setProfileSuccess(null);
                  }}
                  placeholder="01XXXXXXXXX"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400 font-mono"
                />
              </div>
            </div>

            {/* Alternative / Emergency Phone (optional) */}
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="owner-alt-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn'
                  ? 'বিকল্প / জরুরি মোবাইল নম্বর (ঐচ্ছিক)'
                  : 'Alternative / Emergency Phone (Optional)'}
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="owner-alt-phone"
                  type="tel"
                  value={ownerAltPhone}
                  onChange={(e) => {
                    setOwnerAltPhone(e.target.value);
                    setProfileSuccess(null);
                  }}
                  placeholder={lang === 'bn' ? 'যেমন: 01XXXXXXXXX' : 'e.g., 01XXXXXXXXX'}
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400 font-mono"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 3. Personal Address Card */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'ব্যক্তিগত ঠিকানা' : 'Personal Address'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'আপনার বিভাগ, জেলা ও ব্যক্তিগত ঠিকানা (কাস্টমারকে দেখানো হবে না)'
                  : 'Your division, district, and private residential address'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Division (WhiteSelectSheet) */}
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn' ? 'বিভাগ (Division)' : 'Division'}
              </label>
              <WhiteSelectSheet
                value={ownerDivision}
                options={divisionOptions}
                onChange={handleDivisionChange}
                title={lang === 'bn' ? 'বিভাগ নির্বাচন করুন' : 'Select Division'}
                placeholder={lang === 'bn' ? 'বিভাগ বাছাই করুন' : 'Select division'}
                searchPlaceholder={lang === 'bn' ? 'বিভাগ খুঁজুন...' : 'Search division...'}
                lang={lang}
                ariaLabel={lang === 'bn' ? 'বিভাগ' : 'Division'}
              />
            </div>

            {/* District (WhiteSelectSheet) */}
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn' ? 'জেলা (District)' : 'District'}
              </label>
              <WhiteSelectSheet
                value={ownerDistrict}
                options={districtOptions}
                onChange={handleDistrictChange}
                title={lang === 'bn' ? 'জেলা নির্বাচন করুন' : 'Select District'}
                placeholder={lang === 'bn' ? 'জেলা বাছাই করুন' : 'Select district'}
                searchPlaceholder={lang === 'bn' ? 'জেলা খুঁজুন...' : 'Search district...'}
                searchable
                lang={lang}
                ariaLabel={lang === 'bn' ? 'জেলা' : 'District'}
              />
            </div>

            {/* Full Personal Address */}
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="owner-address" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn' ? 'সম্পূর্ণ ব্যক্তিগত ঠিকানা' : 'Full Personal Address'}
              </label>
              <textarea
                id="owner-address"
                rows={3}
                value={ownerAddress}
                onChange={(e) => {
                  setOwnerAddress(e.target.value);
                  setProfileSuccess(null);
                }}
                placeholder={
                  lang === 'bn'
                    ? 'বাসা নম্বর, রোড, এলাকা / থানা...'
                    : 'House/Holding no., road, area / upazila...'
                }
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400 resize-y"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              style={{
                backgroundColor: brandColor,
                color: brandContrast,
              }}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold shadow-xs hover:brightness-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
            >
              {savingProfile ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>
                {savingProfile
                  ? lang === 'bn'
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving Profile...'
                  : lang === 'bn'
                    ? 'প্রোফাইল সংরক্ষণ করুন'
                    : 'Save Profile'}
              </span>
            </button>
          </div>
        </section>
      </form>

      {/* 4. Security & Password Card (Real Supabase Auth Only) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'নিরাপত্তা ও পাসওয়ার্ড' : 'Security & Password'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'সরাসরি Supabase Auth-এর মাধ্যমে পাসওয়ার্ড ও সেশন পরিচালনা করুন'
                  : 'Managed exclusively through Supabase Auth — passwords are never stored in the store database'}
              </p>
            </div>
          </div>

          {hasAuthSession && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সাইন আউট' : 'Sign Out'}</span>
            </button>
          )}
        </div>

        {!hasAuthSession && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              {lang === 'bn'
                ? 'বর্তমানে কোনো সক্রিয় Supabase Auth ইমেইল/পাসওয়ার্ড সেশন নেই (যেমন: ডেমো/ওয়ার্কস্পেস মোড)। পাসওয়ার্ড পরিবর্তন বা রিসেট ইমেইল পাঠাতে আপনার Supabase Auth অ্যাকাউন্ট দিয়ে সাইন ইন থাকতে হবে।'
                : 'No active Supabase Auth email/password session is currently signed in. Password updates, email verification changes, and password reset emails require signing in with a Supabase Auth account.'}
            </span>
          </div>
        )}

        {securityError && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{securityError}</span>
          </div>
        )}

        {securitySuccess && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/70 flex items-start gap-2.5 text-sm text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{securitySuccess}</span>
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* New Password */}
            <div className="space-y-1.5">
              <label htmlFor="owner-new-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn' ? 'নতুন পাসওয়ার্ড (সর্বনিম্ন ৮ অক্ষর)' : 'New Password (min 8 chars)'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="owner-new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setSecurityError(null);
                  }}
                  minLength={8}
                  autoComplete="new-password"
                  disabled={!hasAuthSession || updatingPassword}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400 disabled:bg-slate-50 dark:disabled:bg-slate-900 disabled:text-slate-400 dark:disabled:text-slate-600"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  disabled={!hasAuthSession}
                  aria-label={
                    showNewPassword
                      ? lang === 'bn'
                        ? 'পাসওয়ার্ড লুকান'
                        : 'Hide password'
                      : lang === 'bn'
                        ? 'পাসওয়ার্ড দেখুন'
                        : 'Show password'
                  }
                  className="w-9 h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 rounded-lg absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer disabled:opacity-40"
                >
                  {showNewPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Confirm Password */}
            <div className="space-y-1.5">
              <label
                htmlFor="owner-confirm-password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {lang === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="owner-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setSecurityError(null);
                  }}
                  minLength={8}
                  autoComplete="new-password"
                  disabled={!hasAuthSession || updatingPassword}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400 disabled:bg-slate-50 dark:disabled:bg-slate-900 disabled:text-slate-400 dark:disabled:text-slate-600"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  disabled={!hasAuthSession}
                  aria-label={
                    showConfirmPassword
                      ? lang === 'bn'
                        ? 'পাসওয়ার্ড লুকান'
                        : 'Hide password'
                      : lang === 'bn'
                        ? 'পাসওয়ার্ড দেখুন'
                        : 'Show password'
                  }
                  className="w-9 h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 rounded-lg absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer disabled:opacity-40"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              disabled={!hasAuthSession || sendingResetEmail}
              onClick={handleSendResetEmail}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {sendingResetEmail ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Mail className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              )}
              <span>
                {sendingResetEmail
                  ? lang === 'bn'
                    ? 'ইমেইল পাঠানো হচ্ছে...'
                    : 'Sending Reset Email...'
                  : lang === 'bn'
                    ? 'পাসওয়ার্ড রিসেট ইমেইল পাঠান'
                    : 'Send Password Reset Email'}
              </span>
            </button>

            <button
              type="submit"
              disabled={!hasAuthSession || updatingPassword}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {updatingPassword ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              <span>
                {updatingPassword
                  ? lang === 'bn'
                    ? 'আপডেট হচ্ছে...'
                    : 'Updating...'
                  : lang === 'bn'
                    ? 'পাসওয়ার্ড পরিবর্তন করুন'
                    : 'Change Password'}
              </span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
