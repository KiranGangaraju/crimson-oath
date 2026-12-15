import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DatePicker } from '@/components/ui/DatePicker';

describe('DatePicker', () => {
  it('picks a day from the themed calendar and reports it as an ordinary change', () => {
    const onChange = vi.fn();
    render(<DatePicker aria-label="Due date" defaultValue="2026-12-15" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose date' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('December 2026');

    fireEvent.click(screen.getByRole('button', { name: /20 December 2026/ }));
    expect(screen.getByLabelText('Due date')).toHaveValue('2026-12-20');
    expect(onChange).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('moves by keyboard across months and closes on Escape', () => {
    render(<DatePicker aria-label="Start" defaultValue="2026-12-31" />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose date' }));
    const grid = screen.getByRole('grid');
    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    expect(screen.getByRole('dialog')).toHaveTextContent('January 2027');
    fireEvent.keyDown(grid, { key: 'PageUp' });
    expect(screen.getByRole('dialog')).toHaveTextContent('December 2026');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the typed time when picking a day in date-time mode, and respects min', () => {
    render(<DatePicker withTime aria-label="From" defaultValue="2026-12-15T14:30" min="2026-12-10T00:00" />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose date and time' }));
    expect(screen.getByRole('button', { name: /\s9 December 2026/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /12 December 2026/ }));
    expect(screen.getByLabelText('From')).toHaveValue('2026-12-12T14:30');
  });
});
