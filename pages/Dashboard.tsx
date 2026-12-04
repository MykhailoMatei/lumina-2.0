import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { 
    Check, Sun, Moon, Clock, Sparkles, Trophy, 
    ChevronDown, ChevronUp, Zap, Star, Plus, X, ArrowRight, ArrowLeft, Loader2, Coffee, Sunset, Target, Play, Pencil, Trash2, RefreshCw, Flame, Cloud, CloudOff, History, Calendar, Tag, HelpCircle, Heart, Briefcase, Smile, BookOpen, Users, CheckCircle2, Gift, Gamepad2
} from 'lucide-react';
import { generateDailyBriefing, generateGrowthAudit } from '../services/geminiService';
import { Habit, GoalCategory, HabitReward } from '../types';
import { toLocalDateString, parseLocalDate, isSunday, getWeekRangeString } from '../services/date';
import { calculateHabitStreak } from '../services/habitService';
import { WeeklyReviewCard } from '../components/WeeklyReviewCard';
import { BankedRewardsCard } from '../components/BankedRewardsCard';

interface DashboardProps {
    setView: (view: string) => void;
}

interface MomentumDay {
    full: string;
    dayNum: number;
    dayName: string;
    isToday: boolean;
    dayOfWeek: number;
}

const getTodayString = () => toLocalDateString();
const DAYS_OF_WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const CATEGORY_META: Record<GoalCategory, { label: string; icon: any; desc: string }> = {
    [GoalCategory.Health]: { label: 'Health', icon: Heart, desc: 'Body, energy & vitality' },
    [GoalCategory.Career]: { label: 'Career', icon: Briefcase, desc: 'Work, craft & impact' },
    [GoalCategory.Personal]: { label: 'Personal', icon: Smile, desc: 'Mindset & daily peace' },
    [GoalCategory.Financial]: { label: 'Financial', icon: Trophy, desc: 'Wealth & discipline' },
    [GoalCategory.Learning]: { label: 'Learning', icon: BookOpen, desc: 'Knowledge & skills' },
    [GoalCategory.Relationships]: { label: 'Relationships', icon: Users, desc: 'Connection & empathy' },
    [GoalCategory.Creativity]: { label: 'Creativity', icon: Sparkles, desc: 'Art, voice & expression' }
};

const TIME_OPTIONS: { id: 'Morning' | 'Afternoon' | 'Evening' | 'Anytime'; label: string; window: string; icon: any }[] = [
    { id: 'Morning', label: 'Morning', window: '06:00 – 12:00', icon: Coffee },
    { id: 'Afternoon', label: 'Afternoon', window: '12:00 – 18:00', icon: Sun },
    { id: 'Evening', label: 'Evening', window: '18:00 – 23:00', icon: Sunset },
    { id: 'Anytime', label: 'Anytime', window: 'Flexible window', icon: Clock }
];

const COMMON_ANCHORS = [
    'Pour morning coffee',
    'Finish lunch',
    'Close work laptop',
    'Brush teeth',
    'Arrive home'
];

const QUICK_DURATIONS = ['At least 2m', 'At least 5m', 'At least 10m', 'At least 15m', 'At least 30m'];

export const Dashboard: React.FC<DashboardProps> = ({ setView }) => {
    const { 
        name, avatar, goals, habits, journalEntries, toggleHabitCompletion, addHabit, updateHabit, deleteHabit,
        themeClasses, language, t, dailyBriefing, lastBriefingUpdate, 
        updateUserPreferences, circadian, syncStatus, user, dashboardLayout, triggerNotification, securitySettings, lastWeeklyReview
    } = useApp();
    
    const [currentTodayStr, setCurrentTodayStr] = useState(getTodayString());
    const [selectedDate, setSelectedDate] = useState(currentTodayStr);
    
    const [isMomentumOpen, setIsMomentumOpen] = useState(false);
    const [isBriefingExpanded, setIsBriefingExpanded] = useState(false);
    const [showHabitModal, setShowHabitModal] = useState(false);
    const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [growthAudit, setGrowthAudit] = useState<any>(null);

    // Habit Form State
    const [habitTitle, setHabitTitle] = useState('');
    const [habitCategory, setHabitCategory] = useState<GoalCategory>(GoalCategory.Personal);
    const [habitTrigger, setHabitTrigger] = useState('');
    const [habitDuration, setHabitDuration] = useState('At least 5m');
    const [habitTime, setHabitTime] = useState<'Morning' | 'Afternoon' | 'Evening' | 'Anytime'>('Morning');
    const [linkedGoalId, setLinkedGoalId] = useState('');
    const [habitDays, setHabitDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
    const [scheduleType, setScheduleType] = useState<'weekly' | 'monthly'>('weekly');
    const [monthlyDays, setMonthlyDays] = useState<number[]>([]);
    const [habitWizardStep, setHabitWizardStep] = useState<number>(1);
    const [showTriggerTooltip, setShowTriggerTooltip] = useState<boolean>(false);
    const [quickHabitTitle, setQuickHabitTitle] = useState<string>('');
    const [showScheduledHabits, setShowScheduledHabits] = useState<boolean>(false);
    const [submittingHabit, setSubmittingHabit] = useState<boolean>(false);

    // Pairing reward
    const [isPairingReward, setIsPairingReward] = useState<boolean>(false);

    // Temptation Bundling (Premack Principle) Reward State
    const [hasReward, setHasReward] = useState<boolean>(false);
    const [rewardTitle, setRewardTitle] = useState<string>('Gaming');
    const [rewardAmount, setRewardAmount] = useState<number>(30);
    const [rewardUnit, setRewardUnit] = useState<string>('min');
    const [targetAmount, setTargetAmount] = useState<string>('');
    const [targetUnit, setTargetUnit] = useState<string>('pages');

    useEffect(() => {
        const loadAudit = async () => {
            if (!user || securitySettings?.aiDisabled) return;
            if (habits.length === 0 && goals.length === 0 && journalEntries.length === 0) return;
            const audit = await generateGrowthAudit(habits, goals, journalEntries, language);
            setGrowthAudit(audit);
        };
        loadAudit();
    }, [user, securitySettings?.aiDisabled, language]);

    useEffect(() => {
        const interval = setInterval(() => {
            const freshToday = getTodayString();
            if (freshToday !== currentTodayStr) {
                setCurrentTodayStr(freshToday);
                if (selectedDate === currentTodayStr) {
                    setSelectedDate(freshToday);
                }
            }
        }, 30000);
        return () => clearInterval(interval);
    }, [currentTodayStr, selectedDate]);

    const momentumDays = useMemo(() => {
        const days: MomentumDay[] = [];
        const baseDate = new Date();
        for (let i = 6; i >= 0; i--) {
            const d = new Date(baseDate);
            d.setDate(baseDate.getDate() - i);
            const iso = toLocalDateString(d);
            days.push({
                full: iso,
                dayNum: d.getDate(),
                dayName: d.toLocaleDateString(undefined, { weekday: 'short' }).charAt(0),
                isToday: iso === currentTodayStr,
                dayOfWeek: d.getDay()
            });
        }
        return days;
    }, [currentTodayStr]);

    const currentHour = new Date().getHours();
    const initialTab = useMemo(() => {
        if (currentHour >= 5 && currentHour < 12) return 'Morning';
        if (currentHour >= 12 && currentHour < 17) return 'Afternoon';
        if (currentHour >= 17 && currentHour < 22) return 'Evening';
        return 'Anytime';
    }, [currentHour]);
    
    const [activeHabitTab, setActiveHabitTab] = useState<'Morning' | 'Afternoon' | 'Evening' | 'Anytime'>(initialTab);

    const getHabitsForSelectedDate = useCallback(() => {
        const d = parseLocalDate(selectedDate);
        const dayOfWeek = d.getDay();
        const dayOfMonth = d.getDate();
        
        const isLastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() === dayOfMonth;
        
        return habits.filter(h => {
            const createdDateStr = (h.createdAt || '').split('T')[0] || '1970-01-01';
            const isHistoricalValid = createdDateStr <= selectedDate;
            
            if (h.scheduleType === 'monthly') {
                const scheduled = h.monthlyDays || [];
                if (scheduled.includes(dayOfMonth)) return isHistoricalValid;
                if (isLastDay) {
                    const maxScheduled = Math.max(...scheduled, 0);
                    if (maxScheduled > dayOfMonth && scheduled.some(sd => sd >= dayOfMonth)) return isHistoricalValid;
                }
                return false;
            }
            
            const isScheduledForDay = (h.daysOfWeek || []).includes(dayOfWeek);
            return isHistoricalValid && isScheduledForDay;
        });
    }, [habits, selectedDate]);

    const habitsForDay = useMemo(() => getHabitsForSelectedDate(), [getHabitsForSelectedDate]);

    const nextAction = useMemo(() => {
        const pendingHabits = habitsForDay.filter(h => !h.completedDates.includes(selectedDate));
        if (pendingHabits.length === 0) return null;
        const currentPhaseHabits = pendingHabits.filter(h => h.timeOfDay === initialTab);
        if (currentPhaseHabits.length > 0) return currentPhaseHabits[0];
        const anytimeHabits = pendingHabits.filter(h => h.timeOfDay === 'Anytime');
        if (anytimeHabits.length > 0) return anytimeHabits[0];
        return pendingHabits[0];
    }, [habitsForDay, selectedDate, initialTab]);

    const phaseIcon = useMemo(() => {
        switch(circadian.state) {
            case 'Morning': return <Sun className="animate-pulse" size={24} />;
            case 'Day': return <Clock size={24} />;
            case 'Evening': return <Sunset size={24} />;
            default: return <Moon size={24} />;
        }
    }, [circadian.state]);

    const fetchBriefing = async () => {
        if (!user || securitySettings?.aiDisabled || dashboardLayout?.showDailyWisdom === false) return;
        setIsRefreshing(true);
        try {
            let auditToUse = growthAudit;
            if (!auditToUse && (habits.length > 0 || goals.length > 0 || journalEntries.length > 0)) {
                auditToUse = await generateGrowthAudit(habits, goals, journalEntries, language);
                setGrowthAudit(auditToUse);
            }
            const briefing = await generateDailyBriefing(name, goals, habits, journalEntries, language, auditToUse);
            updateUserPreferences({ dailyBriefing: briefing, lastBriefingUpdate: Date.now() });
        } catch (error) {
            console.error("Dashboard briefing update failed", error);
        } finally {
            setTimeout(() => setIsRefreshing(false), 1000);
        }
    };

    useEffect(() => {
        const checkBriefingStaleness = () => {
            if (!user || dashboardLayout?.showDailyWisdom === false || securitySettings?.aiDisabled) return;
            const lastUpdate = lastBriefingUpdate ? new Date(lastBriefingUpdate) : null;
            const lastUpdateDateStr = lastUpdate ? toLocalDateString(lastUpdate) : null;
            if (lastUpdateDateStr !== currentTodayStr) {
                fetchBriefing();
            }
        };
        checkBriefingStaleness();
    }, [user, currentTodayStr, language, dashboardLayout?.showDailyWisdom, securitySettings?.aiDisabled]);

    const resetHabitForm = () => {
        setHabitTitle('');
        setHabitCategory(GoalCategory.Personal);
        setHabitTrigger('');
        setHabitDuration('At least 5m');
        setHabitTime(initialTab);
        setLinkedGoalId('');
        setEditingHabitId(null);
        setHabitDays([0, 1, 2, 3, 4, 5, 6]);
        setScheduleType('weekly');
        setMonthlyDays([]);
        setHabitWizardStep(1);
        setShowTriggerTooltip(false);
        setHasReward(false);
        setRewardTitle('Gaming');
        setRewardAmount(30);
        setRewardUnit('min');
        setTargetAmount('');
        setTargetUnit('pages');
        setSubmittingHabit(false);
        setIsPairingReward(false);
        setShowHabitModal(false);
    };

    const handleEditHabit = (h: Habit) => {
        setEditingHabitId(h.id);
        setHabitTitle(h.title);
        setHabitCategory(h.category || GoalCategory.Personal);
        setHabitTrigger(h.trigger || '');
        setHabitDuration(h.duration || 'At least 5m');
        setHabitTime(h.timeOfDay);
        setLinkedGoalId(h.linkedGoalId || '');
        setHabitDays(h.daysOfWeek || [0, 1, 2, 3, 4, 5, 6]);
        setScheduleType(h.scheduleType || 'weekly');
        setMonthlyDays(h.monthlyDays || []);
        setHabitWizardStep(1);
        setShowTriggerTooltip(false);
        if (h.reward) {
            setHasReward(true);
            setRewardTitle(h.reward.title || 'Gaming');
            setRewardAmount(h.reward.amount || 30);
            setRewardUnit(h.reward.unit || 'min');
        } else {
            setHasReward(false);
            setRewardTitle('Gaming');
            setRewardAmount(30);
            setRewardUnit('min');
        }
        setTargetAmount(h.targetAmount ? String(h.targetAmount) : '');
        setTargetUnit(h.targetUnit || 'pages');
        setShowHabitModal(true);
    };

    const handleSaveHabit = (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (submittingHabit || !habitTitle.trim()) return;
        setSubmittingHabit(true);
        
        try {
            const effectiveDays = scheduleType === 'weekly' 
                ? (habitDays.length > 0 ? habitDays : [0, 1, 2, 3, 4, 5, 6])
                : [];

            const existingHabit = editingHabitId ? habits.find(h => h.id === editingHabitId) : null;
            const parsedTargetAmount = targetAmount ? parseFloat(targetAmount) : undefined;

            let rewardPayload: HabitReward | undefined = undefined;
            if (hasReward && rewardTitle.trim() && rewardAmount > 0) {
                rewardPayload = {
                    title: rewardTitle.trim(),
                    amount: rewardAmount,
                    unit: rewardUnit.trim() || 'min',
                    bankedBalance: existingHabit?.reward?.bankedBalance || 0,
                    totalEarned: existingHabit?.reward?.totalEarned || 0,
                    totalRedeemed: existingHabit?.reward?.totalRedeemed || 0,
                    rewardedAmounts: existingHabit?.reward?.rewardedAmounts
                };
            }

            const payload = {
                title: habitTitle.trim(),
                category: habitCategory,
                trigger: habitTrigger.trim(),
                duration: habitDuration || 'At least 5m',
                timeOfDay: habitTime,
                daysOfWeek: effectiveDays,
                monthlyDays: scheduleType === 'monthly' ? monthlyDays : [],
                scheduleType,
                linkedGoalId: linkedGoalId || undefined,
                targetAmount: parsedTargetAmount,
                targetUnit: parsedTargetAmount ? targetUnit : undefined,
                reward: rewardPayload
            };

            if (editingHabitId) {
                updateHabit(editingHabitId, payload);
                triggerNotification('Habit Updated', `"${payload.title}" has been saved.`, 'achievement');
            } else {
                addHabit({
                    id: Date.now().toString(),
                    ...payload,
                    streak: 0,
                    completedDates: [],
                    createdAt: new Date().toISOString()
                });
                triggerNotification('Habit Saved ✨', `"${payload.title}" has been added to your habits.`, 'achievement');
            }

            if (payload.timeOfDay !== 'Anytime') {
                setActiveHabitTab(payload.timeOfDay);
            }

            resetHabitForm();
        } finally {
            setSubmittingHabit(false);
        }
    };

    const handleDeleteHabit = () => {
        if (editingHabitId) {
            deleteHabit(editingHabitId);
            resetHabitForm();
        }
    };

    const handleQuickAddHabit = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = quickHabitTitle.trim();
        if (!trimmed || submittingHabit) return;
        setSubmittingHabit(true);

        try {
            addHabit({
                id: Date.now().toString(),
                title: trimmed,
                category: GoalCategory.Personal,
                duration: 'At least 5m',
                timeOfDay: activeHabitTab,
                daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
                streak: 0,
                completedDates: [],
                createdAt: new Date().toISOString()
            });

            triggerNotification('Habit Saved ✨', `"${trimmed}" added for ${activeHabitTab}.`, 'achievement');
            setQuickHabitTitle('');
        } finally {
            setSubmittingHabit(false);
        }
    };

    const filteredHabits = habitsForDay.filter(h => h.timeOfDay === activeHabitTab);
    const progress = habitsForDay.length > 0 ? Math.round((habitsForDay.filter(h => h.completedDates.includes(selectedDate)).length / habitsForDay.length) * 100) : 0;

    const getTabStats = (time: string) => {
        const set = habitsForDay.filter(h => h.timeOfDay === time);
        const done = set.filter(h => h.completedDates.includes(selectedDate)).length;
        return { count: set.length, done };
    };

    const toggleDay = (dayNum: number) => {
        setHabitDays(prev => prev.includes(dayNum) ? prev.filter(d => d !== dayNum) : [...prev, dayNum].sort());
    };

    const toggleMonthlyDay = (day: number) => {
        setMonthlyDays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day].sort((a,b) => a-b));
    };

    const selectAllDays = () => setHabitDays([0, 1, 2, 3, 4, 5, 6]);
    const selectWeekdays = () => setHabitDays([1, 2, 3, 4, 5]);

    const scheduleSummary = useMemo(() => {
        if (scheduleType === 'monthly') {
            if (monthlyDays.length === 0) return 'No days selected';
            if (monthlyDays.length === 31) return 'Every day of the month';
            return `Monthly: day ${monthlyDays.slice().sort((a, b) => a - b).join(', ')}`;
        }
        if (habitDays.length === 7) return 'Every single day';
        if (habitDays.length === 5 && [1, 2, 3, 4, 5].every(d => habitDays.includes(d))) return 'Weekdays (Mon-Fri)';
        if (habitDays.length === 2 && [0, 6].every(d => habitDays.includes(d))) return 'Weekends (Sat-Sun)';
        if (habitDays.length === 0) return 'No days selected';
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        return habitDays.slice().sort().map(d => dayNames[d]).join(', ');
    }, [scheduleType, monthlyDays, habitDays]);

    const renderHeaderStatus = () => {
        if (nextAction) {
            return (
                <button 
                    onClick={() => toggleHabitCompletion(nextAction.id, selectedDate)}
                    className="w-full bg-white/15 hover:bg-white/20 text-white rounded-[2rem] p-4 flex items-center justify-between active:scale-[0.97] transition-all group overflow-hidden border border-white/10 shadow-lg"
                >
                    <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-xl group-hover:scale-110 transition-transform bg-white/20 text-white shadow-inner`}>
                            <Play size={16} fill="currentColor" />
                        </div>
                        <div className="text-left">
                            <p className="text-[10px] font-semibold uppercase tracking-wider opacity-70 text-white">
                                {selectedDate === currentTodayStr ? 'Start Routine' : 'Backdate Completion'}
                            </p>
                            <h4 className="text-sm font-semibold truncate max-w-[200px] text-white">
                                {nextAction.title} <span className="opacity-70 ml-1.5 text-xs font-normal">({nextAction.duration || '5m'})</span>
                            </h4>
                        </div>
                    </div>
                    <ArrowRight size={18} className="opacity-60 group-hover:translate-x-1 transition-transform" />
                </button>
            );
        }

        if (habits.length === 0) {
            return (
                <div className="w-full bg-white/5 backdrop-blur-md rounded-[2rem] p-4 flex items-center justify-center text-white/70 border border-white/5">
                    <span className="text-xs font-medium tracking-wide">Ready for your first habit</span>
                </div>
            );
        }

        if (habitsForDay.length === 0) {
            const dayName = parseLocalDate(selectedDate).toLocaleDateString(undefined, { weekday: 'long' });
            return (
                <div className="w-full bg-white/5 backdrop-blur-md rounded-[2rem] p-4 flex items-center justify-center text-white/70 border border-white/5">
                    <Calendar className="mr-2 opacity-50" size={14} />
                    <span className="text-xs font-medium tracking-wide">No habits scheduled for {dayName}</span>
                </div>
            );
        }

        return (
            <div className="w-full bg-white/5 backdrop-blur-md rounded-[2rem] p-4 flex items-center justify-center text-white/80 border border-white/5">
                <Check className="mr-2 opacity-70" size={16} strokeWidth={2.5} />
                <span className="text-xs font-semibold tracking-wide">All Habits Completed ✨</span>
            </div>
        );
    };

    return (
        <>
            <div className="pb-32 space-y-6 animate-in fade-in duration-700">
                {/* HERO HEADER */}
                <div className={`-mx-6 -mt-20 p-8 pt-28 rounded-b-[3.5rem] bg-gradient-to-br ${themeClasses?.gradient || 'from-indigo-600 to-blue-600'} relative shadow-xl overflow-hidden`}>
                    <div className="absolute top-4 right-6 opacity-20 text-white">{phaseIcon}</div>
                    <button 
                        onClick={() => setView('profile')} 
                        className="absolute top-24 right-6 w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-2xl shadow-lg hover:scale-105 active:scale-95 transition-all overflow-hidden z-20 group"
                    >
                        {avatar && avatar.startsWith('data') ? <img src={avatar} className="w-full h-full object-cover" /> : avatar || '🌱'}
                    </button>

                    <div className="space-y-4 relative z-10">
                        <p className="text-xs font-semibold uppercase tracking-wider opacity-80 text-white">Daily Focus</p>
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight pr-16 text-white leading-tight">
                            {currentHour < 12 ? t('good_morning') : currentHour < 18 ? t('good_afternoon') : t('good_evening')}, {name.split(' ')[0]}
                        </h1>

                        {renderHeaderStatus()}
                        
                        {dashboardLayout?.showDailyWisdom !== false && dailyBriefing && (
                            <div onClick={() => setIsBriefingExpanded(!isBriefingExpanded)} className="bg-black/20 backdrop-blur-xl border border-white/10 rounded-[2.5rem] p-6 cursor-pointer hover:bg-black/25 transition-all group/briefing shadow-inner relative">
                                <div className="flex justify-between items-center opacity-70 mb-3">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-white flex items-center gap-2">
                                        <Sparkles size={13} /> {t('daily_wisdom')}
                                    </span>
                                    <div className="flex items-center gap-3 text-white">
                                        <button onClick={(e) => { e.stopPropagation(); fetchBriefing(); }} className={`p-1 hover:bg-white/20 rounded-full transition-all ${isRefreshing ? 'opacity-40' : ''}`} disabled={isRefreshing}>
                                            <RefreshCw size={13} className={isRefreshing ? 'animate-spin text-emerald-300' : ''} />
                                        </button>
                                        {isBriefingExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                    </div>
                                </div>
                                <p className={`font-normal text-xs sm:text-[13px] leading-relaxed transition-opacity duration-300 ${isRefreshing ? 'opacity-30' : 'opacity-100'} text-white/95 ${isBriefingExpanded ? '' : 'line-clamp-2'}`}>
                                    "{dailyBriefing.motivation}"
                                </p>
                                {isBriefingExpanded && (
                                    <div className="grid grid-cols-2 gap-3 mt-5 animate-in slide-in-from-top-2">
                                        <div className="bg-white/10 rounded-2xl p-4 border border-white/10 text-center">
                                            <h3 className="text-[10px] font-semibold uppercase opacity-70 text-white mb-1 tracking-wider">Focus</h3>
                                            <p className="text-xs font-medium text-white">{dailyBriefing.focus}</p>
                                        </div>
                                        <div className="bg-white/10 rounded-2xl p-4 border border-white/10 text-center">
                                            <h3 className="text-[10px] font-semibold uppercase opacity-70 text-white mb-1 tracking-wider">Action</h3>
                                            <p className="text-xs font-medium text-white">{dailyBriefing.tip}</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* KEYSTONE TASK */}
                {dailyBriefing?.priorityTask && (
                    <div className={`bg-white dark:bg-slate-800/90 p-6 rounded-[2rem] border ${themeClasses.border} animate-in slide-in-from-bottom-4 duration-500 shadow-sm`}>
                        <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-3">
                                <div className={`w-8 h-8 rounded-xl ${themeClasses.primary} flex items-center justify-center text-white shadow-md`}><Zap size={16} /></div>
                                <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{t('keystone')}</h2>
                            </div>
                            <span className="text-xs font-medium text-slate-400">{parseLocalDate(selectedDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                        </div>
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-snug mb-4">{dailyBriefing.priorityTask}</p>
                        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div className={`h-full ${themeClasses.primary} transition-all duration-700 rounded-full`} style={{ width: `${progress}%` }} />
                        </div>
                    </div>
                )}

                {/* SUNDAY WEEKLY REVIEW */}
                {(() => {
                    const weekRange = getWeekRangeString(new Date());
                    const isReviewCompleted = lastWeeklyReview?.weekEndDate === weekRange.endStr;
                    return isSunday(new Date()) && !isReviewCompleted && <WeeklyReviewCard />;
                })()}

                {/* RITUAL NAVIGATOR */}
                <div className="space-y-4">
                    <div className="flex justify-between items-center px-1">
                        <div className="flex items-center gap-3">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Daily Habits</h3>
                            <button onClick={() => setIsMomentumOpen(!isMomentumOpen)} className={`p-1.5 rounded-lg transition-all ${isMomentumOpen ? themeClasses.secondary + ' ' + themeClasses.text : 'text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                                <History size={14} />
                            </button>
                        </div>
                        <button onClick={() => { setEditingHabitId(null); setShowHabitModal(true); }} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all ${themeClasses.text} bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700`} title="Habit Builder">
                            <Plus size={16} strokeWidth={2.5} />
                            <span className="text-xs font-semibold">Habit</span>
                        </button>
                    </div>

                    {/* QUICK ADD HABIT (1-TAP ZERO FRICTION) */}
                    <form onSubmit={handleQuickAddHabit} className="flex items-center gap-2 px-1">
                        <div className="relative flex-1">
                            <input 
                                type="text"
                                value={quickHabitTitle}
                                onChange={e => setQuickHabitTitle(e.target.value)}
                                placeholder={`+ Quick add habit for ${activeHabitTab}...`}
                                className="w-full bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 rounded-2xl px-4 py-2.5 text-sm text-slate-800 dark:text-white placeholder:text-slate-400 outline-none focus:border-indigo-500 shadow-sm transition-colors"
                            />
                            {quickHabitTitle && (
                                <button 
                                    type="button" 
                                    onClick={() => setQuickHabitTitle('')} 
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                >
                                    <X size={12} />
                                </button>
                            )}
                        </div>
                        <button 
                            type="submit" 
                            disabled={!quickHabitTitle.trim() || submittingHabit} 
                            className={`px-4 py-2.5 rounded-2xl text-xs font-semibold uppercase tracking-wider text-white shadow-sm disabled:opacity-40 transition-all bg-gradient-to-br ${themeClasses.gradient} shrink-0 active:scale-95`}
                        >
                            Add
                        </button>
                    </form>

                    {isMomentumOpen && (
                        <div className="bg-slate-50/50 dark:bg-slate-800/30 rounded-[2.5rem] p-4 border border-slate-100 dark:border-slate-700/50 animate-in slide-in-from-top-2">
                            <div className="flex justify-start gap-4 overflow-x-auto no-scrollbar py-1 snap-x">
                                {momentumDays.map((day) => {
                                    const isSelected = selectedDate === day.full;
                                    return (
                                        <button key={day.full} onClick={() => setSelectedDate(day.full)} className={`flex flex-col items-center gap-2 min-w-[48px] transition-all relative snap-center ${isSelected ? 'scale-110' : 'opacity-40'}`}>
                                            <span className={`text-[10px] font-semibold uppercase ${isSelected ? themeClasses.text : 'text-slate-400'}`}>{day.isToday ? 'Now' : day.dayName}</span>
                                            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold transition-all border ${isSelected ? `${themeClasses.primary} text-white shadow-md border-transparent` : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300'}`}>{day.dayNum}</div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div className="flex gap-2 overflow-x-auto no-scrollbar px-1">
                        {(['Morning', 'Afternoon', 'Evening', 'Anytime'] as const).map(time => {
                            const stats = getTabStats(time);
                            const isActive = activeHabitTab === time;
                            return (
                                <button key={time} onClick={() => setActiveHabitTab(time)} className={`flex flex-col min-w-[95px] p-4 rounded-[1.75rem] border-2 transition-all relative ${isActive ? `${themeClasses.secondary} ${themeClasses.border}` : 'bg-white dark:bg-slate-900 border-slate-50 dark:border-slate-800/50 opacity-60'}`}>
                                    <div className="flex justify-between items-center mb-1">
                                        {time === 'Morning' && <Coffee size={13} className={isActive ? themeClasses.text : 'text-slate-400'} />}
                                        {time === 'Afternoon' && <Sun size={13} className={isActive ? themeClasses.text : 'text-slate-400'} />}
                                        {time === 'Evening' && <Sunset size={13} className={isActive ? themeClasses.text : 'text-slate-400'} />}
                                        {time === 'Anytime' && <Zap size={13} className={isActive ? themeClasses.text : 'text-slate-400'} />}
                                        <span className="text-[10px] font-medium text-slate-400">{stats.done}/{stats.count}</span>
                                    </div>
                                    <span className={`text-xs font-semibold tracking-wide text-left ${isActive ? 'text-slate-900 dark:text-white' : 'text-slate-500'}`}>{time}</span>
                                </button>
                            );
                        })}
                    </div>
                    
                    <div className="space-y-3 min-h-[150px]">
                        {filteredHabits.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-12 text-slate-400 gap-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-[2.5rem]">
                                <Calendar size={24} className="opacity-30" />
                                <p className="text-xs font-medium text-slate-400 text-center">No habits scheduled</p>
                                <button onClick={() => { setEditingHabitId(null); setHabitTime(activeHabitTab); setShowHabitModal(true); }} className={`text-xs font-semibold ${themeClasses.text}`}>Add a Habit</button>
                            </div>
                        ) : (
                            filteredHabits.map(h => {
                                const isDone = h.completedDates.includes(selectedDate);
                                const streakInfo = calculateHabitStreak(h.completedDates, h.daysOfWeek, selectedDate, h.scheduleType, h.monthlyDays);
                                const showRecoveryBadge = streakInfo.canRecoverToday && !isDone && selectedDate === currentTodayStr;

                                return (
                                    <div key={h.id} className={`bg-white dark:bg-slate-800/90 p-4 rounded-[2rem] border transition-all flex items-center group ${isDone ? 'opacity-50 border-transparent bg-slate-50/50 dark:bg-slate-800/40' : 'border-slate-100 dark:border-slate-700 shadow-sm'}`}>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2 mb-1">
                                                <h4 className={`font-semibold text-sm leading-snug ${isDone ? 'text-slate-400 line-through' : 'text-slate-800 dark:text-white'}`}>{h.title}</h4>
                                                <button onClick={() => handleEditHabit(h)} className="opacity-0 group-hover:opacity-100 p-1 text-slate-300 hover:text-indigo-500 transition-all ml-1"><Pencil size={12} /></button>
                                            </div>
                                            {h.trigger && <p className="text-[10px] font-medium text-indigo-500 dark:text-indigo-400 mb-1.5">After I {h.trigger.toLowerCase()}...</p>}

                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                <div className="flex items-center gap-1">
                                                    <Flame size={12} className={isDone ? 'text-slate-300' : 'text-orange-500'} />
                                                    <span className={`text-xs font-semibold ${isDone ? 'text-slate-400' : 'text-orange-500'}`}>{streakInfo.currentStreak}d streak</span>
                                                </div>
                                                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700/60 border border-slate-200 dark:border-slate-600/50">
                                                    <Tag size={9} className="text-slate-400" />
                                                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{h.category}</span>
                                                </div>
                                                {showRecoveryBadge && (
                                                    <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 flex items-center gap-1 animate-pulse">
                                                        <Zap size={9} /> Never miss twice: do today
                                                    </span>
                                                )}
                                                {h.reward && (
                                                    <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-medium transition-colors ${
                                                        (h.reward.bankedBalance || 0) > 0 
                                                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' 
                                                            : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-200/50 dark:border-indigo-800/50'
                                                    }`}>
                                                        <Gift size={9} />
                                                        <span>+{h.reward.amount}{h.reward.unit} {h.reward.title}</span>
                                                        {(h.reward.bankedBalance || 0) > 0 && (
                                                            <span className="font-bold">({h.reward.bankedBalance} ready)</span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <button onClick={() => toggleHabitCompletion(h.id, selectedDate)} className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-all shrink-0 ml-4 ${isDone ? `${themeClasses.primary} text-white shadow-md` : 'bg-slate-50 dark:bg-slate-700 text-slate-300 border border-slate-100 dark:border-slate-600 shadow-sm'}`}>
                                            <Check size={18} strokeWidth={2.5} />
                                        </button>
                                    </div>
                                );
                            })
                        )}
                    </div>
                    
                    <div className="pt-4">
                        <button 
                            onClick={() => setShowScheduledHabits(!showScheduledHabits)}
                            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors w-full justify-center py-2"
                        >
                            {showScheduledHabits ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            {showScheduledHabits ? 'Hide Scheduled Habits' : 'View Scheduled Habits'}
                        </button>
                        {showScheduledHabits && (
                            <div className="space-y-3 pt-4 animate-in fade-in slide-in-from-top-2">
                                {habits.filter(h => !habitsForDay.includes(h)).length === 0 ? (
                                    <p className="text-xs text-center text-slate-400 italic">No other scheduled habits.</p>
                                ) : (
                                    habits.filter(h => !habitsForDay.includes(h)).map(h => (
                                        <div key={h.id} className="bg-white dark:bg-slate-800/50 p-3 rounded-[1.5rem] border border-slate-100 dark:border-slate-800 flex justify-between items-center">
                                            <div className="min-w-0">
                                                <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">{h.title}</h4>
                                                <p className="text-[10px] text-slate-400 uppercase tracking-wider">
                                                    {h.scheduleType === 'monthly' ? `Monthly: Day ${h.monthlyDays?.join(', ')}` : `Weekly: ${h.daysOfWeek?.map(d => ['S', 'M', 'T', 'W', 'T', 'F', 'S'][d]).join(', ')}`}
                                                </p>
                                            </div>
                                            <button onClick={() => handleEditHabit(h)} className="p-2 text-slate-400 hover:text-indigo-500"><Pencil size={14} /></button>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* GUILT-FREE REWARDS / BANKED TREATS (PREMACK PRINCIPLE) */}
                <BankedRewardsCard onOpenHabitModal={() => { setIsPairingReward(true); setShowHabitModal(true); }} />

                <div className="grid grid-cols-2 gap-4">
                    <div onClick={() => setView('insights')} className="bg-white dark:bg-slate-800/90 p-5 rounded-[2rem] border border-slate-100 dark:border-slate-700 cursor-pointer active:scale-95 transition-all flex flex-col gap-2.5 shadow-sm hover:shadow-md">
                        <div className="flex justify-between items-start">
                            <div className={`w-8 h-8 rounded-xl ${themeClasses.secondary} ${themeClasses.text} flex items-center justify-center shadow-inner`}><Star size={16} fill="currentColor" /></div>
                            <span className={`text-base font-bold ${themeClasses.text}`}>{progress}%</span>
                        </div>
                        <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200 tracking-wide">Daily Consistency</h3>
                    </div>
                    <div onClick={() => setView('goals')} className="bg-white dark:bg-slate-800/90 p-5 rounded-[2rem] border border-slate-100 dark:border-slate-700 cursor-pointer active:scale-95 transition-all flex flex-col gap-2.5 shadow-sm hover:shadow-md">
                        <div className="flex justify-between items-start">
                            <div className={`w-8 h-8 rounded-xl ${themeClasses.secondary} ${themeClasses.text} flex items-center justify-center shadow-inner`}><Trophy size={16} /></div>
                            <span className={`text-base font-bold ${themeClasses.text}`}>{goals.length}</span>
                        </div>
                        <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200 tracking-wide">Active Goals</h3>
                    </div>
                </div>
            </div>

            {showHabitModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
                    <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-md" onClick={resetHabitForm} />
                    <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-[2.5rem] p-6 sm:p-7 shadow-2xl border border-slate-100 dark:border-slate-800 relative animate-in zoom-in-95 duration-200 overflow-hidden flex flex-col max-h-[92vh]">
                        
                        {/* Modal Header */}
                        <div className="flex items-center justify-between pb-5">
                            <div>
                                <h3 className="text-[11px] font-bold tracking-wider uppercase mb-1 flex items-center gap-1.5">
                                    {isPairingReward ? (
                                        <>
                                            <span className="text-slate-400">GUILT-FREE REWARD</span>
                                            <span className="text-slate-300">•</span>
                                            <span className="text-indigo-600 dark:text-indigo-400 normal-case tracking-normal font-semibold">Pair Reward</span>
                                        </>
                                    ) : (
                                        <>
                                            <span className="text-slate-400">STEP {habitWizardStep} OF 4</span>
                                            <span className="text-slate-300">•</span>
                                            <span className="text-indigo-600 dark:text-indigo-400 normal-case tracking-normal font-semibold">
                                                {habitWizardStep === 1 ? 'Habit Loop' : habitWizardStep === 2 ? 'Category' : habitWizardStep === 3 ? 'Schedule & Time' : 'Connect to Goal'}
                                            </span>
                                        </>
                                    )}
                                </h3>
                                <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                                    {isPairingReward ? 'Pair a Habit & Reward' : editingHabitId ? 'Edit Habit' : 'New Habit'}
                                </h2>
                            </div>
                            <button
                                type="button"
                                onClick={resetHabitForm} 
                                className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center transition-all hover:bg-slate-200"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Step Progress Bar with Labels */}
                        {!isPairingReward && (
                            <div className="grid grid-cols-4 gap-2 pb-5">
                                {[
                                    { step: 1, label: 'LOOP' },
                                    { step: 2, label: 'CATEGORY' },
                                    { step: 3, label: 'TIMING' },
                                    { step: 4, label: 'GOAL' }
                                ].map(({ step, label }) => {
                                    const isDone = step < habitWizardStep;
                                    const isCurrent = step === habitWizardStep;
                                    return (
                                        <div key={step} className="space-y-1.5">
                                            <div
                                                className={`h-1.5 rounded-full transition-colors ${
                                                    isDone
                                                        ? 'bg-emerald-500'
                                                        : isCurrent
                                                            ? 'bg-indigo-600'
                                                            : 'bg-slate-200 dark:bg-slate-700'
                                                }`}
                                            />
                                            <p
                                                className={`text-[10px] font-bold tracking-wider uppercase ${
                                                    isDone
                                                        ? 'text-emerald-600 dark:text-emerald-400'
                                                        : isCurrent
                                                            ? 'text-indigo-600 dark:text-indigo-400'
                                                            : 'text-slate-400'
                                                }`}
                                            >
                                                {label}
                                            </p>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* Form / Step Content Area */}
                        <div className="flex-1 overflow-y-auto no-scrollbar pt-1 pb-2">
                            {isPairingReward ? (
                                <div className="space-y-3 animate-in fade-in duration-200">
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Select an existing habit to attach or edit a guilt-free reward.
                                    </p>
                                    {habits.length === 0 ? (
                                        <div className="text-center py-8 px-4 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 space-y-3">
                                            <p className="text-xs text-slate-400">You haven&apos;t created any habits yet.</p>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsPairingReward(false);
                                                    setHabitWizardStep(1);
                                                    setHasReward(true);
                                                }}
                                                className="px-4 py-2 rounded-full bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors"
                                            >
                                                Create Your First Habit
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="space-y-2 max-h-80 overflow-y-auto no-scrollbar pr-1">
                                            {habits.map(h => (
                                                <button 
                                                    key={h.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setIsPairingReward(false);
                                                        handleEditHabit(h);
                                                        setHabitWizardStep(4);
                                                        if (!h.reward) setHasReward(true);
                                                    }}
                                                    className="w-full flex items-center justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-slate-800 transition-all text-left"
                                                >
                                                    <div className="min-w-0 pr-3">
                                                        <p className="text-sm font-semibold text-slate-800 dark:text-white truncate">{h.title}</p>
                                                        <p className="text-[11px] text-slate-400 mt-0.5">
                                                            {h.timeOfDay} • {h.duration || 'At least 5m'}
                                                        </p>
                                                    </div>
                                                    {h.reward ? (
                                                        <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0">
                                                            +{h.reward.amount} {h.reward.unit} {h.reward.title}
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0 flex items-center gap-1">
                                                            <Gift size={13} /> Pair
                                                        </span>
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <>
                                    {/* STEP 1: HABIT LOOP */}
                                    {habitWizardStep === 1 && (
                                        <div className="space-y-5 animate-in fade-in duration-200">
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="text-sm font-normal text-slate-500 dark:text-slate-400">
                                                    Anchor a new action to an existing daily cue.
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={() => setShowTriggerTooltip(prev => !prev)}
                                                    className="w-7 h-7 rounded-full border border-indigo-200 dark:border-indigo-800 text-indigo-500 flex items-center justify-center hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors shrink-0"
                                                    title="What is a habit trigger anchor?"
                                                >
                                                    <HelpCircle size={15} />
                                                </button>
                                            </div>

                                            {showTriggerTooltip && (
                                                <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 space-y-2 animate-in fade-in duration-150">
                                                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                                                        <strong>Habit Stacking:</strong> Pairing a new action right after an existing routine makes it automatic. Tap an example:
                                                    </p>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {COMMON_ANCHORS.map(anchor => (
                                                            <button
                                                                key={anchor}
                                                                type="button"
                                                                onClick={() => {
                                                                    setHabitTrigger(anchor.toLowerCase());
                                                                    setShowTriggerTooltip(false);
                                                                }}
                                                                className="text-[11px] px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-indigo-200/80 dark:border-slate-700 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition-colors"
                                                            >
                                                                {anchor}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            <div className="space-y-1.5">
                                                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                                                    AFTER I... <span className="font-normal lowercase text-slate-400">(trigger anchor)</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    value={habitTrigger}
                                                    onChange={e => setHabitTrigger(e.target.value)}
                                                    placeholder="e.g. pour morning coffee, finish dinner"
                                                    className="w-full bg-slate-50 dark:bg-slate-800 rounded-2xl px-4 py-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 border border-slate-200 dark:border-slate-700 outline-none focus:border-indigo-500 transition-colors"
                                                />
                                            </div>

                                            <div className="space-y-1.5">
                                                <div className="flex items-center justify-between">
                                                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                        I WILL... <span className="text-rose-500">*</span>
                                                    </label>
                                                    <span className="text-[11px] text-slate-400">(micro-action)</span>
                                                </div>
                                                <input
                                                    type="text"
                                                    value={habitTitle}
                                                    onChange={e => setHabitTitle(e.target.value)}
                                                    placeholder="e.g. read 5 pages, meditate for 3m"
                                                    className="w-full bg-slate-50 dark:bg-slate-800 rounded-2xl px-4 py-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 border border-slate-200 dark:border-slate-700 outline-none focus:border-indigo-500 transition-colors"
                                                />
                                            </div>

                                            <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                                                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                                    DURATION
                                                </label>
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    {['At least 2m', 'At least 5m', 'At least 10m', 'At least 15m'].map(dur => (
                                                        <button
                                                            key={dur}
                                                            type="button"
                                                            onClick={() => setHabitDuration(dur)}
                                                            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-all ${
                                                                habitDuration === dur
                                                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                                                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300'
                                                            }`}
                                                        >
                                                            {dur}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* STEP 2: CATEGORY */}
                                    {habitWizardStep === 2 && (
                                        <div className="space-y-4 animate-in fade-in duration-200">
                                            <p className="text-sm font-normal text-slate-500 dark:text-slate-400">
                                                Choose the pillar of your life this habit nurtures.
                                            </p>
                                            <div className="space-y-2.5 max-h-[330px] overflow-y-auto no-scrollbar pr-1">
                                                {Object.entries(CATEGORY_META).map(([key, meta]) => {
                                                    const isSelected = habitCategory === key;
                                                    return (
                                                        <button
                                                            key={key}
                                                            type="button"
                                                            onClick={() => setHabitCategory(key as GoalCategory)}
                                                            className={`w-full p-3.5 rounded-2xl border flex items-center justify-between text-left transition-all ${
                                                                isSelected
                                                                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 ring-1 ring-indigo-500/20'
                                                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-slate-300'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-3.5">
                                                                <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                                                                    isSelected
                                                                        ? 'bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300'
                                                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                                                }`}>
                                                                    <meta.icon size={19} />
                                                                </div>
                                                                <div>
                                                                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{meta.label}</p>
                                                                    <p className="text-xs text-slate-400">{meta.desc}</p>
                                                                </div>
                                                            </div>
                                                            {isSelected && <CheckCircle2 size={18} className="text-indigo-600 dark:text-indigo-400 shrink-0" />}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {/* STEP 3: SCHEDULE & TIME */}
                                    {habitWizardStep === 3 && (
                                        <div className="space-y-5 animate-in fade-in duration-200">
                                            <p className="text-sm font-normal text-slate-500 dark:text-slate-400">
                                                Pick your active days and preferred time of day.
                                            </p>

                                            <div className="flex items-center justify-between gap-2">
                                                <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl">
                                                    <button
                                                        type="button"
                                                        onClick={() => setScheduleType('weekly')}
                                                        className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                                                            scheduleType === 'weekly'
                                                                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                                                                : 'text-slate-500'
                                                        }`}
                                                    >
                                                        Weekly
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setScheduleType('monthly')}
                                                        className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                                                            scheduleType === 'monthly'
                                                                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                                                                : 'text-slate-500'
                                                        }`}
                                                    >
                                                        Monthly
                                                    </button>
                                                </div>

                                                {scheduleType === 'weekly' && (
                                                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                                                        <button
                                                            type="button"
                                                            onClick={selectAllDays}
                                                            className="text-indigo-600 dark:text-indigo-400 hover:underline"
                                                        >
                                                            Every Day
                                                        </button>
                                                        <span className="text-slate-300">•</span>
                                                        <button
                                                            type="button"
                                                            onClick={selectWeekdays}
                                                            className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                                                        >
                                                            Weekdays
                                                        </button>
                                                    </div>
                                                )}
                                            </div>

                                            {scheduleType === 'weekly' && (
                                                <div className="grid grid-cols-7 gap-2">
                                                    {DAYS_OF_WEEK.map((day, i) => {
                                                        const active = habitDays.includes(i);
                                                        return (
                                                            <button
                                                                key={i}
                                                                type="button"
                                                                onClick={() => toggleDay(i)}
                                                                className={`w-full aspect-square rounded-2xl flex items-center justify-center text-xs font-bold transition-all ${
                                                                    active
                                                                        ? 'bg-indigo-600 text-white shadow-sm'
                                                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200'
                                                                }`}
                                                            >
                                                                {day}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            {scheduleType === 'monthly' && (
                                                <div className="space-y-2">
                                                    <div className="grid grid-cols-7 gap-1.5">
                                                        {Array.from({ length: 31 }, (_, i) => i + 1).map(day => {
                                                            const active = monthlyDays.includes(day);
                                                            return (
                                                                <button
                                                                    key={day}
                                                                    type="button"
                                                                    onClick={() => toggleMonthlyDay(day)}
                                                                    className={`w-full aspect-square rounded-xl flex items-center justify-center text-[11px] font-bold transition-all ${
                                                                        active
                                                                            ? 'bg-indigo-600 text-white shadow-sm'
                                                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200'
                                                                    }`}
                                                                >
                                                                    {day}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                    <p className="text-[11px] text-slate-400">{scheduleSummary}</p>
                                                </div>
                                            )}

                                            <div className="space-y-2.5 pt-1">
                                                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                                                    TIME OF DAY
                                                </label>
                                                <div className="grid grid-cols-2 gap-2.5">
                                                    {TIME_OPTIONS.map(time => {
                                                        const isSelected = habitTime === time.id;
                                                        return (
                                                            <button
                                                                key={time.id}
                                                                type="button"
                                                                onClick={() => setHabitTime(time.id)}
                                                                className={`p-3 rounded-2xl border flex items-center gap-3 text-left transition-all ${
                                                                    isSelected
                                                                        ? 'border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/30 ring-1 ring-indigo-500/20'
                                                                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-slate-300'
                                                                }`}
                                                            >
                                                                <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                                                                    isSelected
                                                                        ? 'bg-indigo-600 text-white'
                                                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                                                                }`}>
                                                                    <time.icon size={17} />
                                                                </div>
                                                                <span className="text-sm font-semibold text-slate-800 dark:text-white">{time.label}</span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* STEP 4: GOAL ALIGNMENT & DEPLOYMENT */}
                                    {habitWizardStep === 4 && (
                                        <div className="space-y-5 animate-in fade-in duration-200">
                                            <p className="text-sm font-normal text-slate-500 dark:text-slate-400">
                                                Optionally connect this habit to a goal, or track it standalone.
                                            </p>

                                            {/* Interactive Goal Sync Picker */}
                                            <div className="space-y-2">
                                                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                                                    CONNECT TO A GOAL
                                                </label>
                                                <div className="space-y-2 max-h-44 overflow-y-auto no-scrollbar pr-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => setLinkedGoalId('')}
                                                        className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition-all ${
                                                            !linkedGoalId
                                                                ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-400 ring-1 ring-indigo-500/20'
                                                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-lg">🌱</span>
                                                            <div>
                                                                <p className="text-sm font-semibold text-slate-900 dark:text-white">Standalone Habit</p>
                                                                <p className="text-[11px] text-slate-400">Independent routine, not tied to a single goal</p>
                                                            </div>
                                                        </div>
                                                        {!linkedGoalId && <CheckCircle2 size={18} className="text-indigo-600 dark:text-indigo-400 shrink-0" />}
                                                    </button>

                                                    {goals.map(g => {
                                                        const isSelected = linkedGoalId === g.id;
                                                        return (
                                                            <button
                                                                key={g.id}
                                                                type="button"
                                                                onClick={() => setLinkedGoalId(g.id)}
                                                                className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition-all ${
                                                                    isSelected
                                                                        ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-400 ring-1 ring-indigo-500/20'
                                                                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                                                                }`}
                                                            >
                                                                <div className="flex items-center gap-3 min-w-0">
                                                                    <Target size={18} className={isSelected ? 'text-indigo-600' : 'text-slate-400'} />
                                                                    <div className="min-w-0">
                                                                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{g.title}</p>
                                                                        <p className="text-[11px] text-slate-400">{g.category}</p>
                                                                    </div>
                                                                </div>
                                                                {isSelected && <CheckCircle2 size={18} className="text-indigo-600 dark:text-indigo-400 shrink-0" />}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>

                                            {/* GUILT-FREE REWARD */}
                                            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-3">
                                                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${hasReward ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                                                            <Gift size={16} />
                                                        </div>
                                                        <div>
                                                            <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                                                                <span>Guilt-Free Reward</span>
                                                                <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded">Premack Principle</span>
                                                            </h4>
                                                            <p className="text-[11px] text-slate-400">Earn what you love after doing what matters</p>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setHasReward(!hasReward)}
                                                        className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors shrink-0 ${hasReward ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-700'}`}
                                                    >
                                                        <div className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform ${hasReward ? 'translate-x-6' : 'translate-x-0'}`} />
                                                    </button>
                                                </div>

                                                {hasReward && (
                                                    <div className="bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5 animate-in fade-in duration-200">
                                                        <div className="space-y-1">
                                                            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                                Habit Goal (optional)
                                                            </label>
                                                            <div className="flex gap-1.5">
                                                                <input
                                                                    type="number"
                                                                    min="1"
                                                                    value={targetAmount}
                                                                    onChange={e => setTargetAmount(e.target.value)}
                                                                    placeholder="e.g. 20"
                                                                    className="w-20 bg-white dark:bg-slate-900 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 outline-none focus:border-indigo-500"
                                                                />
                                                                <input
                                                                    type="text"
                                                                    value={targetUnit}
                                                                    onChange={e => setTargetUnit(e.target.value)}
                                                                    placeholder="pages, min, reps"
                                                                    className="flex-1 bg-white dark:bg-slate-900 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 outline-none focus:border-indigo-500"
                                                                />
                                                            </div>
                                                        </div>
                                                        <div className="space-y-1">
                                                            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                                Reward Earned
                                                            </label>
                                                            <div className="flex gap-1.5">
                                                                <input
                                                                    type="number"
                                                                    min="1"
                                                                    value={rewardAmount}
                                                                    onChange={e => setRewardAmount(parseInt(e.target.value, 10) || 0)}
                                                                    className="w-16 bg-white dark:bg-slate-900 rounded-xl px-2 py-1.5 text-xs text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 outline-none focus:border-indigo-500"
                                                                />
                                                                <input
                                                                    type="text"
                                                                    value={rewardUnit}
                                                                    onChange={e => setRewardUnit(e.target.value)}
                                                                    placeholder="min"
                                                                    className="w-16 bg-white dark:bg-slate-900 rounded-xl px-2 py-1.5 text-xs text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 outline-none focus:border-indigo-500"
                                                                />
                                                                <input
                                                                    type="text"
                                                                    value={rewardTitle}
                                                                    onChange={e => setRewardTitle(e.target.value)}
                                                                    placeholder="Gaming"
                                                                    className="flex-1 bg-white dark:bg-slate-900 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 outline-none focus:border-indigo-500"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Habit Blueprint Preview */}
                                            <div className="bg-slate-50/70 dark:bg-slate-800/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                                                <div className="flex justify-between items-center">
                                                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                                                        <Zap size={13} className="text-amber-500" /> Habit Blueprint
                                                    </span>
                                                    <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-0.5 rounded-full">
                                                        {habitDuration}
                                                    </span>
                                                </div>
                                                <p className="text-sm font-medium text-slate-900 dark:text-white leading-snug">
                                                    {habitTrigger ? <span>After I <span className="font-bold">{habitTrigger}</span>, I will </span> : <span>I will </span>}
                                                    <span className="font-bold">{habitTitle || '...'}</span>.
                                                </p>
                                                <div className="flex flex-wrap gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                                                        <Tag size={11} className="text-amber-500" /> {habitCategory}
                                                    </span>
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                                                        <Sun size={11} className="text-amber-500" /> {habitTime}
                                                    </span>
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                                                        <Calendar size={11} className="text-rose-500" /> {scheduleSummary}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* Modal Footer */}
                        {!isPairingReward && (
                            <div className="pt-5 flex items-center gap-3">
                                {editingHabitId && (
                                    <button
                                        type="button"
                                        onClick={handleDeleteHabit}
                                        className="p-3 rounded-full border border-red-200 dark:border-red-900/60 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-all shrink-0"
                                        title="Delete Habit"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                )}
                                {habitWizardStep > 1 && (
                                    <button
                                        type="button"
                                        onClick={() => setHabitWizardStep(prev => prev - 1)}
                                        className="px-5 py-3 rounded-full border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm transition-all hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 shrink-0"
                                    >
                                        <ArrowLeft size={15} /> Back
                                    </button>
                                )}

                                {habitWizardStep < 4 ? (
                                    <button 
                                        type="button" 
                                        disabled={habitWizardStep === 1 && !habitTitle.trim()}
                                        onClick={() => setHabitWizardStep(prev => prev + 1)}
                                        className="flex-1 bg-indigo-600 text-white py-3 px-5 rounded-full font-semibold text-sm transition-all hover:bg-indigo-700 disabled:bg-indigo-300 dark:disabled:bg-indigo-900/50 flex items-center justify-center gap-2 shadow-md shadow-indigo-500/20"
                                    >
                                        <span>Next: {habitWizardStep === 1 ? 'Category' : habitWizardStep === 2 ? 'Timing' : 'Connect Goal'}</span>
                                        <ArrowRight size={15} />
                                    </button>
                                ) : (
                                    <button 
                                        type="button"
                                        disabled={submittingHabit || !habitTitle.trim()}
                                        onClick={() => handleSaveHabit()}
                                        className="flex-1 bg-indigo-600 text-white py-3 px-5 rounded-full font-semibold text-sm transition-all hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2 shadow-md shadow-indigo-500/20"
                                    >
                                        <Sparkles size={15} />
                                        <span>{submittingHabit ? 'Saving...' : 'Save Habit'}</span>
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </>
    );
};
