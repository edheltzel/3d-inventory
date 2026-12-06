import { useId, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './button';
import { Sheet, SheetTitle } from './sheet';

interface ConfirmRequest {
  title: string;
  body: string;
  action: string;
  resolve: (confirmed: boolean) => void;
}

export function useConfirm() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const titleId = useId();

  const confirm = (title: string, body: string, action = 'Delete') =>
    new Promise<boolean>((resolve) => setRequest({ title, body, action, resolve }));

  const settle = (confirmed: boolean) => {
    request?.resolve(confirmed);
    setRequest(null);
  };

  const dialog = request && (
    <Sheet role="alertdialog" labelledBy={titleId} className="max-w-sm rounded-3xl p-5" onClose={() => settle(false)}>
      <div className="flex gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-danger-soft text-danger" aria-hidden="true">
          <AlertTriangle size={18} />
        </span>
        <div className="min-w-0">
          <SheetTitle id={titleId} className="text-base tracking-normal">{request.title}</SheetTitle>
          <p className="mt-1 text-sm text-muted-foreground">{request.body}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" autoFocus onPress={() => settle(false)}>
          Cancel
        </Button>
        <Button variant="destructive" onPress={() => settle(true)}>
          {request.action}
        </Button>
      </div>
    </Sheet>
  );

  return { confirm, dialog };
}
