import { useMemo, useState } from 'react';
import { Button } from '@acme/ui';

export interface User {
  id: number;
  email: string;
  role: 'admin' | 'editor' | 'viewer';
  lastLogin: string;
}

export function UsersTable({ users, onDelete }: { users: User[]; onDelete: (id: number) => void }) {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<keyof User>('email');

  const rows = useMemo(
    () =>
      users
        .filter((u) => u.email.toLowerCase().includes(query.toLowerCase()))
        .sort((a, b) => String(a[sortBy]).localeCompare(String(b[sortBy]))),
    [users, query, sortBy]
  );

  return (
    <div className="users">
      <input placeholder="Search users…" value={query} onChange={(e) => setQuery(e.target.value)} />
      <table>
        <thead>
          <tr>
            <th onClick={() => setSortBy('email')}>Email</th>
            <th onClick={() => setSortBy('role')}>Role</th>
            <th onClick={() => setSortBy('lastLogin')}>Last login</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((user) => (
            <tr key={user.id}>
              <td>{user.email}</td>
              <td>{user.role}</td>
              <td>{new Date(user.lastLogin).toLocaleDateString()}</td>
              <td>
                <Button variant="danger" onClick={() => onDelete(user.id)}>Delete</Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
