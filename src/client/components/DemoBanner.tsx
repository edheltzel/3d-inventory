import { useState } from 'react';
import { toast } from 'sonner';
import { resetDemo } from '../lib/demo-api';
import { navigate, routeHref } from '../lib/route';
import { Button } from './ui/button';
import { useConfirm } from './ui/useConfirm';

export default function DemoBanner() {
  const { confirm, dialog } = useConfirm();
  const [resetting, setResetting] = useState(false);

  const reset = async () => {
    if (!(await confirm('Reset demo?', 'This removes your changes and photos from this browser and restores the sample workshop.', 'Reset demo'))) return;
    setResetting(true);
    try {
      await resetDemo();
      navigate(routeHref('filaments'), { replace: true });
      window.location.reload();
    } catch {
      toast.error('Could not reset the demo.');
      setResetting(false);
    }
  };

  return (
    <div className="border-b border-line bg-well">
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-2 px-4 py-1 sm:px-6 lg:pl-28 lg:pr-8">
        <p className="text-sm text-muted-foreground"><strong className="text-ink">Demo:</strong> your data stays in this browser</p>
        <Button variant="ghost" size="sm" className="min-h-10" isDisabled={resetting} onPress={() => void reset()}>
          Reset demo
        </Button>
      </div>
      {dialog}
    </div>
  );
}
