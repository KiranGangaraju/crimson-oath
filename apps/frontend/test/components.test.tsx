import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataTable } from '@/components/data-display/DataTable';
import { DeleteConfirmation } from '@/components/feedback/DeleteConfirmation';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Tabs } from '@/components/ui/Tabs';

// jsdom lacks <dialog> methods.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

describe('Button', () => {
  it('is disabled and busy while loading', () => {
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Save</Button>);
    const button = screen.getByRole('button', { name: /save/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('DataTable', () => {
  const rows = [{ id: '1', name: 'Alpha' }, { id: '2', name: 'Beta' }];
  type Row = { id: string; name: string };
  const columns = [{ key: 'name', header: 'Name', sortable: true, cell: (r: Row) => r.name }];

  it('renders rows and announces sort state', async () => {
    const onSort = vi.fn();
    render(<DataTable caption="Things" columns={columns} rows={rows} rowKey={(r) => r.id} sort={{ by: 'name', order: 'asc' }} onSort={onSort} empty="Nothing" />);
    expect(screen.getAllByText('Alpha').length).toBeGreaterThan(0);
    expect(screen.getByRole('columnheader', { name: /name/i })).toHaveAttribute('aria-sort', 'ascending');
    await userEvent.click(screen.getByRole('button', { name: /name/i }));
    expect(onSort).toHaveBeenCalledWith('name', 'desc');
  });

  it('shows the empty state', () => {
    render(<DataTable caption="Things" columns={columns} rows={[] as Row[]} rowKey={(r) => r.id} empty={<p>Nothing here</p>} />);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });

  it('shows a loading skeleton before the first result', () => {
    render(<DataTable caption="Things" columns={columns} rows={undefined} loading rowKey={(r) => r.id} empty="Nothing" />);
    expect(screen.getByRole('status', { name: /loading things/i })).toBeInTheDocument();
  });
});

describe('Pagination', () => {
  it('navigates and disables at the bounds', async () => {
    const onPageChange = vi.fn();
    render(<Pagination meta={{ page: 1, pageSize: 20, total: 45, totalPages: 3 }} onPageChange={onPageChange} />);
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});

describe('DeleteConfirmation', () => {
  it('requires typing the name before deleting', async () => {
    const onConfirm = vi.fn();
    render(<DeleteConfirmation open resource="document" name="Budget" confirmText="Budget" onConfirm={onConfirm} onCancel={() => undefined} />);
    const confirm = screen.getByRole('button', { name: 'Delete document' });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox'), 'Budget');
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});

describe('Tabs', () => {
  it('supports arrow-key navigation', async () => {
    const onChange = vi.fn();
    render(
      <Tabs
        label="Sections"
        value="a"
        onChange={onChange}
        items={[
          { key: 'a', label: 'First', content: <p>One</p> },
          { key: 'b', label: 'Second', content: <p>Two</p> },
        ]}
      />,
    );
    expect(screen.getByRole('tabpanel')).toHaveTextContent('One');
    screen.getByRole('tab', { name: 'First' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('PasswordInput', () => {
  it('toggles visibility', async () => {
    render(<PasswordInput aria-label="Password" defaultValue="secret" />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(input).toHaveAttribute('type', 'text');
  });
});
