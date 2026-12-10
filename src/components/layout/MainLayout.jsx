import { AppSidebar } from "@/components/layout/app-sidebar"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { useEffect } from 'react';
import { useStore, useCurrentUser } from '@/lib/store';
import { CommandPalette } from '@/components/custom/command-palette';
import { SponsorModal } from '@/components/custom/sponsor-modal';
import { FeedbackModal } from '@/components/custom/feedback-modal';
import { BetaUiModal } from '@/components/custom/beta-ui-modal';
import { useBackgroundRefresh } from '@/hooks/use-background-refresh';
import { GlassBackdrop } from '@/components/layout/glass-backdrop';

export default function MainLayout({ children }) {
  const currentUserIndex = useStore((state) => state.currentUserIndex);
  const users = useStore((state) => state.users);
  const user = useCurrentUser();
  useBackgroundRefresh();

  // "Enable animations" off stops the app-wide reveals in assets/css/motion.css.
  const motionOff = user?.animationsEnabled === false;
  useEffect(() => {
    const root = document.documentElement;
    if (motionOff) root.dataset.motion = 'off';
    else delete root.dataset.motion;
  }, [motionOff]);


  const notLogged = (currentUserIndex == -1 || users.length == 0);

  return (
    <>
      {notLogged && <div>You must be logged in to access this. </div>}
      {!notLogged && <GlassBackdrop />}
      {!notLogged && <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <div className="p-8 h-full">
            <SidebarTrigger className="-ml-1 md:hidden" />
            {children}
          </div>
        </SidebarInset>
        <CommandPalette />
        <SponsorModal />
        <FeedbackModal />
        <BetaUiModal />
      </SidebarProvider>}
    </>
  );
}
