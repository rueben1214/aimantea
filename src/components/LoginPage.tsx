import React, { useState, useEffect, useRef } from 'react';
import {
  Lock,
  User,
  GraduationCap,
  ArrowRight,
  AlertCircle,
  KeyRound,
  Search,
  X,
  Check,
  UserPlus,
  RefreshCw,
  Eye,
  EyeOff,
  BriefcaseBusiness,
  Wrench,
  Radar,
  Database,
} from 'lucide-react';

interface PublicClassOption {
  id: string;
  name: string;
}

interface StudentLookupItem {
  name: string;
  studentNumber: string;
  classes: string[];
}

const HAN_CHAR_RE = /\p{Script=Han}/u;

function isLookupNameValid(rawName: string): boolean {
  const trimmed = rawName.trim();
  if (!trimmed || trimmed.length > 64) return false;
  return HAN_CHAR_RE.test(trimmed) || trimmed.replace(/\s+/g, '').length >= 2;
}

interface LoginPageProps {
  onLoginSuccess: (session: {
    role: 'teacher' | 'student' | 'administrator';
    userId?: string;
    username?: string;
    subRole?: 'administrator' | 'teacher';
    name: string;
    studentId?: string;
    email?: string;
  }) => void;
  lang: 'zh' | 'en';
}

interface LoginSiteInfo {
  siteName: string;
  slogan: string;
  logoUrl: string | null;
}

export const LoginPage = React.memo(function LoginPage({ onLoginSuccess, lang }: LoginPageProps) {
  const [siteInfo, setSiteInfo] = useState<LoginSiteInfo | null>(null);
  // 种子账号仍在用默认口令（口令 = 用户名）时才为真 —— 服务端判定，改密后自动转 false
  const [defaultSeedAccounts, setDefaultSeedAccounts] = useState<string[]>([]);

  // 统一登录状态：教工用户名、管理员用户名和学生学号共用一个账号输入框，
  // 由后端根据 users / students 账号类型返回对应会话。
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [allowPublicStudentLookup, setAllowPublicStudentLookup] = useState(true);
  const [isLookupOpen, setIsLookupOpen] = useState(false);
  const [publicClasses, setPublicClasses] = useState<PublicClassOption[]>([]);
  const [classesLoading, setClassesLoading] = useState(false);
  const [lookupName, setLookupName] = useState('');
  const [lookupClassId, setLookupClassId] = useState('');
  const [lookupResults, setLookupResults] = useState<StudentLookupItem[]>([]);
  const [lookupTruncated, setLookupTruncated] = useState(false);
  const [lookupHasSearched, setLookupHasSearched] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [allowTeacherRegistration, setAllowTeacherRegistration] = useState(false);

  // 教师自助注册弹窗状态（申请提交后进入待审核，不能直接登录）
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [regUsername, setRegUsername] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regNote, setRegNote] = useState('');
  const [regError, setRegError] = useState('');
  const [regSuccess, setRegSuccess] = useState(false);
  const [regSubmitting, setRegSubmitting] = useState(false);

  const lookupDialogRef = useRef<HTMLDialogElement>(null);
  const lookupInputRef = useRef<HTMLInputElement>(null);
  const studentPasswordInputRef = useRef<HTMLInputElement>(null);
  const registerDialogRef = useRef<HTMLDialogElement>(null);
  const registerUsernameRef = useRef<HTMLInputElement>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const fetchSiteInfo = async () => {
      try {
        const res = await fetch('/api/site-settings');
        if (res.ok) {
          const data = await res.json();
          setSiteInfo(data);
          setAllowPublicStudentLookup(data?.allowPublicStudentLookup !== false);
          setAllowTeacherRegistration(data?.allowTeacherRegistration === true);
        }
      } catch (err) {
        console.warn('Failed to fetch site settings for login branding:', err);
      }
    };
    fetchSiteInfo();
  }, []);

  useEffect(() => {
    const fetchSeedStatus = async () => {
      try {
        const res = await fetch('/api/auth/seed-status');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.defaultAccounts)) {
            setDefaultSeedAccounts(data.defaultAccounts);
          }
        }
      } catch {
        // Ignored on public status check
      }
    };
    fetchSeedStatus();
  }, []);

  const handleUnifiedLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalAccount = account.trim();
    const finalPassword = password.trim();
    setLoginError('');

    if (!finalAccount) {
      setLoginError(lang === 'zh' ? '请输入账号' : 'Please enter your account');
      return;
    }
    if (!finalPassword) {
      setLoginError(lang === 'zh' ? '请输入密码' : 'Please enter your password');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entrance: 'unified',
          account: finalAccount,
          username: finalAccount,
          studentId: finalAccount,
          password: finalPassword,
          rememberMe,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        onLoginSuccess(data.session);
      } else {
        const errData = await res.json().catch(() => ({}));
        setLoginError(
          errData.error || (lang === 'zh' ? '账号或密码错误，请重试' : 'Incorrect account or password'),
        );
      }
    } catch {
      setLoginError(lang === 'zh' ? '网络连接异常，请重试' : 'Network connection failure. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const fetchPublicClasses = async () => {
    setClassesLoading(true);
    try {
      const res = await fetch('/api/auth/public-classes');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.items)) {
          setPublicClasses(data.items);
        }
      }
    } catch {
      // 公开班级列表加载失败时保留「全部班级」过滤，不阻塞按姓名查询
    } finally {
      setClassesLoading(false);
    }
  };

  const openLookupDialog = () => {
    setLookupError('');
    setIsLookupOpen(true);
    const el = lookupDialogRef.current;
    if (el) {
      if (typeof el.showModal === 'function') {
        if (!el.open) el.showModal();
      } else {
        el.setAttribute('open', '');
      }
    }
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => lookupInputRef.current?.focus());
    } else {
      lookupInputRef.current?.focus();
    }
    if (publicClasses.length === 0) {
      void fetchPublicClasses();
    }
  };

  const closeLookupDialog = () => {
    const el = lookupDialogRef.current;
    if (el) {
      if (typeof el.close === 'function' && el.open) {
        el.close();
      } else {
        el.removeAttribute('open');
      }
    }
    setIsLookupOpen(false);
  };

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    if (!isLookupNameValid(lookupName)) {
      setLookupError(
        lang === 'zh'
          ? '请输入至少 2 个字符（或至少 1 个汉字）进行查询'
          : 'Please enter at least 2 characters (or 1 Chinese character)',
      );
      lookupInputRef.current?.focus();
      return;
    }

    setLookupLoading(true);
    try {
      const params = new URLSearchParams({ name: lookupName.trim() });
      if (lookupClassId) {
        params.set('classId', lookupClassId);
      }
      const res = await fetch(`/api/auth/student-lookup?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLookupResults([]);
        setLookupTruncated(false);
        setLookupHasSearched(false);
        setLookupError(
          data?.error || (lang === 'zh' ? '查询失败，请稍后重试' : 'Lookup failed. Please try again later.'),
        );
        return;
      }
      setLookupResults(Array.isArray(data?.items) ? data.items : []);
      setLookupTruncated(Boolean(data?.truncated));
      setLookupHasSearched(true);
    } catch {
      setLookupError(lang === 'zh' ? '网络连接异常，请重试' : 'Network connection failure. Please try again.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSelectLookedUpStudent = (studentNumber: string) => {
    setAccount(studentNumber);
    setLoginError('');
    closeLookupDialog();
    studentPasswordInputRef.current?.focus();
  };

  const openRegisterDialog = () => {
    setRegError('');
    setRegSuccess(false);
    setIsRegisterOpen(true);
    const el = registerDialogRef.current;
    if (el) {
      if (typeof el.showModal === 'function') {
        if (!el.open) el.showModal();
      } else {
        el.setAttribute('open', '');
      }
    }
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => registerUsernameRef.current?.focus());
    } else {
      registerUsernameRef.current?.focus();
    }
  };

  const closeRegisterDialog = () => {
    const el = registerDialogRef.current;
    if (el) {
      if (typeof el.close === 'function' && el.open) {
        el.close();
      } else {
        el.removeAttribute('open');
      }
    }
    setIsRegisterOpen(false);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    if (regPassword !== regConfirmPassword) {
      setRegError(lang === 'zh' ? '两次输入的密码不一致' : 'Passwords do not match');
      return;
    }
    setRegSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: regUsername.trim(),
          name: regName.trim(),
          email: regEmail.trim() || undefined,
          password: regPassword,
          confirmPassword: regConfirmPassword,
          note: regNote.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setRegSuccess(true);
        setRegPassword('');
        setRegConfirmPassword('');
        return;
      }
      setRegError(
        data?.error || (lang === 'zh' ? '提交失败，请稍后重试' : 'Submission failed. Please try again later.'),
      );
    } catch {
      setRegError(lang === 'zh' ? '网络连接异常，请重试' : 'Network connection failure. Please try again.');
    } finally {
      setRegSubmitting(false);
    }
  };

  const platformName = siteInfo?.siteName?.trim() || 'Aiiama';

  const featureCards = [
    {
      icon: BriefcaseBusiness,
      title: lang === 'zh' ? '人才培养方案' : 'Training Plan',
      desc:
        lang === 'zh'
          ? '导入方案自动拆出能力标准，作为配课与能力评价的统一基准。'
          : 'Turn training plans into competency standards for courses and assessment.',
    },
    {
      icon: Wrench,
      title: lang === 'zh' ? 'AI 实训闭环' : 'AI Practice Loop',
      desc:
        lang === 'zh'
          ? '理论精讲、实操演练、AI 复盘评测，在同一条主线上走完。'
          : 'Theory, hands-on practice and AI review in one continuous workflow.',
    },
    {
      icon: Radar,
      title: lang === 'zh' ? '能力画像' : 'Competency Profile',
      desc:
        lang === 'zh'
          ? '教师复核后的成绩逐维沉淀成雷达，每一分都能追溯到作品。'
          : 'Verified results become traceable competency radar profiles.',
    },
    {
      icon: Database,
      title: lang === 'zh' ? '校本内容' : 'School-based Content',
      desc:
        lang === 'zh'
          ? '学校自建课程与材料，自动挂接到方案的能力点与知识点。'
          : 'Self-built courses and materials linked to competencies and knowledge points.',
    },
  ];

  const brandBlock = (
    <div key="brand" data-login-region="brand" className="text-left">
      {siteInfo?.logoUrl ? (
        <img
          src={siteInfo.logoUrl}
          alt={platformName}
          width={52}
          height={52}
          fetchPriority="high"
          decoding="async"
          className="h-[52px] w-[52px] object-contain rounded-2xl"
        />
      ) : (
        <div className="mb-5 inline-flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-500 text-white shadow-lg shadow-blue-500/20">
          <GraduationCap size={30} />
        </div>
      )}
      <div className="mb-3 flex items-center gap-2">
        <span className="text-[26px] font-black tracking-tight text-slate-900">{platformName}</span>
      </div>
      <h1 className="text-[34px] font-black leading-[1.22] tracking-tight text-slate-900 sm:text-[40px]">
        {lang === 'zh' ? (
          <>
            能力导向的
            <br />
            AI 人才培养实训平台
          </>
        ) : (
          <>
            Competency-oriented
            <br />
            AI Talent Training Platform
          </>
        )}
      </h1>
      <p className="mt-4 text-[15px] leading-7 text-slate-500">
        {siteInfo?.slogan ||
          (lang === 'zh'
            ? '从人才培养方案到实训、评测、上岗，一条主线走完。'
            : 'From training plans to practice, assessment and employment.')}
      </p>

      <div className="mt-8 grid max-w-[560px] grid-cols-1 gap-3 sm:grid-cols-2">
        {featureCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="rounded-2xl border border-white/70 bg-white/70 p-4 shadow-[0_10px_30px_rgba(79,70,229,0.06)] backdrop-blur-sm"
            >
              <Icon size={19} className="mb-2.5 text-blue-600" />
              <div className="text-[15px] font-bold text-slate-900">{card.title}</div>
              <p className="mt-1.5 text-xs leading-5 text-slate-500">{card.desc}</p>
            </div>
          );
        })}
      </div>
      <p className="mt-7 text-xs text-slate-400">
        {lang === 'zh' ? '由 AI 教学能力引擎驱动' : 'Powered by the AI teaching engine'}
      </p>
    </div>
  );

  const seedHintBlock =
    defaultSeedAccounts.length > 0 ? (
      <div
        key="seed-hint"
        data-login-region="seed-hint"
        className="mt-5 rounded-xl border border-amber-500/35 bg-amber-500/90 p-3 text-xs text-amber-900 flex items-start gap-2"
        id="login_default_credential_hint"
      >
        <KeyRound size={14} className="mt-0.5 shrink-0" />
        <div className="min-w-0 space-y-1">
          <p className="font-bold">
            {lang === 'zh' ? '首次安装？可以直接用默认口令登录' : 'First run? Sign in with the default password'}
          </p>
          <p className="break-all font-mono">{defaultSeedAccounts.map((name) => `${name} / ${name}`).join('  ·  ')}</p>
          <p className="leading-relaxed opacity-85">
            {lang === 'zh'
              ? '口令与账号名相同。登录后会强制你改密，改完这条提示自动消失。'
              : 'Password equals the username. You will be required to change it right after signing in.'}
          </p>
        </div>
      </div>
    ) : null;

  const authFormBlock = (
    <div key="auth-form" data-login-region="auth-form">
      <form onSubmit={handleUnifiedLogin} className="space-y-5">
        {loginError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-700"
          >
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            <span>{loginError}</span>
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="unified-account" className="text-sm font-medium text-slate-700">
            {lang === 'zh' ? '账号' : 'Account'}
          </label>
          <input
            id="unified-account"
            name="account"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            placeholder={lang === 'zh' ? '教师 / 管理员用户名或学生学号' : 'Staff username or student number'}
            className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
            required
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="unified-password" className="text-sm font-medium text-slate-700">
            {lang === 'zh' ? '密码' : 'Password'}
          </label>
          <div className="relative">
            <input
              ref={studentPasswordInputRef}
              id="unified-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={lang === 'zh' ? '请输入密码' : 'Enter your password'}
              className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 pr-11 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? (lang === 'zh' ? '隐藏密码' : 'Hide password') : lang === 'zh' ? '显示密码' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-700"
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-slate-900 accent-slate-900"
            />
            {lang === 'zh' ? '记住我（7 天内免登录）' : 'Remember me for 7 days'}
          </label>
          {allowPublicStudentLookup && (
            <button
              type="button"
              onClick={openLookupDialog}
              className="shrink-0 text-xs font-medium text-blue-600 transition hover:text-blue-800"
            >
              {lang === 'zh' ? '忘记学号？' : 'Find student ID'}
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          data-theme-control="submit"
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 text-sm font-bold text-white shadow-lg shadow-slate-900/15 transition hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? (
            lang === 'zh' ? (
              '登录中...'
            ) : (
              'Signing in...'
            )
          ) : lang === 'zh' ? (
            '登录'
          ) : (
            'Sign In'
          )}
          {!submitting && <ArrowRight size={16} />}
        </button>

        {allowTeacherRegistration && (
          <div className="text-center">
            <button
              type="button"
              onClick={openRegisterDialog}
              className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs font-semibold text-blue-600 transition hover:text-blue-800"
            >
              <UserPlus size={12} aria-hidden="true" />
              <span>{lang === 'zh' ? '申请教师账号' : 'Apply for a teacher account'}</span>
            </button>
          </div>
        )}
      </form>
    </div>
  );

  return (
    <main
      id="login_page_container"
      data-theme-bg-canvas="login"
      data-login-arrangement="unified-split"
      className="relative min-h-screen overflow-hidden font-sans text-slate-900"
      style={{
        background:
          'radial-gradient(circle at 12% 12%, rgba(196,181,253,0.42), transparent 34%), radial-gradient(circle at 88% 18%, rgba(191,219,254,0.5), transparent 32%), linear-gradient(135deg, #f5f3ff 0%, #f8fbff 48%, #eefaf8 100%)',
      }}
    >
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1180px] flex-col justify-center gap-10 px-5 py-10 lg:flex-row lg:items-center lg:justify-between lg:gap-16 lg:px-10">
        <section className="min-w-0 flex-1">
          {brandBlock}
          {seedHintBlock}
        </section>

        <section className="w-full max-w-[430px] shrink-0">
          <div
            id="login_card"
            data-theme-surface="card"
            className="rounded-[22px] border border-white/80 bg-white/95 p-8 shadow-[0_24px_70px_rgba(30,41,59,0.14)] backdrop-blur-xl sm:p-9"
          >
            <h2 className="mb-7 text-[26px] font-black tracking-tight text-slate-950">
              {lang === 'zh' ? '登录' : 'Sign In'}
            </h2>
            {authFormBlock}
          </div>
        </section>
      </div>

      {/* 原生模态 <dialog>（独立于登录 <form>，避免表单嵌套） */}
      <dialog
        ref={lookupDialogRef}
        id="student-lookup-dialog"
        aria-labelledby="student-lookup-dialog-title"
        {...({ closedby: 'any' } as Record<string, string>)}
        onClose={() => {
          if (lookupDialogRef.current) {
            lookupDialogRef.current.returnValue = '';
          }
          setIsLookupOpen(false);
        }}
        onPointerDown={(e) => {
          if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;
          const rect = e.currentTarget.getBoundingClientRect();
          pressedOutsideRef.current =
            e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
        }}
        onPointerUp={(e) => {
          if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const releasedOutside =
            e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
          if (pressedOutsideRef.current && releasedOutside) {
            closeLookupDialog();
          }
          pressedOutsideRef.current = false;
        }}
        className="m-auto w-[calc(100vw-2rem)] max-w-md rounded-2xl border border-theme bg-surface text-main shadow-2xl p-0 overflow-hidden"
      >
        {isLookupOpen && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-theme/15 text-primary-ink">
                  <Search size={16} aria-hidden="true" />
                </span>
                <h2 id="student-lookup-dialog-title" className="text-base font-bold text-main truncate">
                  {lang === 'zh' ? '自助查询学号' : 'Student ID Lookup'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeLookupDialog}
                aria-label={lang === 'zh' ? '关闭学号查询弹窗' : 'Close student ID lookup dialog'}
                className="p-1.5 rounded-lg text-muted hover:text-main hover:bg-surface-secondary transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <form
              role="search"
              onSubmit={handleLookupSubmit}
              className="space-y-3"
              aria-labelledby="student-lookup-dialog-title"
            >
              <div className="space-y-1.5">
                <label htmlFor="student-lookup-class" className="text-xs font-medium text-muted block">
                  {lang === 'zh' ? '所在班级（可选，用于区分重名）' : 'Class (optional, narrows duplicate names)'}
                </label>
                <select
                  id="student-lookup-class"
                  name="classId"
                  value={lookupClassId}
                  onChange={(e) => setLookupClassId(e.target.value)}
                  disabled={classesLoading}
                  className="w-full bg-surface-secondary border border-theme focus:border-primary-theme focus:ring-1 focus:ring-primary-theme rounded-xl text-xs sm:text-sm p-2.5 text-main outline-none transition-colors cursor-pointer"
                >
                  <option value="">{lang === 'zh' ? '全部班级' : 'All classes'}</option>
                  {publicClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="student-lookup-name" className="text-xs font-medium text-muted block">
                  {lang === 'zh' ? '学生姓名' : 'Student Name'}{' '}
                  <span className="text-rose-500" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  ref={lookupInputRef}
                  id="student-lookup-name"
                  name="studentName"
                  type="search"
                  autoFocus
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="search"
                  maxLength={64}
                  required
                  aria-describedby="student-lookup-name-help"
                  aria-invalid={lookupError ? 'true' : undefined}
                  value={lookupName}
                  onChange={(e) => {
                    setLookupName(e.target.value);
                    if (lookupError) setLookupError('');
                  }}
                  placeholder={lang === 'zh' ? '输入姓名或名字关键词（如：张伟）' : 'Enter student name or keyword'}
                  className="w-full bg-surface-secondary border border-theme focus:border-primary-theme focus:ring-1 focus:ring-primary-theme rounded-xl text-xs sm:text-sm p-2.5 text-main outline-none placeholder-muted transition-colors"
                />
                <p id="student-lookup-name-help" className="text-xs text-subtle">
                  {lang === 'zh'
                    ? '支持精确或模糊匹配，至少输入 2 个字符（或 1 个汉字），单次最多展示 10 条记录。'
                    : 'Exact or partial match (at least 2 characters or 1 Chinese character; up to 10 results).'}
                </p>
              </div>

              <button
                type="submit"
                disabled={lookupLoading}
                className="w-full bg-primary-theme hover:opacity-95 disabled:opacity-50 text-white font-bold py-2.5 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
              >
                <Search size={14} aria-hidden="true" />
                <span>
                  {lookupLoading
                    ? lang === 'zh'
                      ? '正在查询...'
                      : 'Searching...'
                    : lang === 'zh'
                      ? '查询学号'
                      : 'Look Up Student ID'}
                </span>
              </button>
            </form>

            <div role="status" aria-live="polite" className="space-y-2">
              {lookupError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs rounded-xl flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
                  <span>{lookupError}</span>
                </div>
              )}

              {!lookupError && lookupHasSearched && lookupResults.length === 0 && (
                <div className="p-4 rounded-xl border border-theme bg-surface-secondary text-center text-xs text-muted">
                  {lang === 'zh'
                    ? '未找到匹配的学生记录，请检查姓名拼写或切换班级后再试。'
                    : 'No matching student found. Please check the spelling or try another class.'}
                </div>
              )}

              {lookupTruncated && (
                <div className="p-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs">
                  {lang === 'zh'
                    ? '匹配结果超过 10 条，仅展示前 10 条。请输入更完整的姓名或选择班级缩小范围。'
                    : 'More than 10 matches found (showing top 10). Enter a fuller name or select a class to narrow results.'}
                </div>
              )}
            </div>

            {lookupResults.length > 0 && (
              <ul
                className="max-h-60 overflow-y-auto space-y-2 pr-0.5"
                aria-label={lang === 'zh' ? '查询结果' : 'Lookup results'}
              >
                {lookupResults.map((item) => {
                  const classLabel =
                    item.classes.length > 0
                      ? item.classes.join(lang === 'zh' ? '、' : ', ')
                      : lang === 'zh'
                        ? '未分班'
                        : 'Unassigned';
                  return (
                    <li
                      key={`${item.studentNumber}-${item.name}`}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-theme bg-surface-secondary/70"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-main truncate">{item.name}</span>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-surface border border-theme text-muted truncate max-w-[12rem]">
                            {classLabel}
                          </span>
                        </div>
                        <p className="text-xs text-primary-ink">
                          {lang === 'zh' ? '学号：' : 'ID: '}
                          <span className="font-mono font-semibold select-all">{item.studentNumber}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectLookedUpStudent(item.studentNumber)}
                        className="shrink-0 px-3 py-1.5 rounded-lg bg-primary-theme hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                      >
                        <Check size={13} aria-hidden="true" />
                        <span>{lang === 'zh' ? '使用此学号' : 'Use ID'}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </dialog>

      {/* 原生模态 <dialog>：教师自助注册申请（提交后进入管理员审核，不能直接登录） */}
      <dialog
        ref={registerDialogRef}
        id="teacher-register-dialog"
        aria-labelledby="register-dialog-title"
        {...({ closedby: 'any' } as Record<string, string>)}
        onClose={() => {
          if (registerDialogRef.current) {
            registerDialogRef.current.returnValue = '';
          }
          setIsRegisterOpen(false);
        }}
        onPointerDown={(e) => {
          if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;
          const rect = e.currentTarget.getBoundingClientRect();
          pressedOutsideRef.current =
            e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
        }}
        onPointerUp={(e) => {
          if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const releasedOutside =
            e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
          if (pressedOutsideRef.current && releasedOutside) {
            closeRegisterDialog();
          }
          pressedOutsideRef.current = false;
        }}
        className="m-auto w-[calc(100vw-2rem)] max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-theme bg-surface text-main shadow-2xl p-0"
      >
        {isRegisterOpen && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-theme/15 text-primary-ink">
                  <UserPlus size={16} aria-hidden="true" />
                </span>
                <h2 id="register-dialog-title" className="text-base font-bold text-main truncate">
                  {lang === 'zh' ? '申请教师账号' : 'Apply for a Teacher Account'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeRegisterDialog}
                aria-label={lang === 'zh' ? '关闭注册申请弹窗' : 'Close registration dialog'}
                className="p-1.5 rounded-lg text-muted hover:text-main hover:bg-surface-secondary transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {regSuccess ? (
              <div className="space-y-3">
                <div
                  role="status"
                  aria-live="polite"
                  className="p-3 bg-emerald-500/10 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs rounded-xl flex items-start gap-2"
                >
                  <Check size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-bold">{lang === 'zh' ? '申请已提交' : 'Application submitted'}</p>
                    <p className="leading-relaxed">
                      {lang === 'zh'
                        ? '管理员审核通过后，即可用申请时填写的用户名与密码登录。'
                        : 'Once an administrator approves it, you can sign in with the username and password you just set.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeRegisterDialog}
                  className="w-full bg-primary-theme hover:opacity-95 text-white font-bold py-2.5 px-4 rounded-xl text-xs sm:text-sm transition-all cursor-pointer shadow-sm"
                >
                  {lang === 'zh' ? '关闭' : 'Close'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3" aria-labelledby="register-dialog-title">
                {regError && (
                  <div
                    role="alert"
                    className="p-3 bg-rose-500/10 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs rounded-xl flex items-center gap-2"
                  >
                    <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
                    <span>{regError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="register-username" className="text-xs font-medium text-muted block">
                    {lang === 'zh' ? '登录用户名' : 'Username'}{' '}
                    <span className="text-rose-500" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <p id="register-username-hint" className="text-xs text-subtle">
                    {lang === 'zh'
                      ? '3–32 位字母、数字、下划线、点或短横线'
                      : '3-32 characters: letters, digits, underscore, dot or hyphen'}
                  </p>
                  <input
                    ref={registerUsernameRef}
                    id="register-username"
                    name="username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={32}
                    pattern="[A-Za-z0-9_.-]{3,32}"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-describedby="register-username-hint"
                    value={regUsername}
                    onChange={(e) => {
                      setRegUsername(e.target.value);
                      if (regError) setRegError('');
                    }}
                    placeholder={lang === 'zh' ? '用于登录的唯一用户名' : 'Unique username for signing in'}
                    className="w-full bg-surface-secondary border border-theme focus:border-primary-theme focus:ring-1 focus:ring-primary-theme rounded-xl text-xs sm:text-sm p-2.5 text-main outline-none placeholder-muted transition-colors [&:user-invalid]:border-rose-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="register-name" className="text-xs font-medium text-muted block">
                    {lang === 'zh' ? '显示名称' : 'Display Name'}{' '}
                    <span className="text-rose-500" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <input
                    id="register-name"
                    name="name"
                    type="text"
                    required
                    maxLength={40}
                    autoComplete="name"
                    value={regName}
                    onChange={(e) => {
                      setRegName(e.target.value);
                      if (regError) setRegError('');
                    }}
                    placeholder={lang === 'zh' ? '例如：张老师' : 'e.g. Ms. Zhang'}
                    className="w-full bg-surface-secondary border border-theme focus:border-primary-theme focus:ring-1 focus:ring-primary-theme rounded-xl text-xs sm:text-sm p-2.5 text-main outline-none placeholder-muted transition-colors [&:user-invalid]:border-rose-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="register-email" className="text-xs font-medium text-muted block">
                    {lang === 'zh' ? '邮箱（可选）' : 'Email (optional)'}
                  </label>
                  <input
                    id="register-email"
                    name="email"
                    type="email"
                    maxLength={254}
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => {
                      setRegEmail(e.target.value);
                      if (regError) setRegError('');
                    }}
                    placeholder="you@example.com"
                    className="w-full bg-surface-secondary border border-theme focus:border-primary-theme focus:ring-1 focus:ring-primary-theme rounded-xl text-xs sm:text-sm p-2.5 text-main outline-none placeholder-muted transition-colors [&:user-invalid]:border-rose-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="register-password" className="text-xs font-medium text-muted block">
                    {lang === 'zh' ? '登录密码' : 'Password'}{' '}
                    <span className="text-rose-500" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <p id="register-password-hint" className="text-xs text-subtle">
                    {lang === 'zh'
                      ? '至少 8 位，需同时包含字母和数字，且不能与用户名相同'
                      : 'At least 8 characters with letters and digits, different from the username'}
                  </p>
                  <input
                    id="register-password"
                    name="password"
                    type="password"
                    required
                    minLength={8}
                    pattern="(?=.*[A-Za-z])(?=.*[0-9]).{8,}"
                    autoComplete="new-password"
                    aria-describedby="register-password-hint"
                    value={regPassword}
                    onChange={(e) => {
                      setRegPassword(e.target.value);
                      if (regError) setRegError('');
                    }}
                    placeholder={lang === 'zh' ? '设置登录密码' : 'Set a password'}
                    className="w-full bg-surface-secondary border border-theme focus:border-primary-theme focus:ring-1 focus:ring-primary-theme rounded-xl text-xs sm:text-sm p-2.5 text-main outline-none placeholder-muted transition-colors [&:user-invalid]:border-rose-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="register-confirm-password" className="text-xs font-medium text-muted block">
                    {lang === 'zh' ? '确认密码' : 'Confirm Password'}{' '}
                    <span className="text-rose-500" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <input
                    id="register-confirm-password"
                    name="confirmPassword"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={regConfirmPassword}
                    onChange={(e) => {
                      setRegConfirmPassword(e.target.value);
                      if (regError) setRegError('');
                    }}
                    placeholder={lang === 'zh' ? '再次输入密码' : 'Repeat the password'}
                    className="w-full bg-surface-secondary border border-theme focus:border-primary-theme focus:ring-1 focus:ring-primary-theme rounded-xl text-xs sm:text-sm p-2.5 text-main outline-none placeholder-muted transition-colors [&:user-invalid]:border-rose-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="register-note" className="text-xs font-medium text-muted block">
                    {lang === 'zh' ? '申请说明（可选）' : 'Application Note (optional)'}
                  </label>
                  <textarea
                    id="register-note"
                    name="note"
                    rows={2}
                    maxLength={500}
                    value={regNote}
                    onChange={(e) => {
                      setRegNote(e.target.value);
                      if (regError) setRegError('');
                    }}
                    placeholder={
                      lang === 'zh' ? '任教学科、学校等，方便管理员审核' : 'Subject, school, etc. to help review'
                    }
                    className="w-full bg-surface-secondary border border-theme focus:border-primary-theme focus:ring-1 focus:ring-primary-theme rounded-xl text-xs sm:text-sm p-2.5 text-main outline-none placeholder-muted transition-colors resize-y [&:user-invalid]:border-rose-500"
                  />
                </div>

                <p className="text-xs text-subtle leading-relaxed">
                  {lang === 'zh'
                    ? '提交后需等待管理员审核，审核通过前无法登录。'
                    : 'Your application will be reviewed by an administrator before you can sign in.'}
                </p>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={closeRegisterDialog}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-muted border border-theme hover:bg-surface-secondary transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                  >
                    {lang === 'zh' ? '取消' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={regSubmitting}
                    className="bg-primary-theme hover:opacity-95 disabled:opacity-50 text-white font-bold py-2 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
                  >
                    {regSubmitting && <RefreshCw size={13} className="animate-spin" aria-hidden="true" />}
                    <span>
                      {regSubmitting
                        ? lang === 'zh'
                          ? '提交中...'
                          : 'Submitting...'
                        : lang === 'zh'
                          ? '提交申请'
                          : 'Submit Application'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </dialog>
    </main>
  );
});
