import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { toast } from 'sonner';
import { PLATFORMS } from './constants';

type Platform = typeof PLATFORMS[number] | 'demo';

export interface BellSchedule {
  name: string;
  periods: Array<{
    period: number | string;
    startTime: string;
    endTime: string;
    name?: string;
  }>;
}

export interface TodoItem {
  id: string;
  title: string;
  dueDate: Date | null;
  completed: boolean;
  // Set on todos created automatically (e.g. from a missing assignment) so they
  // can be deduped against later refreshes. Absent on user-created todos.
  source?: string;
  // Optional class this task belongs to, keyed `${course}|${name}`.
  classKey?: string;
  // Free-form notes shown under the title.
  notes?: string;
}

/** A user-defined GPA scale: letter bands plus points per course type. */
export interface CustomGpaScale {
  labels: Record<string, string>;
  classes: Record<string, Record<string, number>>;
}

/** A date the dashboard counts down to (a break, a holiday, a test). */
export interface Countdown {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
}

/** One class whose grade moved (or got new assignments) since it was last opened. */
export interface GradeChange {
  key: string; // `${course}|${name}`
  name: string;
  from: number | null;
  to: number | null;
  newAssignments: string[];
}

export interface AlertSettings {
  // Also raise a system notification (needs browser permission).
  browserNotifications: boolean;
  // Background refresh interval while the app is open; 0 = off.
  autoRefreshMinutes: number;
}

export interface Shortcut {
  id: string;
  title: string;
  url: string;
  image: string;
}

export interface User {
  loginType: '' | 'credentials' | 'classlink' | 'classlinkCredentials' | 'token';
  username: string;
  // The portal password, or the access token for a `token` login (Canvas).
  password: string;
  platform: Platform;
  link: string;
  clsession: string;
  // ClassLink district code (trailing segment of a launchpad link), sent as
  // `code` for `classlinkCredentials` logins. Empty for other login types.
  code: string;
  // Stored answer to this account's ClassLink 2FA challenge (a fixed PIN string
  // or the chosen icon filename) so re-auth on page load is silent.
  clMFA: string;
  // Which kind of 2FA this account uses ('pin' | 'image' | '').
  mfaType: '' | 'pin' | 'image';
  // Multi-student portals (e.g. a PowerSchool parent account): the chosen
  // student's id, threaded into every data request; `students` is the full
  // roster so the header/settings can offer a switcher.
  studentId?: string;
  students?: Array<{ id: string; name: string }>;
  name: string;
  avatar: string;
  district: string;
  school: string;
  // Date of birth as the portal reports it (HAC/Skyward supply it from `/info`;
  // PowerSchool's guardian home carries none, so it stays empty). Only used to
  // fill the header of an exported unofficial transcript.
  dob: string;
  colorTheme: string;
  theme: 'light' | 'dark';
  color: string;
  gradesView: 'card' | 'list';
  matchThemeWithLogo?: boolean;
  // 'classic' is the flat shadcn look; 'glass' lays the app over a blurred
  // backdrop (the user's wallpaper, or an ambient wash of the theme colours).
  uiStyle?: 'classic' | 'glass';
  // Glass backdrop: a preset id (lib/wallpaper-presets.ts), 'custom' for the
  // user's own image, or 'theme' for a wash of the colour theme.
  wallpaperPreset?: string;
  // Key colour of the custom wallpaper, for its colour theme.
  wallpaperSeed?: string;
  // Bumped each time a custom wallpaper is saved, 0 with none. The image itself lives in
  // IndexedDB (lib/wallpaper.ts), too big for this localStorage-backed store.
  wallpaperVersion?: number;
  // Blur (px) on the wallpaper and how much of the page colour sits over it (%).
  wallpaperBlur?: number;
  wallpaperDim?: number;
  hideColors?: boolean;
  // Final exam weight (%) the Final Exam calculator remembers between visits.
  finalExamWeight?: number;
  // Show every class of a semester in one table in the Final Exam calculator.
  finalExamTableMode?: boolean;
  // Table mode edits, kept per class + semester ("course|semester") so a reload keeps them.
  finalExamTableRows?: Record<string, any>;
  numberDisplay?: 'decimal' | 'rounded' | 'letter' | 'letter+';
  // Round every grade to a whole number the way HAC does, including the term
  // grades that feed a computed semester average.
  roundLikeHac?: boolean;
  animationsEnabled?: boolean;
  bellSchedules: BellSchedule[];
  lastLogin: Date | null;
  courseTypesByCourseName: Record<string, string>;
  deletedTranscriptCourses: string[];
  customCourses: Array<{ courseName: string; grade: string; type: string }>;
  rankDataPoints: Array<{ gpa: number | null; rank: number | null }>;
  todos: TodoItem[];
  shortcuts: Shortcut[];
  // Target average per class, keyed `${course}|${name}`.
  goals: Record<string, number>;
  // Which GPA scale projections use: a GPA_CONFIGS key or 'custom'. Empty means
  // "pick from the district".
  gpaScale?: string;
  customGpaScale?: CustomGpaScale | null;
  // Current classes left out of the dashboard GPA, keyed `${course}|${name}`.
  gpaExcludedClasses?: string[];
  // Dashboard widget order and the ones the user hid.
  dashboardLayout?: { order: string[]; hidden: string[] };
  countdowns?: Countdown[];
  // The advisory / enrichment class picked from the schedule.
  advisory?: { description: string; teacher: string; room: string; periods: string; days: string } | null;
  // Free-form notes per class, keyed `${course}|${name}`.
  classNotes: Record<string, string>;
  alertSettings: AlertSettings;
  // Popup when a load finds changed averages or new assignments (same field as mobile).
  changeAlerts?: boolean;
  // Page opened after login / at the app root.
  defaultPage?: 'dashboard' | 'grades';
  // Which built-in bell schedule set has been applied (see lib/bell-schedules).
  bellSchedulesVersion?: number;
  // Hash of the PIN guarding GPA/rank/transcripts; '' when off (see lib/privacy-pin).
  privacyPinHash?: string;
  // Create todos for missing assignments after each grades refresh.
  autoTodoFromMissing: boolean;
  // Name of the bell schedule the dashboard uses for "current period".
  activeBellSchedule: string;
  gradesStore: {
    initialTerm: string;
    termList: string[];
    // The cascading term hierarchy, persisted so "Load from Storage" can rebuild
    // the same nested subtabs offline instead of collapsing to a flat term row.
    termTree: any[];
    currentTerms: string[];
    hasSubterms: boolean;
    // Latest all-in-one payload (Skyward/PowerSchool), without assignment detail.
    // History skips blank columns, so it alone can't tell which classes are in
    // session for an ungraded term; "Load from Storage" reads this instead.
    lastClasses?: any[];
    lastLoadedAt?: number;
    history: Record<
      string,
      Record<
        string,
        Array<{
          loadedAt: number;
          average: any;
          categories: any;
          scores: any[];
          // Present only for a multi-term semester roll-up (Skyward SM1/SM2).
          groups?: Record<string, any>;
          // How the categories combine (see lib/category-math).
          averageType?: string;
        }>
      >
    >;
  };
}

/** Metadata describing the term hierarchy for a grades payload. */
export interface GradesTermMeta {
  termTree?: any[];
  currentTerms?: string[];
  hasSubterms?: boolean;
}

type GradesHistory = User['gradesStore']['history'];

/**
 * Push one snapshot into a term's per-course history, deduping against an
 * identical latest entry (refresh its timestamp instead of appending).
 */
type Snapshot = GradesHistory[string][string][number];

function pushSnapshot(
  termBucket: Record<string, Array<Snapshot>>,
  courseKey: string,
  snapshot: Snapshot
): void {
  const courseHistory = termBucket[courseKey] ? [...termBucket[courseKey]] : [];
  termBucket[courseKey] = courseHistory;
  const latest = courseHistory[courseHistory.length - 1];
  const unchanged =
    latest &&
    JSON.stringify(latest.average) === JSON.stringify(snapshot.average) &&
    JSON.stringify(latest.categories) === JSON.stringify(snapshot.categories) &&
    JSON.stringify(latest.scores) === JSON.stringify(snapshot.scores) &&
    JSON.stringify(latest.groups) === JSON.stringify(snapshot.groups);
  if (unchanged) courseHistory[courseHistory.length - 1] = snapshot;
  else courseHistory.push(snapshot);
}

/**
 * Append this load's per-course snapshots into the term history, immutably —
 * platform-agnostic so one storage model serves every portal:
 *
 *  - Inline single-term data (HAC's /classes, or any /single-class detail):
 *    the class carries `average`/`categories`/`scores` for ONE term → stored
 *    under `term`.
 *  - Averages-only data (Skyward's /classes): the class carries an `averages`
 *    dict keyed by every term/subterm label and no scores → a numeric-average
 *    snapshot is recorded under EACH of those labels at once, so history,
 *    timeline and "Load from Storage" have every term without extra fetches.
 *
 * Shared by `addGradesStore` (resets initialTerm/termList) and
 * `addGradesStoreLoad` (preserves them).
 */
function mergeClassesIntoHistory(
  history: GradesHistory,
  term: string,
  classes: any[]
): GradesHistory {
  const newHistory = { ...history };
  const ensureTerm = (t: string) => {
    newHistory[t] = newHistory[t] ? { ...newHistory[t] } : {};
    return newHistory[t];
  };

  for (const classData of classes) {
    const courseKey = `${classData.course}|${classData.name}`;
    const hasDetail =
      (Array.isArray(classData.scores) && classData.scores.length > 0) ||
      (classData.categories && Object.keys(classData.categories).length > 0);
    const averagesDict =
      classData.averages && typeof classData.averages === 'object' ? classData.averages : null;

    if (!hasDetail && averagesDict) {
      // Averages-only: record a snapshot for every label that holds a number
      // (skips non-numeric marks like citizenship 'S' and blank columns).
      for (const label of Object.keys(averagesDict)) {
        const avg = averagesDict[label];
        if (avg === undefined || avg === null || avg === '' || isNaN(parseFloat(avg))) continue;
        pushSnapshot(ensureTerm(label), courseKey, {
          loadedAt: Date.now(),
          average: avg,
          categories: undefined,
          scores: undefined as any,
        });
      }
    } else {
      const average = classData.average ?? (averagesDict ? averagesDict[term] : undefined);
      pushSnapshot(ensureTerm(term), courseKey, {
        loadedAt: Date.now(),
        average,
        categories: classData.categories,
        scores: classData.scores,
        // Carried through so a class rebuilt from storage still knows it is a
        // multi-term semester roll-up. Without it, the "What-If isn't available
        // for a full semester" guard silently failed for any cached class and
        // What-If ran on a semester with the wrong math.
        groups:
          classData.groups && typeof classData.groups === 'object' ? classData.groups : undefined,
        averageType: classData.averageType,
      });
    }
  }

  return newHistory;
}

/** The `lastClasses` fields for a full load; cleared for per-term portals (HAC). */
function snapshotAllInOneClasses(classes: any[]) {
  const withAverages = (classes || []).filter(
    (c) => c?.averages && typeof c.averages === 'object'
  );
  if (withAverages.length === 0) return { lastClasses: undefined, lastLoadedAt: undefined };
  return {
    lastClasses: withAverages.map(({ scores, categories, groups, ...rest }) => rest),
    lastLoadedAt: Date.now(),
  };
}

const DEFAULT_USER: User = {
  loginType: '',
  username: '',
  password: '',
  platform: 'hac',
  link: '',
  clsession: '',
  code: '',
  clMFA: '',
  mfaType: '',
  studentId: '',
  students: [],
  name: '',
  avatar: '',
  district: '',
  school: '',
  dob: '',
  colorTheme: 'default',
  theme: 'light',
  color: 'blue',
  gradesView: 'list',
  matchThemeWithLogo: false,
  uiStyle: 'classic',
  wallpaperPreset: 'ocean',
  wallpaperVersion: 0,
  wallpaperSeed: '',
  wallpaperBlur: 0,
  wallpaperDim: 20,
  hideColors: false,
  finalExamWeight: 15,
  finalExamTableMode: false,
  finalExamTableRows: {},
  numberDisplay: 'decimal',
  roundLikeHac: false,
  animationsEnabled: true,
  bellSchedules: [],
  lastLogin: null,
  courseTypesByCourseName: {},
  deletedTranscriptCourses: [],
  customCourses: [],
  rankDataPoints: [
    { gpa: null, rank: null },
    { gpa: null, rank: null }
  ],
  todos: [],
  shortcuts: [],
  goals: {},
  gpaScale: '',
  customGpaScale: null,
  gpaExcludedClasses: [],
  dashboardLayout: { order: [], hidden: [] },
  countdowns: [],
  classNotes: {},
  alertSettings: {
    browserNotifications: false,
    autoRefreshMinutes: 0,
  },
  changeAlerts: true,
  defaultPage: 'dashboard',
  bellSchedulesVersion: 0,
  privacyPinHash: '',
  autoTodoFromMissing: false,
  activeBellSchedule: '',
  gradesStore: {
    initialTerm: '',
    termList: [],
    termTree: [],
    currentTerms: [],
    hasSubterms: false,
    history: {},
  },
};

/**
 * Stable identity of a saved account. Two logins with the same key are the same
 * account (re-adding one updates it instead of duplicating it). Matches the
 * cache scope in grades-api.ts.
 */
export const accountKey = (u: Pick<User, 'platform' | 'link' | 'username'> & { studentId?: string }) =>
  `${u.platform}|${u.link}|${u.username}|${u.studentId || ''}`;

interface Session {
  loginTime?: number;
  lastActivity?: number;
  [key: string]: any;
}

interface UserStore {
  users: User[];
  currentUserIndex: number;
  session: Session;
  cache: Record<string, any>;
  cacheTimestamp?: number | null;

  currentUser: () => User | null;

  setUsers: (users: User[]) => void;
  setCurrentUserIndex: (index: number) => void;
  /** Adds an account (or updates the matching saved one) and returns its index. */
  addUser: (user?: Partial<User>) => number;
  /** Make another saved account active. */
  switchUser: (index: number) => void;
  removeUser: (index: number) => void;
  changeUserData: (key: keyof User, value: any) => void;
  setSession: (session: Partial<Session>) => void;
  getCacheValue: (key: string) => any;
  setCacheValue: (key: string, value: any) => void;
  clearCache: () => void;
  invalidateCache: (endpoint: string) => void;
  // Session-only (not persisted): classes whose grade changed or got new
  // assignments since they were last opened — drawn as badges on the grades list.
  gradeChanges: GradeChange[];
  setGradeChanges: (changes: GradeChange[]) => void;
  dismissGradeChange: (key: string) => void;
  // Session-only: changes whose class has been opened, kept so the assignment
  // list can still star that class's new assignments.
  viewedGradeChanges: Record<string, GradeChange>;
  // Session-only (not persisted): privacy PIN entered this session.
  privacyUnlocked: boolean;
  setPrivacyUnlocked: (value: boolean) => void;
  addTodo: (todo: Omit<TodoItem, 'id'>) => void;
  updateTodo: (id: string, updates: Partial<TodoItem>) => void;
  removeTodo: (id: string) => void;
  toggleTodoComplete: (id: string) => void;
  addShortcut: (shortcut: Omit<Shortcut, 'id'>) => void;
  updateShortcut: (id: string, updates: Partial<Shortcut>) => void;
  removeShortcut: (id: string) => void;
  addGradesStore: (initialTerm: string, termList: string[], term: string, classes: any[], meta?: GradesTermMeta) => void;
  addGradesStoreLoad: (term: string, classes: any[]) => void;
  updateLatestGradesLoadTime: (term: string) => void;
  getGradesStore: () => {
    initialTerm: string;
    termList: string[];
    termTree: any[];
    currentTerms: string[];
    hasSubterms: boolean;
    lastClasses?: any[] | undefined;
    lastLoadedAt?: number | undefined;
    history: GradesHistory;
  };
  clearGradesStore: () => void;
}

/**
 * localStorage, except that a full disk quota doesn't throw. The write happens
 * inside every `set`, so an uncaught QuotaExceededError used to surface as a
 * failed grades load once enough history had piled up.
 */
let warnedStorageFull = false;
const safeLocalStorage = {
  getItem: (name: string) => localStorage.getItem(name),
  removeItem: (name: string) => localStorage.removeItem(name),
  setItem: (name: string, value: string) => {
    try {
      localStorage.setItem(name, value);
      warnedStorageFull = false;
    } catch (e) {
      console.error('Could not save to localStorage:', e);
      if (warnedStorageFull) return;
      warnedStorageFull = true;
      toast('Storage is full, so new changes are not being saved. Clear grades history in Settings to free space.');
    }
  },
};

export const useStore = create<UserStore>()(
  persist(
    (set, get) => ({
      users: [],
      currentUserIndex: -1,
      session: {},
      cache: {},
      cacheTimestamp: null,
      privacyUnlocked: false,
      setPrivacyUnlocked: (value: boolean) => set({ privacyUnlocked: value }),
      gradeChanges: [],
      setGradeChanges: (changes: GradeChange[]) => set({ gradeChanges: changes }),
      viewedGradeChanges: {},
      dismissGradeChange: (key: string) =>
        set((state) => {
          const change = state.gradeChanges.find((c) => c.key === key);
          if (!change) return {};
          const prev = state.viewedGradeChanges[key];
          return {
            gradeChanges: state.gradeChanges.filter((c) => c.key !== key),
            viewedGradeChanges: {
              ...state.viewedGradeChanges,
              [key]: prev
                ? { ...change, newAssignments: [...new Set([...prev.newAssignments, ...change.newAssignments])] }
                : change,
            },
          };
        }),

      currentUser: (): User | null => {
        const { users, currentUserIndex } = get();
        if (users.length === 0 || currentUserIndex < 0 || currentUserIndex >= users.length) {
          return null;
        }
        return users[currentUserIndex]!;
      },

      setUsers: (users: User[]) => {
        set({ users });
      },

      setCurrentUserIndex: (index: number) => {
        set({ currentUserIndex: index, privacyUnlocked: false, gradeChanges: [], viewedGradeChanges: {} });
      },

      addUser: (user?: Partial<User>) => {
        const candidate = { ...DEFAULT_USER, ...user } as User;
        const existing = get().users.findIndex((u) => accountKey(u) === accountKey(candidate));
        if (existing !== -1) {
          // Same account signed in again: refresh its login details but keep its
          // history, todos and preferences.
          set((state) => {
            const users = [...state.users];
            users[existing] = { ...users[existing], ...user } as User;
            return { users };
          });
          return existing;
        }
        set((state) => ({ users: [...state.users, candidate] }));
        return get().users.length - 1;
      },

      switchUser: (index: number) => {
        const { users, currentUserIndex } = get();
        if (index < 0 || index >= users.length || index === currentUserIndex) return;
        // The API session belongs to the portal login of the previous account.
        // The response cache is scoped per account, so it can stay.
        //
        // The privacy unlock and the change badges are per-account too: leaving
        // `privacyUnlocked` set meant switching accounts exposed the new
        // account's GPA, rank and transcript WITHOUT asking for its PIN, and the
        // outgoing account's change badges stayed painted on the new account's
        // class list.
        set({
          currentUserIndex: index,
          session: {},
          privacyUnlocked: false,
          gradeChanges: [],
          viewedGradeChanges: {},
        });
      },

      removeUser: (index: number) => {
        set((state) => {
          if (index < 0 || index >= state.users.length) return {};
          const newUsers = state.users.filter((_, i) => i !== index);
          const removingCurrent = index === state.currentUserIndex;
          let newIndex = state.currentUserIndex;

          // Removing an account listed before the active one shifts it down.
          if (index < newIndex) newIndex -= 1;
          if (newIndex >= newUsers.length) newIndex = newUsers.length - 1;

          const removedScope = `${accountKey(state.users[index]!)}::`;
          const cache: Record<string, any> = {};
          for (const key of Object.keys(state.cache)) {
            if (!key.startsWith(removedScope)) cache[key] = state.cache[key];
          }
          if (!removingCurrent) return { users: newUsers, currentUserIndex: newIndex, cache };
          return {
            users: newUsers,
            currentUserIndex: newIndex,
            // The API session belongs to the removed account; drop it and its
            // cached responses so nothing leaks into the next account.
            session: {},
            cache,
            privacyUnlocked: false,
            gradeChanges: [],
            viewedGradeChanges: {},
          };
        });
      },

      changeUserData: (key: keyof User, value: any) => {
        set((state) => {
          const newUsers = [...state.users];
          if (newUsers[state.currentUserIndex]) {
            newUsers[state.currentUserIndex] = {
              ...newUsers[state.currentUserIndex],
              [key]: value,
            } as User;
          }
          return { users: newUsers };
        });
      },

      setSession: (session: Partial<Session>) => {
        set((state) => ({
          session: { ...state.session, ...session },
        }));
      },

      getCacheValue: (key: string) => {
        return get().cache[key];
      },

      setCacheValue: (key: string, value: any) => {
        set((state) => ({
          cache: { ...state.cache, [key]: value },
          cacheTimestamp: Date.now(),
        }));
      },

      clearCache: () => {
        set({ cache: {}, cacheTimestamp: null });
      },

      // Drop cached responses for one endpoint (keys are `scope::endpoint:options`)
      // so the next call re-fetches — used by background refresh.
      invalidateCache: (endpoint: string) => {
        set((state) => {
          const cache: Record<string, any> = {};
          for (const key of Object.keys(state.cache)) {
            if (!key.includes(`::${endpoint}:`)) cache[key] = state.cache[key];
          }
          return { cache };
        });
      },

      addTodo: (todo: Omit<TodoItem, 'id'>) => {
        set((state) => {
          const newUsers = [...state.users];
          if (newUsers[state.currentUserIndex]) {
            const id = Math.random().toString(36).substr(2, 9);
            const currentUser = newUsers[state.currentUserIndex]!;
            newUsers[state.currentUserIndex] = {
              ...currentUser,
              todos: [...(currentUser.todos || []), { ...todo, id }],
            } as User;
          }
          return { users: newUsers };
        });
      },

      updateTodo: (id: string, updates: Partial<TodoItem>) => {
        set((state) => {
          const newUsers = [...state.users];
          if (newUsers[state.currentUserIndex]) {
            const currentUser = newUsers[state.currentUserIndex]!;
            newUsers[state.currentUserIndex] = {
              ...currentUser,
              todos: (currentUser.todos || []).map((todo) =>
                todo.id === id ? { ...todo, ...updates } : todo
              ),
            } as User;
          }
          return { users: newUsers };
        });
      },

      removeTodo: (id: string) => {
        set((state) => {
          const newUsers = [...state.users];
          if (newUsers[state.currentUserIndex]) {
            const currentUser = newUsers[state.currentUserIndex]!;
            newUsers[state.currentUserIndex] = {
              ...currentUser,
              todos: (currentUser.todos || []).filter((todo) => todo.id !== id),
            } as User;
          }
          return { users: newUsers };
        });
      },

      toggleTodoComplete: (id: string) => {
        set((state) => {
          const newUsers = [...state.users];
          if (newUsers[state.currentUserIndex]) {
            const currentUser = newUsers[state.currentUserIndex]!;
            newUsers[state.currentUserIndex] = {
              ...currentUser,
              todos: (currentUser.todos || []).map((todo) =>
                todo.id === id ? { ...todo, completed: !todo.completed } : todo
              ),
            } as User;
          }
          return { users: newUsers };
        });
      },

      addShortcut: (shortcut: Omit<Shortcut, 'id'>) => {
        set((state) => {
          const newUsers = [...state.users];
          if (newUsers[state.currentUserIndex]) {
            const id = Math.random().toString(36).substr(2, 9);
            const currentUser = newUsers[state.currentUserIndex]!;
            newUsers[state.currentUserIndex] = {
              ...currentUser,
              shortcuts: [...(currentUser.shortcuts || []), { ...shortcut, id }],
            } as User;
          }
          return { users: newUsers };
        });
      },

      updateShortcut: (id: string, updates: Partial<Shortcut>) => {
        set((state) => {
          const newUsers = [...state.users];
          if (newUsers[state.currentUserIndex]) {
            const currentUser = newUsers[state.currentUserIndex]!;
            newUsers[state.currentUserIndex] = {
              ...currentUser,
              shortcuts: (currentUser.shortcuts || []).map((shortcut) =>
                shortcut.id === id ? { ...shortcut, ...updates } : shortcut
              ),
            } as User;
          }
          return { users: newUsers };
        });
      },

      removeShortcut: (id: string) => {
        set((state) => {
          const newUsers = [...state.users];
          if (newUsers[state.currentUserIndex]) {
            const currentUser = newUsers[state.currentUserIndex]!;
            newUsers[state.currentUserIndex] = {
              ...currentUser,
              shortcuts: (currentUser.shortcuts || []).filter((shortcut) => shortcut.id !== id),
            } as User;
          }
          return { users: newUsers };
        });
      },

      addGradesStore: (initialTerm: string, termList: string[], term: string, classes: any[], meta?: GradesTermMeta) => {
        set((state) => {
          const newUsers = [...state.users];
          const currentUser = newUsers[state.currentUserIndex];
          if (currentUser) {
            const prev = currentUser.gradesStore;
            newUsers[state.currentUserIndex] = {
              ...currentUser,
              gradesStore: {
                initialTerm,
                termList,
                // Persist the cascade (fall back to the previous values when a
                // payload omits them) so storage keeps the nested subtabs.
                termTree: meta?.termTree ?? prev.termTree ?? [],
                currentTerms: meta?.currentTerms ?? prev.currentTerms ?? [],
                hasSubterms: meta?.hasSubterms ?? prev.hasSubterms ?? false,
                history: mergeClassesIntoHistory(prev.history, term, classes),
                ...snapshotAllInOneClasses(classes),
              },
            } as User;
          }
          return { users: newUsers };
        });
      },

      addGradesStoreLoad: (term: string, classes: any[]) => {
        set((state) => {
          const newUsers = [...state.users];
          const currentUser = newUsers[state.currentUserIndex];
          if (currentUser) {
            newUsers[state.currentUserIndex] = {
              ...currentUser,
              gradesStore: {
                ...currentUser.gradesStore,
                history: mergeClassesIntoHistory(currentUser.gradesStore.history, term, classes),
              },
            } as User;
          }
          return { users: newUsers };
        });
      },

      updateLatestGradesLoadTime: (term: string) => {
        set((state) => {
          const newUsers = [...state.users];
          if (newUsers[state.currentUserIndex]) {
            const currentUser = newUsers[state.currentUserIndex]!;
            const newHistory = { ...currentUser.gradesStore.history };
            if (newHistory[term]) {
              newHistory[term] = { ...newHistory[term] };

              for (const courseKey in newHistory[term]) {
                const existing = newHistory[term][courseKey];
                if (!existing || existing.length === 0) continue;
                // Copy the array before writing into it. Assigning straight into
                // `existing` mutated the array still held by the PREVIOUS state
                // object, so anything comparing old and new saw them as equal.
                const courseHistory = [...existing];
                const latestEntry = courseHistory[courseHistory.length - 1];
                if (latestEntry) {
                  courseHistory[courseHistory.length - 1] = {
                    ...latestEntry,
                    loadedAt: Date.now(),
                  };
                }
                newHistory[term][courseKey] = courseHistory;
              }
              newUsers[state.currentUserIndex] = {
                ...currentUser,
                gradesStore: {
                  ...currentUser.gradesStore,
                  history: newHistory,
                },
              } as User;
            }
          }
          return { users: newUsers };
        });
      },

      getGradesStore: () => {
        const emptyStore = {
          initialTerm: '', termList: [], termTree: [], currentTerms: [],
          hasSubterms: false, history: {} as GradesHistory,
        };
        const { users, currentUserIndex } = get();
        if (users.length === 0 || currentUserIndex < 0 || currentUserIndex >= users.length) {
          return emptyStore;
        }
        const store = users[currentUserIndex]?.gradesStore;
        if (!store) {
          return emptyStore;
        }
        return {
          initialTerm: store.initialTerm,
          termList: store.termList,
          termTree: store.termTree ?? [],
          currentTerms: store.currentTerms ?? [],
          hasSubterms: store.hasSubterms ?? false,
          lastClasses: store.lastClasses,
          lastLoadedAt: store.lastLoadedAt,
          history: store.history,
        };
      },

      clearGradesStore: () => {
        set((state) => {
          const newUsers = [...state.users];
          if (newUsers[state.currentUserIndex]) {
            const currentUser = newUsers[state.currentUserIndex]!;
            newUsers[state.currentUserIndex] = {
              ...currentUser,
              gradesStore: {
                initialTerm: '',
                termList: [],
                termTree: [],
                currentTerms: [],
                hasSubterms: false,
                history: {},
              },
            } as User;
          }
          return { users: newUsers };
        });
      },
    }),
    {
      name: 'user-store', 
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({
        users: state.users,
        currentUserIndex: state.currentUserIndex,
      }),
      onRehydrateStorage: () => (persistedState) => {
        try {
          if (!persistedState || !Array.isArray(persistedState.users)) return

          const mergedUsers = persistedState.users.map((u: Partial<User>) => {
            return {
              ...DEFAULT_USER,
              ...u,
            } as User
          })

          let idx = -1
          const rawIdx: any = (persistedState as any).currentUserIndex
          if (typeof rawIdx === 'number') {
            idx = rawIdx
          } else if (typeof rawIdx === 'string' && rawIdx.trim() !== '') {
            const parsed = parseInt(rawIdx, 10)
            if (!isNaN(parsed)) idx = parsed
          }

          if (idx >= mergedUsers.length) {
            idx = mergedUsers.length - 1
          }
          if (idx < -1) {
            idx = -1
          }

          ;(persistedState as any).users = mergedUsers
          ;(persistedState as any).currentUserIndex = idx
        } catch (e) {
          console.error(e)
        }
      },
    }
  )
);

export const useCurrentUser = () => {
  return useStore((state) => {
    const { users, currentUserIndex } = state;
    if (users.length === 0 || currentUserIndex < 0 || currentUserIndex >= users.length) return null;
    return users[currentUserIndex];
  });
};

/** Route for the user's chosen start page. */
export const homePath = (user: User | null | undefined = useStore.getState().currentUser()) =>
  user?.defaultPage === 'grades' ? '/grades' : '/dashboard';

export const currentUser = () => {
  return useStore.getState().currentUser();
};

export const getSession = () => {
  return useStore.getState().session;
};

export const setSession = (session: Partial<Session>) => {
  useStore.getState().setSession(session);
};

