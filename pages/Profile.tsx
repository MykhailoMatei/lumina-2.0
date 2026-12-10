import React, { useState, useRef, useEffect } from 'react';
import { useApp, THEMES } from '../context/AppContext';
import { ThemeColor, AppLanguage } from '../types';
import { 
    User, Palette, Moon, Globe, Trash2, Shield, Settings, 
    Check, Lock, X, Move, ZoomIn, Camera,
    ShieldCheck, Loader2, Cloud, CloudOff, Link2, LogOut, ArrowRight,
    RefreshCw, BellRing, Clock, Key, ShieldAlert, Smartphone, Zap, Info, Activity, Database, Sparkles,
    Download, FileText, ChevronRight
} from 'lucide-react';
import { uploadImage } from '../services/storageService';
import { AuthModal } from '../components/AuthModal';
import { PrivacyPolicy } from '../components/PrivacyPolicy';
import { requestNotificationPermission, sendSystemNotification, subscribeToPush, triggerBackendTestNudge, syncPushSubscriptionSchedule } from '../services/notificationService';

const LANGUAGES: AppLanguage[] = ['English', 'French', 'German', 'Ukrainian', 'Spanish'];
const AVATARS = ['🌱', '🌿', '🌳', '🚀', '🧠', '✨', '🧘', '🔥', '💎', '🌊', '☀️', '🌕'];

export const Profile: React.FC = () => {
    const { 
        name, avatar, theme, themeColor, language, themeClasses, 
        securitySettings, syncStatus, user, notificationSettings, aiConsentGranted,
        updateUserPreferences, deleteAccount, t, setPinCode, 
        syncWithCloud, signOut, triggerNotification, dashboardLayout,
        exportData, exportJournalMarkdown
    } = useApp();

    const fileInputRef = useRef<HTMLInputElement>(null);
    const cropCanvasRef = useRef<HTMLCanvasElement>(null);
    
    const [editingName, setEditingName] = useState(false);
    const [tempName, setTempName] = useState(name);
    const [showAuth, setShowAuth] = useState(false);
    const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [settingPin, setSettingPin] = useState(false);
    const [pinInput, setPinInput] = useState('');
    const [isTestingPush, setIsTestingPush] = useState(false);
    const [showDiagnostics, setShowDiagnostics] = useState(false);

    const [showCropModal, setShowCropModal] = useState(false);
    const [selectedImgSrc, setSelectedImgSrc] = useState<string | null>(null);
    const [zoom, setZoom] = useState(1);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

    const isImageAvatar = !!(avatar && (avatar.startsWith('data:image') || avatar.startsWith('http')));
    
    const [isStandalone, setIsStandalone] = useState(false);
    const [swActive, setSwActive] = useState(false);
    const [isRetryingSw, setIsRetryingSw] = useState(false);
    const [showConfirmDelete, setShowConfirmDelete] = useState(false);
    const [isDeletingAccount, setIsDeletingAccount] = useState(false);

    /**
     * Mobile SW Detection Logic (Optimized)
     * Check for any existing registration. If it exists, the service worker is active 
     * enough for Push Notifications, even if 'navigator.serviceWorker.controller' is null.
     */
    const checkSwStatus = async () => {
        if ('serviceWorker' in navigator) {
            try {
                const registrations = await navigator.serviceWorker.getRegistrations();
                // If any registrations exist, we consider the system "Ready"
                const hasRegistration = registrations.length > 0;
                setSwActive(hasRegistration);
                return hasRegistration;
            } catch (e) {
                return false;
            }
        }
        return false;
    };

    useEffect(() => {
        const initStatus = () => {
            const isInstalled = 
                window.matchMedia('(display-mode: standalone)').matches || 
                (window.navigator as any).standalone === true ||
                window.location.search.includes('source=pwa');
                
            setIsStandalone(isInstalled);
            checkSwStatus();
        };

        initStatus();

        if ('serviceWorker' in navigator) {
            // Listen for any lifecycle updates
            navigator.serviceWorker.addEventListener('controllerchange', checkSwStatus);
            // Check again after 3 seconds for mobile devices that register late
            setTimeout(checkSwStatus, 3000);
            return () => navigator.serviceWorker.removeEventListener('controllerchange', checkSwStatus);
        }
    }, []);

    const handleRetrySignal = async () => {
        setIsRetryingSw(true);
        if ('serviceWorker' in navigator) {
            try {
                // Explicitly register with relative path
                await navigator.serviceWorker.register('./sw.js', { scope: './' });
                // Small delay to allow browser to process metadata
                await new Promise(resolve => setTimeout(resolve, 2000));
                const active = await checkSwStatus();
                if (active) {
                    triggerNotification("Notifications Ready", "Background service is active.", "achievement");
                } else {
                    triggerNotification("Almost Ready", "Please refresh the app once to finalize notifications.", "reminder");
                }
            } catch (e) {
                triggerNotification("Notice", "Please check your browser notification permissions.", "reminder");
            }
        }
        setIsRetryingSw(false);
    };

    const onMouseDown = (e: React.MouseEvent | React.TouchEvent) => {
        setIsDragging(true);
        const clientX = 'touches' in e ? (e as React.TouchEvent).touches[0].clientX : (e as React.MouseEvent).clientX;
        const clientY = 'touches' in e ? (e as React.TouchEvent).touches[0].clientY : (e as React.MouseEvent).clientY;
        setDragStart({ x: clientX - offset.x, y: clientY - offset.y });
    };

    const onMouseMove = (e: React.MouseEvent | React.TouchEvent) => {
        if (!isDragging) return;
        const clientX = 'touches' in e ? (e as React.TouchEvent).touches[0].clientX : (e as React.MouseEvent).clientX;
        const clientY = 'touches' in e ? (e as React.TouchEvent).touches[0].clientY : (e as React.MouseEvent).clientY;
        setOffset({
            x: clientX - dragStart.x,
            y: clientY - dragStart.y
        });
    };

    const handleEnableNotifications = async () => {
        const currentlyEnabled = !!notificationSettings?.enabled;

        if (currentlyEnabled) {
            updateUserPreferences({ notificationSettings: { ...notificationSettings, enabled: false } });
            triggerNotification("Reminders Paused", "Daily habit notifications are turned off.", "reminder");
            return;
        }

        if (!user) {
            triggerNotification("Account Required", "Sign in below to enable notifications.", "reminder");
            setShowAuth(true);
            return;
        }

        // Final SW verify (mobile friendly)
        const swReady = await checkSwStatus();
        if (!swReady) {
             // One last attempt to wait for it
             const registrations = await navigator.serviceWorker.getRegistrations();
             if (registrations.length === 0) {
                triggerNotification("Service Starting", "Service worker initializing. Tap 'Start Service' in system status if needed.", "reminder");
                return;
             }
        }

        const permissionState = await requestNotificationPermission();
        
        if (permissionState === 'unsupported') {
            const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
            if (isIOS && !isStandalone) {
                triggerNotification("iOS Notice", "On iPhone, tap Share then 'Add to Home Screen' to enable notifications.", "reminder");
            } else {
                triggerNotification("Unsupported", "Your browser does not support the Push API.", "reminder");
            }
            return;
        }

        if (permissionState === 'denied') {
            triggerNotification("Permission Denied", "Please enable notifications in your browser settings.", "reminder");
            return;
        }

        if (permissionState === 'granted') {
   const sub = await subscribeToPush(user.id, notificationSettings?.routineTimeline);
            if (sub && !('error' in sub)) {
                updateUserPreferences({ notificationSettings: { ...notificationSettings, enabled: true } });
                triggerNotification("Reminders Active ✨", "You'll receive reminders for your daily habits.", "achievement");
                await sendSystemNotification("Reminders Active", { body: "You will now receive scheduled reminders for your habits." });
            } else {
                const reason = sub && 'error' in sub ? sub.error : 'Unknown failure';
                triggerNotification("Connection Error", `Could not establish push link: ${reason}`, "reminder");
            }
        }
    };

    const handleTestPush = async () => {
        const hasNotificationApi = typeof window !== 'undefined' && 'Notification' in window;
        const isPermitted = hasNotificationApi && Notification.permission === 'granted';
        if (isTestingPush) return;
        setIsTestingPush(true);
        if ('vibrate' in navigator) navigator.vibrate(50);

        if (!isPermitted) {
            triggerNotification("Permission Needed", hasNotificationApi ? "Allow notifications first." : "Notifications not supported on this browser.", "reminder");
            setIsTestingPush(false);
            return;
        }

        await sendSystemNotification("Test Reminder", {
            body: "Notifications are working properly on this device.",
            tag: 'test-push'
        });

        if (user) {
            await triggerBackendTestNudge();
        }
        
        setTimeout(() => setIsTestingPush(false), 2000);
    };

    const updateTimelineTime = (phase: 'Morning' | 'Afternoon' | 'Evening', time: string) => {
        if (!notificationSettings) return;
        const updatedTimeline = { ...notificationSettings.routineTimeline, [phase]: time };
        updateUserPreferences({
            notificationSettings: {
                ...notificationSettings,
                routineTimeline: updatedTimeline
            }
        });
        if (user) {
            syncPushSubscriptionSchedule(user.id, updatedTimeline);
        }
    };

    const handleSavePin = async () => {
        if (pinInput.length === 4) {
            await setPinCode(pinInput);
            setSettingPin(false);
            setPinInput('');
            triggerNotification("PIN Saved", "Screen privacy lock is now active.", "achievement");
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = () => {
                setSelectedImgSrc(reader.result as string);
                setZoom(1);
                setOffset({ x: 0, y: 0 });
                setShowCropModal(true);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleSaveCroppedImage = async () => {
        if (!selectedImgSrc || !cropCanvasRef.current) return;
        setIsUploading(true);
        const canvas = cropCanvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const img = new Image();
        img.onload = async () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const size = 400;
            canvas.width = size;
            canvas.height = size;
            const previewWidth = 216;
            const scaleRatio = size / previewWidth;
            const imgAspect = img.width / img.height;
            let drawW, drawH;
            if (imgAspect > 1) {
                drawH = size * zoom;
                drawW = drawH * imgAspect;
            } else {
                drawW = size * zoom;
                drawH = drawW / imgAspect;
            }
            const x = (size - drawW) / 2 + (offset.x * scaleRatio);
            const y = (size - drawH) / 2 + (offset.y * scaleRatio);
            ctx.drawImage(img, x, y, drawW, drawH);
            const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
            if (user) {
                const cloudUrl = await uploadImage('avatars', `${user.id}/avatar`, croppedDataUrl);
                if (cloudUrl) {
                    const cacheBusted = cloudUrl.includes('?') ? `${cloudUrl}&v=${Date.now()}` : `${cloudUrl}?v=${Date.now()}`;
                    updateUserPreferences({ avatar: cacheBusted });
                } else {
                    updateUserPreferences({ avatar: croppedDataUrl });
                }
            } else {
                updateUserPreferences({ avatar: croppedDataUrl });
            }
            setIsUploading(false);
            setShowCropModal(false);
            setSelectedImgSrc(null);
        };
        img.src = selectedImgSrc;
    };

    const renderToggle = (active: boolean, onToggle: () => void, label: string, icon?: React.ReactNode, subLabel?: string) => {
        return (
            <div className="flex items-center justify-between p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 transition-all hover:bg-slate-50">
                <div className="flex items-center gap-3.5 flex-1 min-w-0">
                    {icon && <div className={`w-9 h-9 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center shrink-0 ${active ? themeClasses?.text || 'text-indigo-600' : 'text-slate-400'}`}>{icon}</div>}
                    <div className="flex flex-col min-w-0">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">{label}</span>
                        {subLabel && (
                            <span className="text-xs font-normal text-slate-400 mt-0.5">
                                {subLabel}
                            </span>
                        )}
                    </div>
                </div>
                <button onClick={onToggle} className={`relative w-9 h-5 rounded-full transition-all duration-300 shrink-0 ml-4 ${active ? (themeClasses?.primary || 'bg-indigo-600') : 'bg-slate-200 dark:bg-slate-700'}`}>
                    <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-all ${active ? 'right-0.5' : 'left-0.5'}`} />
                </button>
            </div>
        );
    };

    const getNotificationStatus = () => {
        if (!('Notification' in window)) return "API Unsupported";
        if (Notification.permission === 'denied') return "Blocked by Browser";
        if (!user) return "Login Required";
        if (!swActive) return "System Syncing...";
        return notificationSettings?.enabled ? "Active Channel" : "Ready to Link";
    };

    return (
        <div className="pb-40 space-y-6 animate-in fade-in duration-500 max-w-full overflow-x-hidden">
            <header className="px-1 pt-2 flex justify-between items-center">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">{t('profile')}</h1>
                <button 
                    onClick={() => setShowDiagnostics(!showDiagnostics)}
                    className="p-2 bg-white dark:bg-slate-900 rounded-xl text-slate-400 hover:text-slate-600 transition-colors border border-slate-100 dark:border-slate-800"
                >
                    <Activity size={18} />
                </button>
            </header>

            {showDiagnostics && (
                <div className="bg-slate-900 text-emerald-400 p-6 rounded-[2rem] font-mono text-[10px] space-y-2 animate-in slide-in-from-top-4">
                    <div className="flex justify-between border-b border-white/10 pb-1 mb-2">
                        <span className="font-bold text-white uppercase">System Status</span>
                        <X size={14} className="cursor-pointer" onClick={() => setShowDiagnostics(false)} />
                    </div>
                    <div className="flex justify-between"><span>Environment:</span> <span className={isStandalone ? 'text-emerald-400' : 'text-slate-400'}>{isStandalone ? 'INSTALLED APP (PWA)' : 'BROWSER TAB'}</span></div>
                    <div className="flex justify-between items-center">
                        <span>Background Service:</span> 
                        <div className="flex items-center gap-2">
                            <span className={swActive ? 'text-emerald-400' : 'text-amber-400'}>{swActive ? 'ACTIVE' : 'INACTIVE'}</span>
                            <button onClick={handleRetrySignal} disabled={isRetryingSw} className="px-2 py-0.5 bg-white/10 rounded-md text-white hover:bg-white/20 disabled:opacity-50 text-[10px] font-semibold uppercase">
                                {isRetryingSw ? 'STARTING...' : 'START SERVICE'}
                            </button>
                        </div>
                    </div>
                    <div className="flex justify-between"><span>Notifications:</span> <span className={(typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') ? 'text-emerald-400' : 'text-amber-400'}>{(typeof window !== 'undefined' && 'Notification' in window) ? Notification.permission.toUpperCase() : 'UNSUPPORTED'}</span></div>
                    <div className="flex justify-between"><span>Cloud Sync:</span> <span className={user ? 'text-emerald-400' : 'text-slate-400'}>{user ? 'CONNECTED' : 'LOCAL ONLY'}</span></div>
                    <div className="mt-4 p-3 bg-white/5 rounded-xl text-white/60 leading-relaxed italic">
                        {isStandalone 
                            ? "✓ Service worker active. If notifications are inactive, tap 'Start Service'." 
                            : "ℹ Running in browser tab. Add to Home Screen for background notifications."}
                    </div>
                </div>
            )}

            {/* IDENTITY CARD */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-6">
                <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                        <User size={14} className={`shrink-0 ${themeClasses?.text || 'text-indigo-600'}`} />
                        <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider leading-none">{t('identity')}</h2>
                    </div>
                    <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
                </div>
                
                <div className="flex gap-5 sm:gap-6 items-center">
                    <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-3xl border border-slate-100 dark:border-slate-700 shrink-0 overflow-hidden relative group transition-transform active:scale-95"
                    >
                        {isImageAvatar ? <img src={avatar} className="w-full h-full object-cover" alt={name} /> : avatar}
                        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Camera size={14} className="text-white" />
                        </div>
                    </button>
                    <div className="flex-1 space-y-1 min-w-0">
                        {editingName ? (
                            <div className="flex items-center gap-2">
                                <input 
                                    autoFocus
                                    maxLength={20}
                                    value={tempName} 
                                    onChange={e => setTempName(e.target.value)} 
                                    className={`bg-slate-50 dark:bg-slate-800 border-b ${themeClasses?.border || 'border-indigo-100'} outline-none px-1 py-0.5 text-slate-800 dark:text-slate-100 w-full font-bold text-lg tracking-tight`} 
                                />
                                <button onClick={() => { updateUserPreferences({ name: tempName }); setEditingName(false); }} className="text-emerald-500 shrink-0"><Check size={18} strokeWidth={3}/></button>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2.5 min-w-0 h-8">
                                <h3 className="text-xl font-bold text-slate-800 dark:text-white tracking-tight truncate leading-none flex items-center">{name}</h3>
                                <button onClick={() => setEditingName(true)} className={`${themeClasses?.text || 'text-indigo-600'} text-xs font-semibold uppercase tracking-wider hover:underline shrink-0 leading-none inline-flex items-center mt-0.5`}>{t('edit')}</button>
                            </div>
                        )}
                        <p className="text-xs text-slate-400 font-medium truncate leading-none pt-0.5">{t('growth_traveler')}</p>
                    </div>
                </div>

                <div className="space-y-2.5 pt-1">
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider ml-1">{t('choose_avatar')}</p>
                    <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x py-2 -mx-6 px-6">
                        {AVATARS.map(av => (
                            <button 
                                key={av} 
                                onClick={() => updateUserPreferences({ avatar: av })}
                                className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-lg transition-all snap-center ${avatar === av ? `bg-white dark:bg-slate-800 scale-110 shadow-md ring-2 ${themeClasses?.ring || 'ring-indigo-500'} ring-offset-2 dark:ring-offset-slate-900 z-10` : `bg-slate-50 dark:bg-slate-800/40 opacity-50 hover:opacity-100 border border-slate-100 dark:border-slate-800`}`}
                            >
                                {av}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* NOTIFICATIONS & SYNC */}
            <div className="bg-slate-50/50 dark:bg-slate-800/20 p-6 rounded-3xl border border-slate-100 dark:border-slate-800 space-y-5">
                <div className="flex items-center gap-2">
                    <div className={themeClasses?.text || 'text-indigo-600'}><Smartphone size={14} className="shrink-0" /></div>
                    <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider leading-none">Sync & Notifications</h2>
                </div>

                <div className="space-y-3.5">
                    {renderToggle(
                        !!notificationSettings?.enabled, 
                        handleEnableNotifications, 
                        "Daily Reminders", 
                        <BellRing size={16} />, 
                        getNotificationStatus()
                    )}

                    <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-3.5 shadow-sm">
                        <div className="flex justify-between items-center">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2">
                                <Zap size={14} className="text-amber-500" /> Push Connection
                            </span>
                            <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md ${notificationSettings?.enabled ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                                {notificationSettings?.enabled ? 'Active' : 'Off'}
                            </span>
                        </div>
                        <button 
                            onClick={handleTestPush}
                            disabled={!notificationSettings?.enabled || isTestingPush}
                            className={`w-full py-3 rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm ${notificationSettings?.enabled ? `${themeClasses?.primary || 'bg-indigo-600'} text-white active:scale-95` : 'bg-slate-100 dark:bg-slate-800 text-slate-400 opacity-50 cursor-not-allowed'}`}
                        >
                            {isTestingPush ? <Loader2 size={14} className="animate-spin" /> : <Smartphone size={14} />}
                            {isTestingPush ? 'Sending Test...' : 'Send Test Reminder'}
                        </button>
                    </div>

                    {!isStandalone && (
                         <div className="bg-amber-50/60 dark:bg-amber-950/20 p-4 rounded-2xl border border-amber-100 dark:border-amber-900/30 flex gap-3">
                            <ShieldAlert size={16} className="text-amber-500 shrink-0 mt-0.5" />
                            <div className="text-xs font-normal text-amber-800 dark:text-amber-300 leading-relaxed italic">
                                <strong>Home Screen Tip:</strong> For reliable reminders even when the app is closed, tap Share and select <strong>"Add to Home Screen"</strong>.
                            </div>
                         </div>
                    )}
                </div>
            </div>

            {/* ROUTINE SCHEDULE CARD */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-5">
                <div className="flex items-center gap-2">
                    <div className={themeClasses?.text || 'text-indigo-600'}><Clock size={14} className="shrink-0" /></div>
                    <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider leading-none">Daily Schedule</h2>
                </div>

                <div className="grid grid-cols-1 gap-3">
                    {(['Morning', 'Afternoon', 'Evening'] as const).map(phase => {
                        const currentTime = notificationSettings?.routineTimeline?.[phase] || (phase === 'Morning' ? '08:00' : phase === 'Afternoon' ? '13:00' : '19:00');
                        const presets = phase === 'Morning' 
                            ? ['07:00', '08:00', '09:00'] 
                            : phase === 'Afternoon' 
                            ? ['12:00', '13:00', '14:00'] 
                            : ['18:00', '19:00', '20:00'];

                        return (
                            <div key={phase} className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800 transition-all space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <Clock size={15} className="text-slate-400" />
                                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{phase} Routine</span>
                                    </div>
                                    <input 
                                        type="time"
                                        value={currentTime}
                                        onChange={(e) => updateTimelineTime(phase, e.target.value)}
                                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1 text-xs font-mono font-semibold dark:text-white outline-none focus:border-indigo-500 transition-colors"
                                    />
                                </div>

                                {/* Popular Quick-Set Presets */}
                                <div className="flex items-center gap-1.5 pt-0.5">
                                    <span className="text-[10px] text-slate-400 font-medium mr-1">Quick:</span>
                                    {presets.map(tVal => {
                                        const isPresetActive = currentTime === tVal;
                                        return (
                                            <button
                                                key={tVal}
                                                type="button"
                                                onClick={() => updateTimelineTime(phase, tVal)}
                                                className={`px-2.5 py-1 rounded-xl text-[11px] font-mono font-medium transition-all ${
                                                    isPresetActive
                                                        ? `${themeClasses?.primary || 'bg-indigo-600'} text-white shadow-xs`
                                                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                                                }`}
                                            >
                                                {tVal}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* SETTINGS CARD - ACCENT & LANGUAGE */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-6">
                <div className="flex items-center gap-2">
                    <div className={themeClasses?.text || 'text-indigo-600'}><Settings size={14} className="shrink-0" /></div>
                    <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider leading-none">{t('settings')}</h2>
                </div>

                <div className="space-y-3">
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 ml-1">
                        <Palette size={13} className="shrink-0" />
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t('accent_palette')}</span>
                    </div>
                    <div className="flex flex-wrap gap-3.5 px-1">
                        {(Object.keys(THEMES) as ThemeColor[]).map(color => (
                            <button
                                key={color}
                                onClick={() => updateUserPreferences({ themeColor: color })}
                                className={`w-9 h-9 rounded-full transition-all flex items-center justify-center relative ${THEMES[color].primary} ${themeColor === color ? 'ring-4 ring-offset-2 ring-slate-200 dark:ring-slate-700 scale-110' : 'opacity-40 hover:opacity-100 hover:scale-105'}`}
                            >
                                {themeColor === color && <Check size={15} className="text-white" strokeWidth={3} />}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="space-y-3 border-t border-slate-100 dark:border-slate-800/50 pt-5">
                    <div className="flex flex-col ml-1">
                        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                            <Globe size={13} className="shrink-0" />
                            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t('ai_language_label')}</span>
                        </div>
                        <span className="text-[11px] text-slate-400 mt-0.5">{t('ai_language_desc')}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        {LANGUAGES.map(lang => (
                            <button 
                                key={lang} 
                                onClick={() => updateUserPreferences({ language: lang })} 
                                className={`px-3 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider border transition-all ${language === lang ? `${themeClasses?.primary || 'bg-indigo-600'} text-white border-transparent shadow-sm` : 'bg-slate-50 dark:bg-slate-800/40 border-slate-100 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                            >
                                {lang}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800/50 pt-5 space-y-3.5">
                    {renderToggle(
                        dashboardLayout?.showDailyWisdom !== false,
                        () => {
                            const current = dashboardLayout?.showDailyWisdom !== false;
                            updateUserPreferences({
                                dashboardLayout: {
                                    ...dashboardLayout,
                                    showGrow: dashboardLayout?.showGrow ?? true,
                                    showCommunity: dashboardLayout?.showCommunity ?? false,
                                    showDailyWisdom: !current
                                }
                            });
                        },
                        t('daily_wisdom'),
                        <Sparkles size={16} />,
                        t('daily_wisdom_desc')
                    )}

                    {renderToggle(
                        theme === 'dark',
                        () => updateUserPreferences({ theme: theme === 'dark' ? 'light' : 'dark' }),
                        t('dark_mode'),
                        <Moon size={16} />
                    )}
                </div>
            </div>

            {/* SECURITY & PRIVACY CARD */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-5">
                <div className="flex items-center gap-2">
                    <div className={themeClasses?.text || 'text-indigo-600'}><Shield size={14} className="shrink-0" /></div>
                    <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider leading-none">Privacy & Security</h2>
                </div>

                {renderToggle(
                    !securitySettings?.aiDisabled,
                    () => {
                        const currentDisabled = !!securitySettings?.aiDisabled;
                        updateUserPreferences({
                            securitySettings: {
                                ...securitySettings,
                                aiDisabled: !currentDisabled
                            }
                        });
                        triggerNotification(
                            currentDisabled ? "AI Enabled" : "AI Offline",
                            currentDisabled ? "Lumina AI insights are active." : "Zero external transmission. Lumina is 100% offline.",
                            "achievement"
                        );
                    },
                    "AI Growth Insights",
                    <Sparkles size={16} />,
                    !securitySettings?.aiDisabled ? "Active (Google Gemini)" : "Disabled (Zero cloud transmission)"
                )}

                {renderToggle(
                    !!aiConsentGranted,
                    () => {
                        const next = !aiConsentGranted;
                        updateUserPreferences({ aiConsentGranted: next });
                        triggerNotification(
                            next ? "AI Consent Active" : "AI Reflection Paused",
                            next ? "Gemini will provide supportive takeaways on journal notes." : "Journal entries remain strictly local/unprocessed.",
                            "achievement"
                        );
                    },
                    "Journal Reflection Consent",
                    <Sparkles size={16} />,
                    aiConsentGranted ? "Permitted: Gemini synthesizes entry takeaways" : "Opted out: Entries are never sent to AI"
                )}

                {renderToggle(
                    !!securitySettings?.pinCode,
                    () => {
                        if (securitySettings?.pinCode) setPinCode(null);
                        else setSettingPin(true);
                    },
                    "Screen Privacy Lock",
                    <Lock size={16} />,
                    securitySettings?.pinCode ? 'Enabled (Hashed SHA-256 PIN)' : 'Disabled'
                )}

                {settingPin && (
                    <div className="space-y-3 animate-in slide-in-from-top-4 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 shadow-inner">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">Set 4-Digit Device PIN</label>
                            <button onClick={() => setSettingPin(false)} className="text-slate-400 hover:text-slate-600"><X size={16}/></button>
                        </div>
                        <p className="text-[11px] text-slate-400">A local privacy shield that requires your PIN when opening Lumina.</p>
                        <div className="flex gap-2 sm:gap-3">
                            <input 
                                type="text"
                                inputMode="numeric"
                                pattern="\d{4}"
                                maxLength={4}
                                value={pinInput}
                                onChange={e => setPinInput(e.target.value.replace(/\D/g, ''))}
                                placeholder="••••"
                                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-center text-xl font-bold tracking-[0.25em] dark:text-white outline-none"
                            />
                            <button 
                                onClick={handleSavePin}
                                disabled={pinInput.length !== 4}
                                className={`px-4 sm:px-5 shrink-0 rounded-xl ${themeClasses?.primary || 'bg-indigo-600'} text-white disabled:opacity-30 shadow-md active:scale-95`}
                            >
                                <Check size={18} strokeWidth={3} />
                            </button>
                        </div>
                    </div>
                )}

                <button 
                    type="button"
                    onClick={() => setShowPrivacyPolicy(true)} 
                    className="w-full flex items-center justify-between p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 transition-all hover:bg-slate-50 dark:hover:bg-slate-800/60 shadow-sm"
                >
                    <div className="flex items-center gap-3.5">
                        <div className="w-9 h-9 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-emerald-500 shrink-0">
                            <Shield size={16} />
                        </div>
                        <div className="flex flex-col text-left">
                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">{t('privacy_policy')}</span>
                            <span className="text-xs text-slate-400">GDPR, Local-first data & AI controls</span>
                        </div>
                    </div>
                    <ChevronRight size={16} className="text-slate-400" />
                </button>
            </div>

            {/* DATA PORTABILITY & EXPORT */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-4">
                <div className="flex items-center gap-2">
                    <div className={themeClasses?.text || 'text-indigo-600'}><Database size={14} className="shrink-0" /></div>
                    <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider leading-none">Data Portability & Backup</h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    You have complete ownership of your data. Export your journal to human-readable Markdown for Obsidian/Notion, or download a full JSON backup.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <button
                        type="button"
                        onClick={exportJournalMarkdown}
                        className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-all shadow-sm active:scale-95"
                    >
                        <FileText size={14} />
                        <span>Export Journal (.md)</span>
                    </button>
                    <button
                        type="button"
                        onClick={exportData}
                        className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-all shadow-sm active:scale-95"
                    >
                        <Download size={14} />
                        <span>Full Backup (.json)</span>
                    </button>
                </div>
            </div>

            {/* ACCOUNT & CLOUD SYNC CARD */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 relative overflow-hidden group">
                <div className={`absolute top-0 right-0 w-48 h-48 ${themeClasses?.primary || 'bg-indigo-600'} opacity-5 rounded-full blur-[80px] -mr-24 -mt-24 transition-transform duration-1000 group-hover:scale-110`} />
                
                <div className="relative z-10">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3.5">
                            <div className={`w-12 h-12 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 flex items-center justify-center ${syncStatus?.status === 'pending' ? 'animate-pulse' : ''}`}>
                                {user ? <Cloud size={22} className="text-emerald-500" /> : <CloudOff size={22} className="text-slate-400" />}
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-sm font-semibold uppercase text-slate-800 dark:text-white tracking-wider truncate">Account & Sync</h2>
                                <p className="text-xs font-normal text-slate-400 truncate">{user ? 'Connected & Synchronized' : 'Saved Locally on this Device'}</p>
                            </div>
                        </div>
                        {user && (
                            <button onClick={syncWithCloud} disabled={syncStatus?.status === 'pending'} className="w-10 h-10 flex items-center justify-center bg-slate-50 dark:bg-slate-800 rounded-xl text-slate-400 hover:text-slate-600 transition-all active:scale-90 shrink-0">
                                <RefreshCw size={16} className={syncStatus?.status === 'pending' ? 'animate-spin' : ''} />
                            </button>
                        )}
                    </div>

                    {!user ? (
                        <div className="space-y-4">
                            <div className="bg-slate-50 dark:bg-slate-800/40 rounded-2xl p-4 border border-slate-100 dark:border-slate-800">
                                <p className="text-xs font-normal text-slate-600 dark:text-slate-300 leading-relaxed">Your journal and habits are saved <span className="text-emerald-500 font-semibold">locally on this device</span>. Sign in to sync across devices.</p>
                            </div>
                            <button onClick={() => setShowAuth(true)} className="w-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 py-3.5 rounded-2xl text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm hover:scale-[1.01] transition-all">
                                <Link2 size={14} /> Sign In or Create Account <ArrowRight size={14} />
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="bg-slate-50 dark:bg-slate-800/40 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 overflow-hidden">
                                    <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-500 shrink-0"><ShieldCheck size={18} /></div>
                                    <div className="flex flex-col min-w-0">
                                        <span className="text-[10px] font-semibold uppercase text-slate-400 tracking-wider">Account</span>
                                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">{user.email}</span>
                                    </div>
                                </div>
                                <button onClick={signOut} className="p-2.5 rounded-xl bg-white dark:bg-slate-800 text-slate-400 hover:bg-rose-50 hover:text-rose-500 transition-all shrink-0 border border-slate-100 dark:border-slate-700"><LogOut size={16} /></button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* DANGER ZONE */}
            <div className="px-2 pt-2">
                {!showConfirmDelete ? (
                    <button 
                        type="button"
                        onClick={() => setShowConfirmDelete(true)} 
                        className="w-full py-3.5 text-rose-500 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-2xl transition-all"
                    >
                        <Trash2 size={14} /> {t('delete_account')}
                    </button>
                ) : (
                    <div className="p-4 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50 rounded-2xl space-y-3 animate-in fade-in duration-200">
                        <p className="text-xs text-rose-700 dark:text-rose-300 font-medium text-center">
                            {t('delete_account_confirm')}
                        </p>
                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => setShowConfirmDelete(false)}
                                className="py-3 px-4 rounded-2xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition-colors"
                            >
                                {t('back')}
                            </button>
                            <button
                                type="button"
                                disabled={isDeletingAccount}
                                onClick={async () => {
                                    if (isDeletingAccount) return;
                                    setIsDeletingAccount(true);
                                    try {
                                        await deleteAccount();
                                    } catch {
                                        setIsDeletingAccount(false);
                                    }
                                }}
                                className="py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition-colors flex items-center justify-center gap-1.5"
                            >
                                {isDeletingAccount ? <Loader2 size={13} className="animate-spin" /> : null}
                                <span>{isDeletingAccount ? 'Erasing...' : 'Confirm Erase'}</span>
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
            {showPrivacyPolicy && <PrivacyPolicy onClose={() => setShowPrivacyPolicy(false)} />}
            
            {showCropModal && selectedImgSrc && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-6 animate-in fade-in duration-200">
                    <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-md" onClick={() => { setShowCropModal(false); setSelectedImgSrc(null); }} />
                    <div className="bg-white dark:bg-slate-900 w-full max-w-[280px] rounded-[2.5rem] p-8 shadow-2xl overflow-hidden relative border border-slate-100 dark:border-slate-800 animate-in zoom-in-95 duration-300">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="font-bold text-slate-800 dark:text-slate-50 text-xl tracking-tight truncate">{t('adjust_photo')}</h3>
                            <button onClick={() => {setShowCropModal(false); setSelectedImgSrc(null);}} className="text-slate-300 hover:text-slate-500 p-2"><X size={18}/></button>
                        </div>

                        <div className="relative aspect-square w-full bg-slate-100 dark:bg-slate-800 rounded-2xl overflow-hidden mb-6 shadow-inner group">
                            <div 
                                className="w-full h-full cursor-move touch-none"
                                onMouseDown={onMouseDown} onMouseMove={onMouseMove}
                                onMouseUp={() => setIsDragging(false)} onMouseLeave={() => setIsDragging(false)}
                                touch-action="none"
                                onTouchStart={onMouseDown} onTouchMove={onMouseMove} onTouchEnd={() => setIsDragging(false)}
                            >
                                <img 
                                    src={selectedImgSrc} alt={t('adjust_photo')} 
                                    className="pointer-events-none select-none max-w-none origin-center"
                                    style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`, width: '100%', height: 'auto' }}
                                />
                            </div>
                            <div className="absolute inset-0 pointer-events-none ring-[100px] ring-white/80 dark:ring-slate-950/80 rounded-full" />
                        </div>

                        <div className="space-y-4 mb-8 px-1">
                            <div className="flex justify-between items-center text-slate-400 dark:text-slate-50">
                                <span className="text-[10px] font-bold uppercase tracking-widest flex items-center gap-2"><ZoomIn size={12}/> {t('zoom_label')}</span>
                                <span className="text-[10px] font-bold">{(zoom * 100).toFixed(0)}%</span>
                            </div>
                            <input 
                                type="range" min="0.5" max="3" step="0.01" value={zoom} 
                                onChange={(e) => setZoom(parseFloat(e.target.value))}
                                className={`w-full h-1 rounded-lg appearance-none cursor-pointer bg-slate-100 dark:bg-slate-800 accent-${themeColor}-500`}
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <button onClick={() => {setShowCropModal(false); setSelectedImgSrc(null);}} className="py-3.5 rounded-2xl font-bold text-[10px] uppercase tracking-widest bg-slate-50 dark:bg-slate-800 text-slate-500 transition-all border border-slate-100 dark:border-slate-800 shadow-sm truncate">{t('back')}</button>
                            <button onClick={handleSaveCroppedImage} disabled={isUploading} className={`py-3.5 rounded-2xl font-bold text-[10px] uppercase tracking-widest text-white bg-gradient-to-br ${themeClasses?.gradient || 'from-indigo-600 to-blue-600'} shadow-lg transition-all truncate flex items-center justify-center gap-2`}>
                                {isUploading ? <Loader2 size={14} className="animate-spin" /> : t('save')}
                            </button>
                        </div>
                        <canvas ref={cropCanvasRef} className="hidden" />
                    </div>
                </div>
            )}
        </div>
    );
};