import { useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function useDiscardConfirm() {
  const [open, setOpen] = useState(false);
  const resolver = useRef<((value: boolean) => void) | null>(null);

  function ask(): Promise<boolean> {
    setOpen(true);
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }

  function settle(value: boolean) {
    setOpen(false);
    const resolve = resolver.current;
    resolver.current = null;
    resolve?.(value);
  }

  return { open, ask, settle };
}

export function ConfirmDialog({
  open,
  title = "Current note has been edited? Continue?",
  onYes,
  onNo,
}: {
  open: boolean;
  title?: string;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!next) onNo(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onNo}>No</AlertDialogCancel>
          <AlertDialogAction onClick={onYes}>Yes</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
