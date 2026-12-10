import { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { Star } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { API_URL, APP_NAME } from '@/lib/constants';
import { useStore } from '@/lib/store';
import { cn } from '@/lib/utils';

// Set once feedback is sent; the popup never shows on this device again.
const SUBMITTED_KEY = 'feedbackSubmitted:5k';
// The sponsor announcement owns a user's very first visit; this waits a visit.
const SPONSOR_SEEN_KEY = 'sponsorModalSeen:remedy-roofing';

const RATING_LABELS = {
  0.5: 'Awful', 1: 'Very bad', 1.5: 'Bad', 2: 'Poor', 2.5: 'Meh',
  3: 'Okay', 3.5: 'Good', 4: 'Great', 4.5: 'Amazing', 5: 'Perfect',
};

function shouldShow() {
  try {
    return !localStorage.getItem(SUBMITTED_KEY)
      && !!localStorage.getItem(SPONSOR_SEEN_KEY);
  } catch {
    return false;
  }
}

function celebrate() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const fire = (ratio, opts) => confetti({ particleCount: Math.floor(240 * ratio), zIndex: 100, ...opts });
  // A big centered burst, then streams from both sides.
  fire(0.25, { spread: 26, startVelocity: 55, origin: { y: 0.7 } });
  fire(0.2, { spread: 60, origin: { y: 0.7 } });
  fire(0.35, { spread: 100, decay: 0.91, scalar: 0.8, origin: { y: 0.7 } });
  fire(0.1, { spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2, origin: { y: 0.7 } });
  fire(0.1, { spread: 120, startVelocity: 45, origin: { y: 0.7 } });
  const end = Date.now() + 1500;
  (function frame() {
    confetti({ particleCount: 4, angle: 60, spread: 55, origin: { x: 0, y: 0.8 }, zIndex: 100 });
    confetti({ particleCount: 4, angle: 120, spread: 55, origin: { x: 1, y: 0.8 }, zIndex: 100 });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();
}

/** "BRYANT HIGH SCHOOL" -> "Bryant High School", "STRATFORD H S" -> "Stratford HS" (same as the splash page). */
function prettySchool(name) {
  let s = name.trim().replace(/\bH\s?S\b/gi, 'HS');
  if (s === s.toUpperCase()) {
    s = s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bHs\b/g, 'HS');
  }
  return s;
}

/** Top schools by user count from the API's public GET /stats, as on the splash page. */
function TopSchools({ count = 4 }) {
  const [stats, setStats] = useState(null);
  const [grown, setGrown] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_URL}stats`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.schools) return;
        setStats(data);
        // Next frame, so the bars grow from 0 to their width.
        requestAnimationFrame(() => requestAnimationFrame(() => !cancelled && setGrown(true)));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (!stats) return null;
  const sum = stats.schools.reduce((a, [, c]) => a + c, 0);
  const top = stats.schools.filter(([name]) => name?.trim()).slice(0, count);
  const max = top[0]?.[1] || 1;
  if (!top.length) return null;

  return (
    <div className="flex w-full flex-col gap-1.5 pt-1">
      {top.map(([name, c]) => {
        const label = prettySchool(name);
        return (
          <div key={name} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-left text-sm">
            <span className="truncate" title={label}>{label}</span>
            <div className="h-3 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-out"
                style={{ width: grown ? `${(c / max) * 100}%` : 0 }}
              />
            </div>
            <span className="min-w-20 text-right font-semibold tabular-nums">
              {c.toLocaleString()} <small className="font-normal text-muted-foreground">{sum ? ((c / sum) * 100).toFixed(1) : 0}%</small>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Five stars in half steps; `value` is 0 (none) or 0.5–5. */
function HalfStarRating({ value, onChange }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((star) => {
          const fill = shown >= star ? 100 : shown >= star - 0.5 ? 50 : 0;
          return (
            <div key={star} className="relative size-10 sm:size-11">
              <Star className="absolute inset-0 size-full text-muted-foreground/40" strokeWidth={1.5} />
              <div className="absolute inset-0 overflow-hidden" style={{ width: `${fill}%` }}>
                <Star className="size-10 fill-amber-400 text-amber-400 sm:size-11" strokeWidth={1.5} />
              </div>
              {[star - 0.5, star].map((v, i) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={value === v}
                  aria-label={`${v} star${v === 1 ? '' : 's'}`}
                  className={cn('absolute inset-y-0 w-1/2 cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring', i === 0 ? 'left-0' : 'right-0')}
                  onMouseEnter={() => setHover(v)}
                  onFocus={() => setHover(v)}
                  onBlur={() => setHover(0)}
                  onClick={() => onChange(v)}
                />
              ))}
            </div>
          );
        })}
      </div>
      <p className="h-5 text-sm text-muted-foreground">
        {shown ? `${shown} / 5 · ${RATING_LABELS[shown]}` : 'Tap a star (halves count!)'}
      </p>
    </div>
  );
}

/**
 * 5,000-users celebration + feedback popup. Shows (with confetti) on every visit
 * until the user sends a rating. It can't be dismissed without one.
 * Rows land in the feedback Google Sheet through the API's POST /feedback.
 */
export function FeedbackModal() {
  const user = useStore((state) => state.currentUser());
  const [open, setOpen] = useState(shouldShow);
  const [rating, setRating] = useState(0);
  const [request, setRequest] = useState('');
  const [phone, setPhone] = useState('');
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    // Let the dialog mount first so the confetti lands over it.
    const id = setTimeout(celebrate, 150);
    return () => clearTimeout(id);
  }, [open]);

  const submit = async () => {
    if (!rating || sending) return;
    setSending(true);
    try {
      const response = await fetch(`${API_URL}feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: user?.username || '',
          name: user?.name || '',
          rating,
          request: request.trim(),
          phone: phone.trim(),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) throw new Error(data?.message || 'Could not send feedback.');
      try {
        localStorage.setItem(SUBMITTED_KEY, '1');
      } catch {
        // Storage blocked: nothing else to do.
      }
      setOpen(false);
      toast.success('Thanks for the feedback!');
    } catch (error) {
      toast.error(error.message || 'Could not send feedback. Please try again.');
      // The popup can't be dismissed without a rating, so a failed send must not
      // trap the user: a Close button appears. The popup comes back next visit.
      setFailed(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <AlertDialog open={open}>
      <AlertDialogContent className="sm:max-w-lg" onEscapeKeyDown={(e) => e.preventDefault()}>
        <AlertDialogHeader className="items-center text-center sm:text-center">
          <span className="text-5xl" aria-hidden>🎉</span>
          <AlertDialogTitle className="text-3xl font-bold tracking-tight">5,000 users!</AlertDialogTitle>
          <AlertDialogDescription className="text-base">
            {APP_NAME} just passed 5,000 students. Thank you!
          </AlertDialogDescription>
          {open && <TopSchools count={4} />}
        </AlertDialogHeader>

        <div className="flex flex-col gap-5">
          <div className="flex flex-col items-center gap-2">
            <Label className="text-sm">How would you rate {APP_NAME}?</Label>
            <HalfStarRating value={rating} onChange={setRating} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="feedback-request" className="text-sm">
              Any features you want or comments? <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <textarea
              id="feedback-request"
              value={request}
              onChange={(e) => setRequest(e.target.value)}
              maxLength={2000}
              rows={4}
              placeholder="I'd love it if Gradiate could…"
              className="placeholder:text-muted-foreground dark:bg-input/30 border-input w-full min-w-0 resize-none rounded-md border bg-transparent px-3 py-2 text-base outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] md:text-sm"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="feedback-phone" className="text-sm">
              Phone number <span className="font-normal text-muted-foreground">(optional, if we can contact you about your idea)</span>
            </Label>
            <Input
              id="feedback-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={30}
              placeholder="(281) 555-0123"
            />
          </div>
        </div>

        <AlertDialogFooter>
          {failed && (
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={sending}>Close</Button>
          )}
          <Button onClick={submit} disabled={!rating || sending}>
            {sending && <Spinner />}
            Send feedback
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
