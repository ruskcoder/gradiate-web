import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { KeyRound, Ticket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Field, FieldGroup, FieldLabel, FieldSet } from '@/components/ui/field';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemHeader,
  ItemTitle,
  ItemSubtitle,
  ItemGroup,
} from '@/components/ui/item';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import '@/assets/css/login.css';
import Wallpaper from '@/assets/wallpaper.jpg';
import HacLogo from '@/assets/img/hac.png';
import SkywardLogo from '@/assets/img/skyward.png';
import PowerschoolLogo from '@/assets/img/powerschool.png';
import CanvasLogo from '@/assets/img/canvas.png';
import ClassLinkLogo from '@/assets/img/classlink.png';
import MicrosoftMark from '@/assets/img/microsoft.png';
import {
  BUILT_IN_DISTRICTS,
  CLASSLINK_LAUNCHPAD_BASE,
  classlinkCodeFromLink,
  DISTRICTS_URLS,
  parseLoginMethods,
  PLATFORMS,
  PLATFORM_MAPPING,
} from '@/lib/constants';
import { fetchAuthMethods, fetchDistrictDetails, login } from '@/lib/grades-api';
import { accountKey, useStore, homePath } from '@/lib/store';
import { showWebNotificationsForUser } from '@/App';
import MfaPrompt from '@/components/custom/mfa-prompt';

const PLATFORM_LOGOS = {
  hac: HacLogo,
  'skyward-legacy': SkywardLogo,
  powerschool: PowerschoolLogo,
  canvas: CanvasLogo,
};

function MicrosoftLogo() {
  return <img src={MicrosoftMark} alt="" className="block h-4 w-4" />;
}

// Horizontal slide between wizard steps. Both steps are on screen during the
// move: the old one is pushed out as the new one follows it in (dir = 1 forward →
// in from the right). Duration and curve match the height transition on
// .login-step-viewport in login.css, so the card grows as part of the same motion.
const STEP_TRANSITION = { duration: 0.8, ease: [0.4, 0, 0.1, 1] };
const stepVariants = {
  enter: (dir) => ({ x: `${dir * 100}%` }),
  center: { x: '0%' },
  exit: (dir) => ({ x: `${dir * -100}%` }),
};

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // The saved account whose sign-in stopped working, or null for a new login. It
  // comes from the store, never the URL: a link that could prefill the portal
  // address would send the password typed here to whatever host it named.
  const [reauthUser, setReauthUser] = useState(() =>
    searchParams.get('reason') === 'password_expired' ? useStore.getState().currentUser() : null
  );
  const isReauth = !!reauthUser;
  // Signed in already, so this page is adding another account.
  const hadAccounts = useStore((s) => s.users.length > 0 && s.currentUserIndex !== -1);

  // --- Wizard navigation -----------------------------------------------------
  const [step, setStep] = useState(isReauth ? 'form' : 'entry');
  const [dir, setDir] = useState(1);
  const historyRef = useRef([]);

  const go = (next) => {
    historyRef.current.push(step);
    setDir(1);
    setStep(next);
  };
  const back = () => {
    const prev = historyRef.current.pop();
    setDir(-1);
    setStep(prev ?? 'entry');
  };

  // --- Selection / form state ------------------------------------------------
  const [platform, setPlatform] = useState(reauthUser?.platform || 'hac');
  const [loginType, setLoginType] = useState(reauthUser?.loginType || 'credentials');
  const [fromCustom, setFromCustom] = useState(false);
  const [districtName, setDistrictName] = useState(reauthUser?.district || '');
  const [link, setLink] = useState(reauthUser?.link || '');
  const [code, setCode] = useState(reauthUser?.code || '');

  const [username, setUsername] = useState(reauthUser?.username || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(
    !isReauth
      ? null
      : reauthUser.loginType === 'token'
        ? 'Your Canvas access token no longer works. Please paste a new one.'
        : 'Your password or 2FA has changed. Please log in again.'
  );

  // Which sign-in methods the selected district offers (parsed from its slash
  // `loginType`, or discovered via /authMethods for a Custom link). Microsoft is
  // disabled on the web (mobile-only) but still gets a tab so the user knows
  // the option exists. Seeded from the loginType so a ClassLink
  // re-auth (which lands straight on the form) shows its credential form.
  const [authMethods, setAuthMethods] = useState(() => {
    const lt = reauthUser?.loginType;
    return {
      credentials: lt !== 'classlinkCredentials' && lt !== 'token',
      classlink: lt === 'classlinkCredentials',
      microsoft: false,
      token: lt === 'token',
    };
  });
  // Optional per-method section titles a district declares (PowerSchool
  // parent-vs-student, e.g. credentials = "Parent Login", microsoft = "Student
  // Login").
  const [loginTitles, setLoginTitles] = useState({});

  // Custom HAC "fetch details" state.
  const [detailsFetched, setDetailsFetched] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [districtOptions, setDistrictOptions] = useState([]);

  // District list.
  const [search, setSearch] = useState('');
  const [districts, setDistricts] = useState(BUILT_IN_DISTRICTS);

  // Multi-student accounts (e.g. a PowerSchool parent).
  const [students, setStudents] = useState([]);
  const [pendingLogin, setPendingLogin] = useState(null);
  const [pendingMfa, setPendingMfa] = useState('');

  // 2FA prompt.
  const [mfaOpen, setMfaOpen] = useState(false);
  const [mfaType, setMfaType] = useState('pin');
  const [mfaIcons, setMfaIcons] = useState([]);
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaError, setMfaError] = useState(null);

  useEffect(() => {
    // First source that answers wins; the rest are fallbacks.
    (async () => {
      for (const url of DISTRICTS_URLS) {
        try {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const list = await res.json();
          setDistricts([...BUILT_IN_DISTRICTS, ...list]);
          return;
        } catch (err) {
          console.error(`Failed to load districts from ${url}:`, err);
        }
      }
    })();
  }, []);

  // --- Animated viewport height (adapts to the active step) ------------------
  // Follows the active step's height, so CSS can transition it when the step
  // changes and when fields appear within a step. The step sliding out stays
  // mounted until it's gone; inert keeps it from taking clicks or focus.
  const viewportRef = useRef(null);
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const active = viewport?.querySelector(`:scope > [data-step="${step}"]`);
    if (!active) return;
    for (const child of viewport.children) child.inert = child !== active;
    const measure = () => {
      viewport.style.height = `${active.offsetHeight}px`;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(active);
    return () => observer.disconnect();
  }, [step]);

  const filteredDistricts = districts.filter((d) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (d.name || '').toLowerCase().includes(q) ||
      (d.platform || '').toLowerCase().includes(q) ||
      (d.link || '').toLowerCase().includes(q)
    );
  });

  const selectDistrict = (d) => {
    setPlatform(d.platform || 'hac');
    // The list already declares its methods in the slash `loginType`, so derive
    // them directly — no /authMethods probe. Base the credential flow on
    // credentials when offered, else ClassLink.
    const methods = parseLoginMethods(d.loginType);
    // Open on the token when offered, then credentials, then ClassLink.
    const lt = methods.token ? 'token' : methods.credentials ? 'credentials' : methods.classlink ? 'classlinkCredentials' : methods.microsoft ? 'microsoft' : 'credentials';
    setLoginType(lt);
    setAuthMethods({ credentials: methods.credentials, classlink: methods.classlink, microsoft: methods.microsoft, token: methods.token });
    setLoginTitles(d.loginTitles || {});
    setDistrictName(d.name);
    setLink(d.link);
    // Prefill the ClassLink code from the loginType's inline "classlink:<code>"
    // when declared, else derive it from the launchpad link.
    setCode(methods.classlink ? (methods.classlinkCode || classlinkCodeFromLink(d.link)) : '');
    setFromCustom(false);
    setDetailsFetched(true);
    setDistrictOptions([]);
    setUsername('');
    setPassword('');
    setError(null);
    go('form');
    setReauthUser(null);
    setTimeout(() => setSearch(''), 400);
  };

  const pickPlatform = (p) => {
    setPlatform(p);
    // Canvas has no ClassLink source to choose; the form switches between an
    // access token and a password.
    if (p === 'canvas') pickSource('token');
    else go('custom-source');
  };

  const pickSource = (source) => {
    setLoginType(source === 'classlink' ? 'classlinkCredentials' : source);
    // A Custom flow is single-source (the user explicitly picked one): offer only
    // that method until the "fetch details" probe discovers Microsoft alongside
    // credentials (PowerSchool parent-vs-student).
    setAuthMethods({
      credentials: source === 'credentials' || source === 'token',
      classlink: source === 'classlink',
      microsoft: false,
      token: source === 'token',
    });
    setLoginTitles({});
    setFromCustom(true);
    setDistrictName('');
    setLink('');
    setCode('');
    setUsername('');
    setPassword('');
    setDetailsFetched(false);
    setDistrictOptions([]);
    setError(null);
    setReauthUser(null);
    go('form');
  };

  const doFetchDetails = async () => {
    if (!link.trim()) return;
    setFetching(true);
    setError(null);
    // A Custom link is undeclared, so this is where we probe: discover both the
    // multi-district picker (HAC) and the offered sign-in methods (credentials /
    // Microsoft, e.g. a PowerSchool parent-vs-student portal) in parallel.
    const [res, methods] = await Promise.all([
      fetchDistrictDetails(platform, link.trim()),
      fetchAuthMethods(platform, link.trim()),
    ]);
    setDistrictOptions(res.districts);
    if (res.multiple && res.districts[0]) setDistrictName(res.districts[0].name);
    setAuthMethods({ credentials: methods.credentials, classlink: false, microsoft: methods.microsoft, token: false });
    if (!methods.credentials && methods.microsoft) setLoginType('microsoft');
    setDetailsFetched(true);
    setFetching(false);
  };

  // Switch tabs between the methods this district offers.
  const switchMethod = (method) => {
    setError(null);
    setLoginType(method);
    if (method === 'classlinkCredentials') {
      setCode((c) => c || classlinkCodeFromLink(link) || '');
    }
    // The token and the password share a field; don't carry one into the other.
    if (authMethods.token) setPassword('');
  };

  /**
   * Persist the authenticated user and enter the app. `chosen` is the picked
   * student for multi-student accounts (or null); `answeredMfa` is the ClassLink
   * 2FA answer to store for silent re-auth (or '').
   */
  const commitUser = async (data, chosen, answeredMfa) => {
    const existingUsers = useStore.getState().users;
    // A pasted token may belong to someone else; that is a new account, not a
    // new password for this one.
    const sameAccount = isReauth && (!isToken || !data.username || data.username === reauthUser.username);
    const existingUserIndex = sameAccount
      ? existingUsers.findIndex((u) => accountKey(u) === accountKey(reauthUser))
      : -1;

    const studentId = chosen?.id || data.studentId || '';
    const displayName = chosen?.name || data.name || '';
    const resolvedCode =
      loginType === 'classlinkCredentials' ? code || classlinkCodeFromLink(link) : '';

    let userIndex;
    if (existingUserIndex !== -1) {
      userIndex = existingUserIndex;
      useStore.getState().switchUser(userIndex);
      useStore.getState().changeUserData('password', isToken ? password.trim() : password);
      useStore.getState().changeUserData('loginType', loginType);
      useStore.getState().changeUserData('clMFA', answeredMfa);
      useStore.getState().changeUserData('mfaType', answeredMfa ? mfaType : '');
      useStore.getState().changeUserData('code', resolvedCode);
      if (data.link) useStore.getState().changeUserData('link', data.link);
      // Keep the student a parent already picked; the portal only reports its default.
      if (studentId && !reauthUser.studentId) useStore.getState().changeUserData('studentId', studentId);
      // Backfill DOB for accounts created before it was captured; only overwrite
      // when the portal actually reported one.
      if (data.dob) useStore.getState().changeUserData('dob', data.dob);
    } else {
      const avatar = (displayName || '')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => (n[0] || '').toUpperCase())
        .join('');
      userIndex = useStore.getState().addUser({
        loginType,
        username: data.username || username,
        password: isToken ? password.trim() : password,
        platform,
        link: data.link || link,
        code: resolvedCode,
        clMFA: answeredMfa,
        mfaType: answeredMfa ? mfaType : '',
        school: data.school || '',
        district: data.district || districtName,
        dob: data.dob || '',
        name: displayName,
        avatar: avatar || '',
        studentId,
        students: data.students || [],
      });
      useStore.getState().switchUser(userIndex);
    }

    const newUser = useStore.getState().users[userIndex];
    try {
      showWebNotificationsForUser(newUser, true);
    } catch (_) {}

    setMfaOpen(false);
    // Full load so no page keeps the previously active account's data in memory.
    if (hadAccounts) window.location.href = homePath();
    else navigate(homePath());
  };

  const selectStudent = async (student) => {
    setLoading(true);
    try {
      await commitUser(pendingLogin, student, pendingMfa);
    } catch (e) {
      console.error('Student selection failed:', e);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  // Demo account: canned data from the API's /demo platform, no portal login.
  const doDemoLogin = async () => {
    setError(null);
    setLoading(true);
    useStore.setState({ session: {} });
    try {
      const data = await login('demo', 'credentials', { username: 'testuser', password: 'demo', link: '' });
      const existing = useStore.getState().users.findIndex(
        (u) => u.username === 'testuser' && u.platform === 'demo'
      );
      const userIndex =
        existing !== -1
          ? existing
          : useStore.getState().addUser({
              loginType: 'credentials',
              username: data.username || 'testuser',
              password: 'demo',
              platform: 'demo',
              link: data.link || '',
              code: '',
              clMFA: '',
              mfaType: '',
              school: data.school || '',
              district: data.district || 'Demo',
              dob: '',
              name: data.name || 'Test User',
              avatar: 'TU',
              studentId: '',
              students: [],
            });
      useStore.getState().switchUser(userIndex);
      if (hadAccounts) window.location.href = homePath();
      else navigate(homePath());
    } catch (e) {
      setError(e.message || 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  const isToken = loginType === 'token';

  const doLogin = async (answeredMfa = '') => {
    setError(null);
    if (answeredMfa) {
      setMfaLoading(true);
      setMfaError(null);
    } else {
      setLoading(true);
    }

    // A fresh attempt must not ride the active account's portal session (the
    // ClassLink 2FA follow-up is the exception: it resumes its own challenge).
    if (!answeredMfa) useStore.setState({ session: {} });

    try {
      const details = isToken ? { link, token: password.trim() } : { username, password };
      if (isToken) {
        // Nothing else to send: the token says who the user is.
      } else if (loginType === 'classlinkCredentials') {
        details.code = code || classlinkCodeFromLink(link);
        details.link = '';
        if (answeredMfa) details.clMFA = answeredMfa;
      } else {
        details.link = link;
        details.clsession = '';
        if (districtName) details.district = districtName;
      }

      const data = await login(platform, loginType, details, '');

      if (data?.mfaRequired) {
        setMfaType(data.mfaType === 'image' ? 'image' : 'pin');
        setMfaIcons(data.icons || []);
        setMfaOpen(true);
        return;
      }

      if (data?.success) {
        // Multi-student parent: pause on the picker (fresh logins only).
        if (!isReauth && Array.isArray(data.students) && data.students.length > 1) {
          setPendingLogin(data);
          setPendingMfa(answeredMfa);
          setStudents(data.students);
          setMfaOpen(false);
          go('student-picker');
          return;
        }
        await commitUser(data, null, answeredMfa);
      } else {
        setError('Login failed');
      }
    } catch (e) {
      if (answeredMfa) setMfaError(e.message || 'Verification failed');
      else setError(e.message || 'Login failed');
    } finally {
      setLoading(false);
      setMfaLoading(false);
    }
  };

  const isClassLink = loginType === 'classlinkCredentials';
  // Not a way in on the web: its tab only explains that it needs the mobile app.
  const isMicrosoft = loginType === 'microsoft';
  const isCanvas = platform === 'canvas';
  const needsFetch = fromCustom && loginType === 'credentials' && !isCanvas;
  const showCredentials = !needsFetch || detailsFetched;
  // The active credential mode actually has a form to fill (a Microsoft-only
  // district offers neither credentials nor ClassLink, so it shows just the
  // Microsoft hint).
  const hasCredForm =
    isToken || (!isMicrosoft && (isClassLink ? authMethods.classlink : authMethods.credentials));
  const showCredForm = showCredentials && hasCredForm;
  // Title above the active credential form (e.g. PowerSchool "Parent Login").
  const activeTitle = isClassLink ? loginTitles.classlink : loginTitles.credentials;
  const methodTabs = [
    authMethods.token && { value: 'token', label: 'Access token', icon: <Ticket /> },
    authMethods.credentials && {
      value: 'credentials',
      label: loginTitles.credentials || 'Password',
      icon: <KeyRound />,
    },
    authMethods.classlink && {
      value: 'classlinkCredentials',
      label: loginTitles.classlink || 'ClassLink',
      icon: <img src={ClassLinkLogo} alt="" className="h-4 w-4 object-contain" />,
    },
    authMethods.microsoft && {
      value: 'microsoft',
      label: loginTitles.microsoft || 'Microsoft',
      icon: <MicrosoftLogo />,
    },
  ].filter(Boolean);
  const showTabs = showCredentials && methodTabs.length > 1;
  const canSubmit =
    showCredForm && !loading && !!password &&
    (!isCanvas || !!link.trim()) &&
    (isToken || (!!username && (isClassLink ? !!(code || link) : true)));

  const renderStep = () => {
    switch (step) {
      case 'entry':
        return (
          <div className="w-full">
            <Button variant="outline" className="w-full mb-2" onClick={() => go('district-list')}>
              Select District
            </Button>
            <div className="flex gap-2 w-full">
              <Button variant="outline" className="flex-1" onClick={doDemoLogin} disabled={loading}>
                Demo
              </Button>
              <Button variant="outline" className="flex-1" onClick={() => go('custom-platform')}>
                Custom
              </Button>
            </div>
            {hadAccounts && !isReauth && (
              <Button variant="ghost" className="w-full mt-2" onClick={() => navigate(homePath())}>
                Back to Gradiate
              </Button>
            )}
          </div>
        );

      case 'district-list':
        return (
          <div className="w-full">
            <Input
              type="text"
              placeholder="Search District..."
              className="mb-4 w-full"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <ItemGroup className="gap-2 max-h-[300px] overflow-y-auto overflow-x-clip w-full">
              {filteredDistricts.map((d, index) => (
                <Item
                  variant="outline"
                  key={index}
                  className="cursor-pointer mr-1"
                  onClick={() => selectDistrict(d)}
                >
                  <ItemContent>
                    <ItemHeader>
                      <ItemTitle className="w-auto">{d.name}</ItemTitle>
                      <ItemSubtitle>{PLATFORM_MAPPING[d.platform]}</ItemSubtitle>
                    </ItemHeader>
                    <ItemDescription>{d.link}</ItemDescription>
                  </ItemContent>
                </Item>
              ))}
              {filteredDistricts.length === 0 && (
                <p className="text-gray-500 text-center w-full py-2">No districts found.</p>
              )}
            </ItemGroup>
            <div className="mt-4 w-full">
              <Button type="button" variant="outline" onClick={back} className="w-full">
                Back
              </Button>
            </div>
          </div>
        );

      case 'custom-platform':
        return (
          <div className="w-full">
            <p className="text-center text-sm font-medium mb-3">Choose your platform</p>
            <div className="grid grid-cols-2 gap-3">
              {PLATFORMS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => pickPlatform(p)}
                  className="aspect-square flex flex-col items-center justify-center gap-2 rounded-xl border bg-white/60 p-3 transition hover:bg-white/90"
                >
                  <img src={PLATFORM_LOGOS[p]} alt="" className="h-10 w-10 object-contain" />
                  <span className="text-sm font-medium text-center">
                    {PLATFORM_MAPPING[p] ?? p}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-4 w-full">
              <Button type="button" variant="outline" onClick={back} className="w-full">
                Back
              </Button>
            </div>
          </div>
        );

      case 'custom-source':
        return (
          <div className="w-full">
            <p className="text-center text-sm font-medium mb-3">Choose your login source</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => pickSource('credentials')}
                className="aspect-square flex flex-col items-center justify-center gap-2 rounded-xl border bg-white/60 p-3 transition hover:bg-white/90"
              >
                <KeyRound className="h-7 w-7" />
                <span className="text-sm font-medium">Credentials</span>
              </button>
              <button
                type="button"
                onClick={() => pickSource('classlink')}
                className="aspect-square flex flex-col items-center justify-center gap-2 rounded-xl border bg-white/60 p-3 transition hover:bg-white/90"
              >
                <img src={ClassLinkLogo} alt="" className="h-10 w-10 object-contain" />
                <span className="text-sm font-medium">ClassLink</span>
              </button>
            </div>
            <div className="mt-4 w-full">
              <Button type="button" variant="outline" onClick={back} className="w-full">
                Back
              </Button>
            </div>
          </div>
        );

      case 'form':
        return (
          <div className="w-full">
            {!fromCustom && districtName ? (
              <Item variant="outline" className="mb-4 w-full">
                <ItemContent className="min-w-0">
                  <ItemHeader>
                    <ItemTitle className="w-auto">{districtName}</ItemTitle>
                    <ItemSubtitle>{PLATFORM_MAPPING[platform]}</ItemSubtitle>
                  </ItemHeader>
                  <ItemDescription className="break-all">
                    {isClassLink ? `${CLASSLINK_LAUNCHPAD_BASE}${code}` : link}
                  </ItemDescription>
                </ItemContent>
              </Item>
            ) : (
              <Item variant="outline" className="mb-4 w-full">
                <ItemContent>
                  <ItemHeader>
                    <ItemTitle className="w-auto">{PLATFORM_MAPPING[platform] ?? platform}</ItemTitle>
                    <ItemSubtitle>{isToken ? 'Access Token' : isClassLink ? 'ClassLink' : isMicrosoft ? 'Microsoft' : 'Credentials'}</ItemSubtitle>
                  </ItemHeader>
                </ItemContent>
              </Item>
            )}

            <form
              className="w-full"
              onSubmit={(e) => {
                e.preventDefault();
                if (canSubmit) doLogin();
              }}
            >
              <FieldGroup>
                <FieldSet>
                  <FieldGroup className="gap-4">
                    {showTabs && (
                      <Tabs value={loginType} onValueChange={switchMethod}>
                        <TabsList className="w-full">
                          {methodTabs.map((m) => (
                            <TabsTrigger key={m.value} value={m.value} disabled={loading}>
                              {m.icon}
                              {m.label}
                            </TabsTrigger>
                          ))}
                        </TabsList>
                      </Tabs>
                    )}

                    {isMicrosoft && (
                      <p className="text-center text-sm">
                        Microsoft sign-in is disabled on the website. Please use the Gradiate
                        mobile app to sign in with Microsoft.
                      </p>
                    )}

                    {error && <p className="w-full text-center text-red-500">{error}</p>}

                    {/* ClassLink: launchpad link with a fixed prefix, user types
                        only the code. Only shown for a Custom ClassLink login —
                        a district picked from the list already has its code
                        resolved and shows it in the item above instead. */}
                    {isClassLink && fromCustom && (
                      <Field>
                        <FieldLabel>District Link</FieldLabel>
                        <div className="flex items-center rounded-md border border-input px-3 h-9 text-sm bg-transparent focus-within:ring-1 focus-within:ring-ring">
                          <span className="text-muted-foreground select-none">
                            {CLASSLINK_LAUNCHPAD_BASE}
                          </span>
                          <input
                            className="flex-1 bg-transparent outline-none"
                            value={code}
                            onChange={(e) => setCode(e.target.value)}
                            placeholder="katyisd"
                            autoCapitalize="none"
                            autoCorrect="off"
                          />
                        </div>
                      </Field>
                    )}

                    {/* Custom HAC credentials: link + fetch-details gate. */}
                    {needsFetch && (
                      <Field>
                        <FieldLabel>District Link</FieldLabel>
                        <Input
                          type="text"
                          placeholder="homeaccess.example.org"
                          value={link}
                          onChange={(e) => {
                            setLink(e.target.value);
                            setDetailsFetched(false);
                            setDistrictOptions([]);
                          }}
                        />
                        {!detailsFetched && (
                          <Button
                            type="button"
                            className="w-full mt-2"
                            disabled={fetching || !link.trim()}
                            onClick={doFetchDetails}
                          >
                            {fetching && <Spinner />}
                            Fetch details
                          </Button>
                        )}
                      </Field>
                    )}

                    {showCredentials && districtOptions.length > 1 && (
                      <Field>
                        <FieldLabel>District</FieldLabel>
                        <select
                          className="w-full rounded-md border border-input bg-transparent px-3 h-9 text-sm"
                          value={districtName}
                          onChange={(e) => setDistrictName(e.target.value)}
                        >
                          {districtOptions.map((d) => (
                            <option key={d.value} value={d.name}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </Field>
                    )}

                    {isCanvas && (fromCustom || !districtName) && (
                      <Field>
                        <FieldLabel htmlFor="canvas-link">Canvas Link</FieldLabel>
                        <Input
                          id="canvas-link"
                          type="text"
                          value={link}
                          placeholder="school.instructure.com"
                          autoCapitalize="none"
                          autoCorrect="off"
                          onChange={(e) => setLink(e.target.value)}
                          required
                        />
                      </Field>
                    )}

                    {isToken && (
                      <>
                        <Field>
                          <FieldLabel htmlFor="canvas-token">Access Token</FieldLabel>
                          <Input
                            id="canvas-token"
                            type="password"
                            value={password}
                            placeholder="Paste your token"
                            autoComplete="off"
                            onChange={(e) => setPassword(e.target.value)}
                            required
                          />
                          <p className="text-xs text-muted-foreground">
                            In Canvas, open Account → Settings, choose New Access Token under
                            Approved Integrations, then copy it here. Canvas shows it only once.
                          </p>
                        </Field>
                      </>
                    )}

                    {showCredForm && !isToken && (
                      <>
                        {activeTitle && !showTabs && (
                          <p className="text-sm font-semibold -mb-1">{activeTitle}</p>
                        )}
                        <Field>
                          <FieldLabel>Username</FieldLabel>
                          <Input
                            type="text"
                            value={username}
                            placeholder="Username"
                            onChange={(e) => setUsername(e.target.value)}
                            disabled={isReauth}
                            required
                          />
                        </Field>
                        <Field>
                          <FieldLabel>Password</FieldLabel>
                          <Input
                            type="password"
                            value={password}
                            placeholder="Password"
                            onChange={(e) => setPassword(e.target.value)}
                            required
                          />
                          {isCanvas && (
                            <p className="text-xs text-muted-foreground">
                              Use what you type on Canvas's own sign-in page. If your school signs in
                              through Google, Microsoft or ClassLink, use an access token.
                            </p>
                          )}
                        </Field>
                      </>
                    )}
                  </FieldGroup>
                </FieldSet>
              </FieldGroup>
              <div className="flex items-center mt-4 gap-2 w-full">
                <Button type="button" variant="outline" onClick={back} disabled={loading}>
                  Back
                </Button>
                {showCredForm && (
                  <Button className="flex-1" type="submit" disabled={!canSubmit}>
                    {loading && <Spinner />}
                    Login
                  </Button>
                )}
              </div>
            </form>
          </div>
        );

      case 'student-picker':
        return (
          <div className="w-full">
            <p className="text-center font-medium mb-1">Choose a student</p>
            <p className="text-center text-sm text-gray-500 mb-4">
              This account has more than one student. Pick who to view.
            </p>
            {error && <p className="w-full text-center text-red-500 mb-2">{error}</p>}
            <ItemGroup className="gap-2 max-h-[300px] overflow-y-auto overflow-x-clip w-full">
              {students.map((student, index) => (
                <Item
                  variant="outline"
                  key={student.id || index}
                  className={'cursor-pointer mr-1' + (loading ? ' pointer-events-none opacity-60' : '')}
                  onClick={() => selectStudent(student)}
                >
                  <ItemContent>
                    <ItemHeader>
                      <ItemTitle className="w-auto">{student.name}</ItemTitle>
                    </ItemHeader>
                  </ItemContent>
                </Item>
              ))}
            </ItemGroup>
            <div className="mt-4 w-full">
              <Button
                type="button"
                variant="outline"
                onClick={back}
                className="w-full"
                disabled={loading}
              >
                Back
              </Button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden overscroll-none">
      <img
        src={Wallpaper}
        alt="Wallpaper"
        className="fixed inset-0 w-full h-full object-cover -z-10"
        fetchPriority="high"
      />

      <div className="login-mobile-blur" />

      <div className="absolute right-0 top-0 h-full w-5/6 flex items-center justify-center pl-[calc(100vw/3)] max-sm:fixed max-sm:left-0 max-sm:top-0 max-sm:h-screen max-sm:w-full max-sm:pl-0 max-sm:z-10 max-sm:justify-center">
        <div className="absolute inset-0 login-gradient max-sm:hidden" />

        <div className="relative z-10 w-full max-w-md p-8">
          <div className="bg-white/40 rounded-2xl p-6 shadow-sm border overflow-clip">
            <div className="flex flex-col items-center gap-3">
              <div className="flex items-center gap-4">
                <div className="bg-[#9cd0fb] rounded-xl aspect-square p-1 flex items-center justify-center">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 -960 960 960"
                    fill="#103074"
                    className="block transition-all duration-150 h-[64px] w-[64px] mr-[2px]"
                  >
                    <path d="M242-249q-20-11-31-29.5T200-320v-192l-96-53q-11-6-16-15t-5-20q0-11 5-20t16-15l338-184q9-5 18.5-7.5T480-829q10 0 19.5 2.5T518-819l381 208q10 5 15.5 14.5T920-576v256q0 17-11.5 28.5T880-280q-17 0-28.5-11.5T840-320v-236l-80 44v192q0 23-11 41.5T718-249L518-141q-9 5-18.5 7.5T480-131q-10 0-19.5-2.5T442-141L242-249Zm238-203 274-148-274-148-274 148 274 148Zm0 241 200-108v-151l-161 89q-9 5-19 7.5t-20 2.5q-10 0-20-2.5t-19-7.5l-161-89v151l200 108Zm0-241Zm0 121Zm0 0Z" />
                  </svg>
                </div>
                <span className="text-4xl font-extrabold tracking-tight">Gradiate</span>
              </div>
            </div>

            <div className="login-form width-full mt-6">
              <div ref={viewportRef} className="login-step-viewport">
                <MotionConfig reducedMotion="user">
                  <AnimatePresence custom={dir} initial={false}>
                    <motion.div
                      key={step}
                      data-step={step}
                      className="login-step"
                      custom={dir}
                      variants={stepVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={STEP_TRANSITION}
                    >
                      {renderStep()}
                    </motion.div>
                  </AnimatePresence>
                </MotionConfig>
              </div>
            </div>
          </div>
        </div>
      </div>

      <MfaPrompt
        open={mfaOpen}
        mfaType={mfaType}
        icons={mfaIcons}
        loading={mfaLoading}
        error={mfaError}
        onSubmit={(answer) => doLogin(answer)}
        onCancel={() => {
          setMfaOpen(false);
          setMfaError(null);
        }}
      />
    </div>
  );
}
