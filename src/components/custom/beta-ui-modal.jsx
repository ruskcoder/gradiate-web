import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ImageIcon, Palette, Wand2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useCurrentUser } from '@/lib/store';

const SEEN_KEY = 'betaUiModalSeen:blur';
// The sponsor announcement goes first; these match SponsorModal.
const SPONSOR_SEEN_KEY = 'sponsorModalSeen:remedy-roofing';
const SPONSOR_CLOSED_EVENT = 'gradiate:sponsor-modal-closed';
// Settings' remembered open cards, so the Appearance card is open on arrival.
const SETTINGS_OPEN_KEY = 'gradiate-settings-open';

const readStorage = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return '1'; // Storage blocked: treat as seen so nothing nags every visit.
  }
};

const FEATURES = [
  { icon: ImageIcon, color: 'text-sky-500', text: 'Wallpapers behind frosted panels, or upload your own' },
  { icon: Palette, color: 'text-orange-500', text: 'Colours that follow your wallpaper' },
  { icon: Wand2, color: 'text-fuchsia-500', text: 'Smoother motion throughout' },
];

/**
 * Invitation to try the Blur interface (beta). Shown every time the app opens,
 * to new and existing users alike, until it's dismissed once (either button
 * or Escape). Waits for the sponsor announcement to close when
 * that is showing too. Not shown to someone already using Blur.
 */
export function BetaUiModal() {
  const user = useCurrentUser();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(() => !!readStorage(SEEN_KEY));
  // Read before SponsorModal's effect marks itself seen, so this knows to wait.
  const [waitingForSponsor, setWaitingForSponsor] = useState(() => !readStorage(SPONSOR_SEEN_KEY));

  useEffect(() => {
    if (!waitingForSponsor) return;
    const done = () => setWaitingForSponsor(false);
    window.addEventListener(SPONSOR_CLOSED_EVENT, done);
    return () => window.removeEventListener(SPONSOR_CLOSED_EVENT, done);
  }, [waitingForSponsor]);

  const show = !dismissed && !waitingForSponsor && !!user && user.uiStyle !== 'glass';

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // Storage blocked: it may show again next visit, which is harmless.
    }
  };

  const tryIt = () => {
    try {
      const sections = JSON.parse(localStorage.getItem(SETTINGS_OPEN_KEY) || '{}');
      localStorage.setItem(SETTINGS_OPEN_KEY, JSON.stringify({ ...sections, appearance: true }));
    } catch {
      // Settings falls back to its defaults, which open Appearance anyway.
    }
    dismiss();
    navigate('/settings');
  };

  return (
    <AlertDialog open={show} onOpenChange={(o) => { if (!o) dismiss(); }}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader className="items-center text-center sm:text-center">
          <AlertDialogTitle className="text-xl">Try the new Blur look</AlertDialogTitle>
          <AlertDialogDescription>
            A fresh, frosted-glass interface. You can switch back to Classic any time in Settings.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="flex flex-col gap-3 py-1">
          {FEATURES.map(({ icon: Icon, color, text }) => (
            <li key={text} className="flex items-center gap-3 text-sm">
              <Icon className={`size-5 shrink-0 ${color}`} />
              {text}
            </li>
          ))}
        </ul>
        <AlertDialogFooter className="sm:justify-center">
          <Button variant="outline" onClick={dismiss}>Maybe later</Button>
          <Button onClick={tryIt}>Try it in Settings</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
