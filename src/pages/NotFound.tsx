import { Link } from 'react-router-dom';
import { EmptyState } from '../components/States';

export default function NotFound() {
  return (
    <EmptyState title="Page not found">
      That address doesn't exist. <Link to="/" className="text-accent underline">Go to the home page</Link>.
    </EmptyState>
  );
}
