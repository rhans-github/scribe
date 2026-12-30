import { useEffect, useRef, useState } from "react";
import { KeyRound, LogOut } from "lucide-react";
import { toast } from "sonner";
import { api, type User } from "@/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Toaster } from "@/components/ui/sonner";
import { ChangePasswordDialog } from "@/components/ChangePasswordDialog";
import { FontSizeControls } from "@/components/FontSizeControls";
import { applyFontSize, readFontSize } from "@/fontSize";
import { AuthScreen } from "@/screens/AuthScreen";
import { sameReference, type Reference } from "@scribe/shared";
import { VoiceMicButton } from "@/components/VoiceMicButton";
import { NotesScreen, type NotesVoiceHandle } from "@/screens/NotesScreen";
import { SearchScreen } from "@/screens/SearchScreen";
import { VersesScreen } from "@/screens/VersesScreen";
import { useVoiceControl } from "@/voice/useVoiceControl";

type Tab = "notes" | "search" | "verses";

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>("notes");
  const [count, setCount] = useState(0);
  const [notesEpoch, setNotesEpoch] = useState(0);
  const [reference, setReference] = useState<Reference | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const [fontSize, setFontSize] = useState(() => readFontSize());
  const notesRef = useRef<NotesVoiceHandle>(null);
  const voice = useVoiceControl({
    onJump: async (next) => {
      setTab("notes");
      await notesRef.current?.jumpTo(next);
    },
    onDictate: (spoken) => {
      setTab("notes");
      notesRef.current?.appendSpoken(spoken);
    },
    onSave: async () => {
      setTab("notes");
      return (await notesRef.current?.saveNote()) ?? false;
    },
  });

  function shareReference(next: Reference) {
    setReference((current) => (current && sameReference(current, next) ? current : next));
  }

  function updateCount(next: number) {
    setCount(next);
    setNotesEpoch((value) => value + 1);
  }

  useEffect(() => {
    applyFontSize(fontSize);
  }, [fontSize]);

  useEffect(() => {
    api
      .me()
      .then(async (next) => {
        setUser(next);
        const notes = await api.noteCount();
        setCount(notes.count);
      })
      .catch(() => setUser(null));
  }, []);

  async function logout() {
    try {
      await api.logout();
      setUser(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not log out");
    }
  }

  if (user === undefined) {
    return <main className="grid min-h-dvh place-items-center text-sm text-muted-foreground">Loading…</main>;
  }
  if (!user) {
    return (
      <>
        <AuthScreen
          onAuth={async (next) => {
            setUser(next);
            const notes = await api.noteCount().catch(() => ({ count: 0 }));
            setCount(notes.count);
          }}
        />
        <Toaster />
      </>
    );
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-background">
      <header className="flex items-center gap-3 border-b bg-card px-3 py-2 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-4 lg:px-6 lg:py-3">
        <div className="flex shrink-0 items-center gap-2">
          <img src="/scribe.png" alt="" className="size-8 lg:size-9" />
          <div>
            <p className="font-serif text-lg leading-none lg:text-xl">Scribe</p>
            <p className="text-xs text-muted-foreground">{count} notes</p>
          </div>
        </div>
        <nav aria-label="Primary" className="hidden items-center justify-center gap-1 lg:flex">
          <TabButton active={tab === "notes"} className="h-9 min-w-24" onClick={() => setTab("notes")}>
            Notes
          </TabButton>
          <TabButton active={tab === "search"} className="h-9 min-w-24" onClick={() => setTab("search")}>
            Search
          </TabButton>
          <TabButton active={tab === "verses"} className="h-9 min-w-24" onClick={() => setTab("verses")}>
            Verses
          </TabButton>
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:justify-self-end">
          <FontSizeControls size={fontSize} onChange={setFontSize} />
          <VoiceMicButton supported={voice.supported} mode={voice.mode} onToggle={voice.toggle} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                Account
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem disabled>{user.email}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setChangingPassword(true)}>
                <KeyRound className="size-4" />
                Change password
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void logout()}>
                <LogOut className="size-4" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <div className={tab === "notes" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
        <NotesScreen ref={notesRef} notesEpoch={notesEpoch} onCount={updateCount} onReference={shareReference} />
      </div>
      <div className={tab === "search" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
        <SearchScreen notesEpoch={notesEpoch} onCount={updateCount} />
      </div>
      <div className={tab === "verses" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
        <VersesScreen reference={reference} />
      </div>
      <nav aria-label="Primary" className="pb-safe grid grid-cols-3 gap-0.5 border-t bg-card px-1 py-0.5 lg:hidden">
        <TabButton active={tab === "notes"} className="h-9 text-sm" onClick={() => setTab("notes")}>
          Notes
        </TabButton>
        <TabButton active={tab === "search"} className="h-9 text-sm" onClick={() => setTab("search")}>
          Search
        </TabButton>
        <TabButton active={tab === "verses"} className="h-9 text-sm" onClick={() => setTab("verses")}>
          Verses
        </TabButton>
      </nav>
      <ChangePasswordDialog open={changingPassword} onOpenChange={setChangingPassword} />
      <Toaster />
    </div>
  );
}

function TabButton({
  active,
  children,
  onClick,
  className,
}: {
  active: boolean;
  children: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant={active ? "secondary" : "ghost"}
      aria-current={active ? "page" : undefined}
      className={cn("h-12", className)}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
