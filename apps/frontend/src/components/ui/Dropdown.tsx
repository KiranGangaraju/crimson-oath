'use client';

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Popover, usePopoverClose } from './Popover';

export interface DropdownItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  tone?: 'default' | 'danger';
  disabled?: boolean;
}

function MenuItems({ items }: { items: DropdownItem[] }) {
  const close = usePopoverClose();
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') buttons[(index + 1) % buttons.length]?.focus();
    else if (e.key === 'ArrowUp') buttons[(index - 1 + buttons.length) % buttons.length]?.focus();
    else if (e.key === 'Home') buttons[0]?.focus();
    else if (e.key === 'End') buttons.at(-1)?.focus();
    else return;
    e.preventDefault();
  };

  return (
    <div ref={list} onKeyDown={onKeyDown}>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          onClick={() => {
            close();
            item.onSelect();
          }}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-sm px-2.5 py-2 text-left text-sm transition-colors focus:outline-none disabled:opacity-40',
            item.tone === 'danger' ? 'text-danger hover:bg-danger-soft focus:bg-danger-soft' : 'text-ink hover:bg-sunken focus:bg-sunken',
          )}
        >
          {item.icon && <span className="text-current opacity-80 [&>svg]:size-4">{item.icon}</span>}
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** Accessible action menu (menu button pattern) with arrow-key navigation. */
export function Dropdown({ label, trigger, items, align = 'end' }: { label: string; trigger: ReactNode; items: DropdownItem[]; align?: 'start' | 'end' }) {
  return (
    <Popover
      role="menu"
      label={label}
      align={align}
      trigger={trigger}
      triggerLabel={label}
      triggerClassName="inline-flex items-center rounded-md text-ink-3 transition-colors hover:bg-sunken hover:text-ink"
    >
      <MenuItems items={items} />
    </Popover>
  );
}
