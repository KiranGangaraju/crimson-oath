'use client';

import { Menu } from 'lucide-react';
import { useState } from 'react';
import { Drawer } from '@/components/feedback/Drawer';
import { IconButton } from '@/components/ui/IconButton';
import { NavLinks } from './Sidebar';

export function MobileNavigation() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton label="Open navigation" icon={<Menu className="size-5" />} onClick={() => setOpen(true)} className="lg:hidden" aria-expanded={open} />
      <Drawer open={open} onClose={() => setOpen(false)} title="Menu">
        <NavLinks onNavigate={() => setOpen(false)} />
      </Drawer>
    </>
  );
}
